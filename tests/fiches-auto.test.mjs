// Tests hors ligne : fiches-auto.fr ne PORTE une panne que si une phrase de sa
// RÉDACTION l'affirme (jugé) — barème 11.22, décision d'Utku du 26 nov. 2026.
// Usage : node tests/fiches-auto.test.mjs
import fs from 'node:fs'
import { rangSource, sourcesPortentLEntree, coutUtilisable, urlsDeLaPanne, FICHES_AUTO_REDACTION } from '../supabase/functions/_shared/atlasSource.ts'
import { buildCatalogue, fusionnerEntrees, peutFusionnerPour, exceptionNeFusionnentPas } from '../supabase/functions/_shared/catalogue.ts'
import { dedupliquerCatalogue } from '../supabase/functions/_shared/dedupPannes.ts'
let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }
const FA = 'https://www.fiches-auto.fr'

// 1. Classement.
ok(rangSource(`${FA}/articles-auto/fiabilite-moteurs-essence/s-2501-fiabilite-du-10-tce-dacia-renault-nissan.php`) === 'editorial', 'H4DT (s-2501, rédaction jugée) : éditorial')
ok(rangSource(`${FA}/articles-auto/fiabilite-moteurs-diesel/s-2526-fiabilite-15-bluehdi.php`) === 'editorial', 'DV5 (s-2526, rédaction jugée) : éditorial')
ok(rangSource(`${FA}/articles-auto/fiabilite-moteurs-essence/s-2280-fiabilite-des-16-thp.php`) === 'editorial', 'EP6 (s-2280, chaîne affirmée par la rédaction) : éditorial')
ok(rangSource(`${FA}/fiabilite-fiat/fiabilite-188-pannes-fiat-500.php`) === 'compilation', 'page « Tous les problèmes… (331 témoignages) » : compilation')
ok(rangSource(`${FA}/avis-bmw/avis-unique-340-98625-bmw-serie-1-116i.php`) === 'compilation', 'avis unique de propriétaire : compilation')
ok(rangSource(`${FA}/articles-auto/fiabilite-hybride/s-2995-fiabilite-de-l-hybride-renault-e-tech.php`) === 'compilation', 'E-Tech (page d’avis du 26 nov.) : compilation')
ok(rangSource('https://fiches-auto.fr/articles-auto/fiabilite-moteurs-diesel/s-2526-fiabilite-15-bluehdi.php') === 'editorial', 'sans « www » : même règle')
ok(rangSource('https://www.largus.fr/x') === 'presse', 'les autres sites ne bougent pas')
ok(FICHES_AUTO_REDACTION.size === 3, 'liste des pages jugées : 3')

// 1 bis. Demande d'Utku : une page fiches-auto.fr HORS de la liste, même sous
// /articles-auto/, ne vaut JAMAIS comme source confirmée — seule ou à plusieurs.
const horsListe = [
  `${FA}/articles-auto/fiabilite-moteurs-essence/s-9999-fiabilite-inventee.php`,
  `${FA}/articles-auto/fiabilite-moteurs-diesel/s-2526-fiabilite-15-bluehdi.php?page=2`.replace('s-2526', 's-2527'),
  `${FA}/articles-auto/entretien/s-1234-vidange.php`,
  `${FA}/articles-auto/`,
  'https://forum.fiches-auto.fr/articles-auto/fiabilite-moteurs-diesel/s-2526-fiabilite-15-bluehdi.php',
]
ok(horsListe.every((u) => rangSource(u) !== 'editorial' && !sourcesPortentLEntree([u])), 'hors liste sous /articles-auto/ : jamais confirmée, une par une')
ok(!sourcesPortentLEntree(horsListe), 'hors liste : jamais confirmée, même toutes ensemble')
ok(rangSource(`${FA}/ARTICLES-AUTO/FIABILITE-MOTEURS-DIESEL/S-2526-FIABILITE-15-BLUEHDI.PHP`) === 'editorial' && rangSource(`${FA}/articles-auto/fiabilite-moteurs-diesel/s-2526-fiabilite-15-bluehdi.php#x`) === 'editorial', 'une page listée reste listée (casse, ancre)')

// 2. Effet mesuré sur les 48 fiches et l’atlas : qui perd sa confirmation.
const fiches = JSON.parse(fs.readFileSync('tests/fixtures/fiches-2026-11-26.json', 'utf8'))
const atlas = JSON.parse(fs.readFileSync('supabase/functions/_shared/defectAtlas.json', 'utf8'))
const ancienPortee = (urls) => sourcesPortentLEntree(urls) || urls.some((u) => /fiches-auto\.fr/i.test(u))
const perdues = [], coutsPerdus = []
const examiner = (moteur, titre, urls, aCout) => {
  if (ancienPortee(urls) && !sourcesPortentLEntree(urls)) perdues.push(`${moteur} · ${titre}`)
  if (aCout && (coutUtilisable(urls) !== (coutUtilisable(urls.filter((u) => !/fiches-auto/i.test(u))) || urls.some((u) => /fiches-auto/i.test(u))))) coutsPerdus.push(`${moteur} · ${titre}`)
}
for (const f of fiches) for (const p of f.pannes) examiner(`${f.marque} ${f.famille_moteur}`, p.titre, urlsDeLaPanne(p), p.cout_indicatif_eur_min != null)
for (const [m, b] of Object.entries(atlas)) for (const d of b.defects ?? []) examiner(`atlas ${m}`, d.title, Array.isArray(d.url_source) ? d.url_source : [], typeof d.cout_min_eur === 'number')
console.log(`\nPannes qui perdent leur confirmation (${perdues.length}) :\n   ${perdues.join('\n   ')}`)
console.log(`Coûts qui deviennent inutilisables (${coutsPerdus.length}) : ${coutsPerdus.join(' | ') || 'aucun'}`)
ok(perdues.length === 5, 'exactement 5 : BMW N13 rappel crémaillère, Fiat TwinAir × 4')
ok(perdues.some((x) => /N13 · Rappel constructeur : défaut de crémaillère/.test(x)), 'N13 : le rappel crémaillère devient la question du VIN (rappel sans source portante)')
ok(perdues.filter((x) => /TWINAIR/.test(x)).length === 4, 'TwinAir : 4 pannes deviennent des questions au vendeur')
const ep6 = (atlas.PEUGEOT?.defects ?? []).filter((d) => /1\.6 THP/.test(d.title))
const chaine = ep6.find((d) => d.id === 'psa-1.6-thp-chaine'), deph = ep6.find((d) => d.id === 'psa-1.6-thp-dephaseurs')
ok(chaine && sourcesPortentLEntree(chaine.url_source) && chaine.url_source.some((u) => /largus\.fr/.test(u)) && !/d[ée]phaseur/i.test(chaine.title + chaine.description), 'atlas EP6 : la chaîne reste confirmée (rédaction fiches-auto + L’Argus), sans les déphaseurs')
ok(deph && deph.url_source.length === 0 && !sourcesPortentLEntree(deph.url_source), 'atlas EP6 : les déphaseurs, sans source indépendante, deviennent une question')
const refs = ['EA824', 'EB2', 'EB2DTS', 'OM654', 'K9K']
ok(!perdues.some((x) => refs.some((r) => x.includes(` ${r} · `))), 'aucune panne des moteurs des 4 références n’est touchée')

// 3. Exception DV5 : ces deux pannes ne fusionnent pas ; la déduplication générale est intacte.
const dv5 = fiches.find((f) => f.famille_norm === 'DV5')
const g = dedupliquerCatalogue(buildCatalogue('Peugeot', dv5), fusionnerEntrees, peutFusionnerPour({ famille_moteur: 'DV5', designation: '1.5 BlueHDi', motorisation: '1.5 BlueHDi' })).gardees
ok(g.some((e) => /cha[iî]ne interne/i.test(e.titre)) && g.some((e) => /poulie de pompe/i.test(e.titre)), 'DV5 : « casse de la chaîne interne » et « poulie de pompe à eau » restent deux entrées')
ok(exceptionNeFusionnentPas('Casse de la chaîne interne d’entraînement des arbres à cames', 'Défaut de la poulie de pompe à eau') && !exceptionNeFusionnentPas('Fissuration du carter', 'OTS pour fissure du carter'), 'l’exception ne vise que la paire DV5')
if (ko) { console.log(`\n${ko} échec(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_})`)
