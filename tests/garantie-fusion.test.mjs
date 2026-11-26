// Tests hors ligne : une entrée FUSIONNÉE qui contient une panne de FICHE garde
// la garantie de la fiche (barème 11.18, décision d'Utku du 26 nov. 2026).
// Fixture : les 14 fiches réelles concernées par une fusion (extrait de la
// base du 26 nov. 2026, pages publiques /moteur).
// Usage : node tests/garantie-fusion.test.mjs
import fs from 'node:fs'
import { buildCatalogue, fusionnerEntrees } from '../supabase/functions/_shared/catalogue.ts'
import { dedupliquerCatalogue } from '../supabase/functions/_shared/dedupPannes.ts'
import { codeEtranger, entreeApplicable, estDeFiche, panneCompteDansScore, refsManquantes, pannesApplicables } from '../supabase/functions/_shared/pannesApplicables.ts'
import { decisionVariante, varianteVehicule } from '../supabase/functions/_shared/variantes.ts'
import { FAMILLES_MOTEUR } from '../src/data/famillesMoteur.js'
let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }
const fiches = JSON.parse(fs.readFileSync('tests/fixtures/fiches-fusions-2026-11-26.json', 'utf8'))

const fusionnees = []
for (const f of fiches) {
  const paires = []
  const { gardees } = dedupliquerCatalogue(buildCatalogue(f.marque, f), (g, a) => { const r = fusionnerEntrees(g, a); paires.push(r); return r })
  for (const e of gardees.filter((x) => paires.includes(x) && estDeFiche(x) && !/^F/i.test(x.ref))) fusionnees.push({ f, e })
}
console.log(`${fusionnees.length} entrées fusionnées (réf. d'atlas) contenant une panne de fiche :`)
for (const { f, e } of fusionnees) console.log(`   ${f.marque} ${f.famille_moteur} · ${e.ref} ${e.titre.slice(0, 70)}`)
ok(fusionnees.length === 14, `14 entrées fusionnées (15 pannes de fiche absorbées : DV5 en compte 2), toutes marquées « garantie de fiche » (${fusionnees.length})`)

// Pour chaque entrée : appliquée au véhicule de SA fiche, avec les filtres du dossier.
const garanties = [], perdues = []
for (const { f, e } of fusionnees) {
  const fam = FAMILLES_MOTEUR.find((x) => x.marque === f.marque && x.famille.toUpperCase().replace(/[^A-Z0-9]/g, '') === f.famille_norm)
  const designation = fam?.nom_commercial ?? f.famille_moteur
  const v = { kilometrage: null, boite_code: '', boite_automatique: false, famille_moteur: f.famille_moteur, designation }
  const etranger = codeEtranger(e.titre, e.symptome, { famille_moteur: f.famille_moteur, designation })
  const variante = decisionVariante(`${e.titre} ${e.symptome ?? ''}`, varianteVehicule({ motorisation: designation })).statut
  const app = entreeApplicable(e, v)
  if (!etranger && variante === 'applicable' && app.ok) garanties.push(`${f.marque} ${f.famille_moteur}`)
  else perdues.push(`${f.marque} ${f.famille_moteur} (${etranger ?? (variante !== 'applicable' ? `version : ${variante}` : app.motif)}) · ${e.titre.slice(0, 50)}`)
}
console.log(`\nGaranties désormais (même moteur) : ${garanties.join(', ')}`)
console.log(`Encore perdues (fusion entre moteurs différents, hors de cette correction) :\n   ${perdues.join('\n   ')}`)
ok(garanties.includes('Renault K9K'), 'K9K : « Injecteurs Delphi » (fusionnée) est garantie — la Clio II ne la perd plus')
ok(['Peugeot EB2DTS', 'Peugeot EB2DT', 'Peugeot EB2ADTS', 'Peugeot EB2F', 'Peugeot EP6'].every((n) => garanties.includes(n)), 'EB2DTS, EB2DT, EB2ADTS, EB2F et EP6 gardent leur panne fusionnée')
ok(perdues.some((x) => /^Peugeot EB2 \(version : question\)/.test(x)), 'fiche EB2 générique : version non précisée ⇒ question au vendeur (règle des versions)')
ok(garanties.length === 6 && perdues.length === 8, `6 garanties ; 1 question de version ; 7 fusions entre moteurs différents signalées (${garanties.length} / ${perdues.length})`)

// Une seule fois : garantie ⇒ ajoutée seulement si le modèle ne l'a pas citée.
const k9k = fusionnees.find((x) => x.f.famille_moteur === 'K9K').e
const { applicables } = pannesApplicables([k9k], { kilometrage: 180000, boite_code: '', boite_automatique: false, famille_moteur: 'K9K', designation: '1.5 dCi' })
ok(refsManquantes(applicables, []).length === 1 && refsManquantes(applicables, [k9k.ref]).length === 0, 'comptée une seule fois : réinjectée si absente, jamais en double')
ok(panneCompteDansScore(k9k, 'aucune mention').motif === 'fiche', 'elle pèse comme une panne de fiche, sans dépendre du texte de l’annonce')
// Contre-épreuve : sans la marque, elle redevient une entrée d’atlas non garantie.
ok(!entreeApplicable({ ...k9k, garantie_fiche: false }, { kilometrage: null, boite_code: '', boite_automatique: false, famille_moteur: 'K9K', designation: '1.5 dCi' }).ok, 'contre-épreuve : sans la marque, l’entrée n’est plus garantie')
// La fusion de score et celle du module partagé posent la marque identiquement.
const sc = fs.readFileSync('supabase/functions/score/index.ts', 'utf8')
ok(/garantie_fiche: garde\.garantie_fiche === true \|\| autre\.garantie_fiche === true \|\| \/\^F\/i\.test\(garde\.ref\) \|\| \/\^F\/i\.test\(autre\.ref\),/.test(sc), 'score pose la marque dans sa fusion')
// Barème 11.19 : le POIDS au score relit aussi la garantie (oubli de la 11.18,
// révélé par la Clio II : 51 / 55 / 51 sur trois passages).
ok(/garantie_fiche: catalogueByRef\.get\(String\(p\.source_ref \?\? ""\)\.toUpperCase\(\)\)\?\.garantie_fiche === true \}/.test(sc), 'score : le poids au score reçoit la garantie de fiche (panneCompteDansScore)')
{
  // Toute construction d'entrée passée à panneCompteDansScore / entreeApplicable dans score transmet la garantie.
  const appels = [...sc.matchAll(/panneCompteDansScore\(\s*\{([^}]*)\}/g)].map((m) => m[1])
  ok(appels.length > 0 && appels.every((a) => /garantie_fiche/.test(a)), `chaque appel à panneCompteDansScore dans score transmet garantie_fiche (${appels.length})`)
}
if (ko) { console.log(`\n${ko} échec(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_})`)
