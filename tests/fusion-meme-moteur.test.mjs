// Tests hors ligne : une panne de FICHE ne fusionne qu'avec une entrée du MÊME
// moteur (barème 11.20, décision d'Utku du 26 nov. 2026). Fixture : les 48
// fiches réelles du 26 nov. 2026 et les véhicules des 4 références.
// Usage : node tests/fusion-meme-moteur.test.mjs
import fs from 'node:fs'
import { buildCatalogue, fusionnerEntrees, peutFusionnerPour } from '../supabase/functions/_shared/catalogue.ts'
import { dedupliquerCatalogue } from '../supabase/functions/_shared/dedupPannes.ts'
import { codeEtranger, estDeFiche } from '../supabase/functions/_shared/pannesApplicables.ts'
import { decisionVariante, varianteVehicule } from '../supabase/functions/_shared/variantes.ts'
import { FAMILLES_MOTEUR } from '../src/data/famillesMoteur.js'
let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }
const fiches = JSON.parse(fs.readFileSync('tests/fixtures/fiches-2026-11-26.json', 'utf8'))
const cle = (t) => String(t).toUpperCase().replace(/[^A-Z0-9]/g, '')
const nomDe = (f) => (FAMILLES_MOTEUR.find((x) => x.marque === f.marque && cle(x.famille) === f.famille_norm) ?? FAMILLES_MOTEUR.find((x) => cle(x.famille) === f.famille_norm))?.nom_commercial ?? f.famille_moteur

const dedup = (f, v) => dedupliquerCatalogue(buildCatalogue(f.marque, f), fusionnerEntrees, v ? peutFusionnerPour(v) : undefined).gardees

// 1. Sur TOUTES les fiches : aucune fusion entre moteurs ou versions différents.
let inter = 0
const reviennent = []
for (const f of fiches) {
  const nom = nomDe(f)
  const v = { famille_moteur: f.famille_moteur, designation: nom, motorisation: nom }
  const apres = dedup(f, v)
  const version = varianteVehicule({ motorisation: nom })
  for (const e of apres) {
    if (estDeFiche(e) && /^A/i.test(e.ref)) {
      const etranger = codeEtranger(e.titre, e.symptome, { famille_moteur: f.famille_moteur, designation: nom })
      const variante = decisionVariante(`${e.titre} ${e.symptome ?? ''}`, version).statut
      if (etranger || variante !== 'applicable') { inter++; console.log(`   fusion interdite restée : ${f.marque} ${f.famille_moteur} · ${e.titre}`) }
    }
  }
  // Ce qui revient : pannes de fiche présentes à part après, absorbées avant.
  const avant = new Set(dedup(f, null).filter((e) => /^F/i.test(e.ref)).map((e) => e.ref))
  for (const e of apres.filter((x) => /^F/i.test(x.ref) && !avant.has(x.ref))) reviennent.push(`${f.marque} ${f.famille_moteur} · ${e.ref} ${e.titre}`)
}
ok(inter === 0, `aucune fusion entre moteurs ou versions différents, sur les ${fiches.length} fiches`)
console.log(`\nPannes de fiche qui reviennent dans leur dossier (${reviennent.length}) :\n   ${reviennent.join('\n   ')}`)
for (const m of ['CRBC', 'DW12', 'DW10', 'DV6', 'B47', 'N13']) ok(reviennent.some((x) => x.includes(` ${m} · F`)), `${m} : la panne de fiche revient`)
ok(reviennent.some((x) => x.includes(' DV5 · F1 ')), 'DV5 : la casse de la chaîne interne revient')
// 11.22 : exception « ces deux pannes ne fusionnent pas » (poulie confirmée par
// une phrase de la rédaction de fiches-auto.fr, jugement du 26 nov. 2026).
ok(reviennent.some((x) => x.includes(' DV5 · F2 ')), 'DV5 : la poulie de pompe à eau revient aussi (exception 11.22)')
ok(reviennent.some((x) => x.includes(' EB2 · F1 ')), 'EB2 (fiche générique, version non précisée) : la courroie reste à part, garantie')
ok(reviennent.length === 9, `9 pannes de fiche reviennent : les 7 moteurs (DV5 × 2) + EB2 générique (${reviennent.length})`)

// 2. Les 4 références : catalogue IDENTIQUE avant/après (diff octet par octet).
const vehicules = JSON.parse(fs.readFileSync('tests/fixtures/vehicules-references.json', 'utf8'))
for (const [nom, v] of Object.entries(vehicules)) {
  const f = fiches.find((x) => x.famille_norm === cle(v.famille_moteur) && x.marque.toLowerCase().slice(0, 5) === v.marque.toLowerCase().slice(0, 5))
  const veh = { famille_moteur: v.famille_moteur, designation: [v.modele, v.generation, v.motorisation].filter(Boolean).join(' '), motorisation: v.motorisation, cylindree: v.cylindree }
  const a = JSON.stringify(dedup(f, null)), b = JSON.stringify(dedup(f, veh))
  ok(!!f && a === b, `${nom} (${v.famille_moteur}, ${v.motorisation}) : catalogue identique octet pour octet avant/après`)
}
// 3. Câblage.
const sc = fs.readFileSync('supabase/functions/score/index.ts', 'utf8')
ok(/peutFusionnerPour\(\{\s*famille_moteur: String\(familleResolue\.famille/.test(sc), 'score : la déduplication reçoit le prédicat « même moteur »')
ok(/dedupliquerCatalogue\(cat, fusionnerEntrees, peutFusionnerPour\(/.test(fs.readFileSync('supabase/functions/_shared/stock.ts', 'utf8')), 'stock : même règle')
if (ko) { console.log(`\n${ko} échec(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_})`)
