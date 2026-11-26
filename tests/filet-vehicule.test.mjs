// Tests hors ligne : le filet de garantie décrit le véhicule RÉSOLU par le
// serveur (barème 11.21, décision d'Utku du 26 nov. 2026).
//
// PREUVE (gratuite) : on rejoue la partie DÉTERMINISTE du passage de la Clio II
// à 55 (dossier d'éval du 26 nov.), à partir de ce qu'il a ENREGISTRÉ : les
// pannes retenues ce passage-là et les faits remis au barème. ⚠️ La réponse
// brute du modèle n'est pas conservée par `score` ; ce qui est rejoué est tout
// ce qui suit cette réponse — catalogue réel, filet, barème.
// Usage : node tests/filet-vehicule.test.mjs
import fs from 'node:fs'
import { buildCatalogue, fusionnerEntrees } from '../supabase/functions/_shared/catalogue.ts'
import { dedupliquerCatalogue } from '../supabase/functions/_shared/dedupPannes.ts'
import { codeEtranger, entreeApplicable, pannesApplicables, refsManquantes } from '../supabase/functions/_shared/pannesApplicables.ts'
import { decisionVariante, varianteVehicule } from '../supabase/functions/_shared/variantes.ts'
import { calculerAxes } from '../supabase/functions/_shared/bareme.ts'
import { FAMILLES_MOTEUR } from '../src/data/famillesMoteur.js'
let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }
const fiches = JSON.parse(fs.readFileSync('tests/fixtures/fiches-2026-11-26.json', 'utf8'))
const rejeu = JSON.parse(fs.readFileSync('tests/fixtures/clio-55-2026-11-26.json', 'utf8'))
const v = rejeu.vehicule

// Catalogue tel que `score` le présente au filet : construit, dédoublonné,
// codes étrangers retirés, autre version retirée (mêmes filtres que le dossier).
const k9k = fiches.find((f) => f.famille_norm === 'K9K')
const designation = [v.modele, v.generation, v.motorisation].filter(Boolean).join(' ')
const version = varianteVehicule({ cylindree: v.cylindree, motorisation: v.motorisation })
const catalogue = dedupliquerCatalogue(buildCatalogue(v.marque, k9k), fusionnerEntrees).gardees
  .filter((e) => !codeEtranger(e.titre, e.symptome, { famille_moteur: v.famille_moteur, designation }))
  .filter((e) => decisionVariante(`${e.titre} ${e.symptome ?? ''}`, version).statut === 'applicable')
const citees = catalogue.filter((e) => rejeu.pannes_retenues.includes(e.titre)).map((e) => e.ref)
ok(citees.length === 3, `les 3 pannes retenues ce passage-là sont retrouvées dans le catalogue (${citees.join(', ')})`)

const ancien = { kilometrage: v.kilometrage, boite_code: '', boite_automatique: false, famille_moteur: '', designation: v.modele }
const nouveau = { kilometrage: v.kilometrage, boite_code: '', boite_automatique: false, famille_moteur: v.famille_moteur, designation }
const reinjAncien = refsManquantes(pannesApplicables(catalogue, ancien).applicables, citees)
const reinjNouveau = refsManquantes(pannesApplicables(catalogue, nouveau).applicables, citees)
const delphi = catalogue.find((e) => /Injecteurs Delphi/.test(e.titre))
ok(!reinjAncien.includes(delphi.ref), 'AVANT (famille lue dans l’identification brute, toujours vide) : « Injecteurs Delphi (K9K) » n’est pas réinjectée')
ok(reinjNouveau.includes(delphi.ref), 'APRÈS (11.21, famille résolue « K9K ») : elle est réinjectée par le filet')

// Barème sur les faits ENREGISTRÉS, avec et sans la panne réinjectée.
const scoreDe = (faits) => calculerAxes(faits).score
ok(scoreDe(rejeu.faits) === 55, `faits enregistrés tels quels : 55 (obtenu ${scoreDe(rejeu.faits)})`)
// Même reclassement que `score` (« gravité par conséquence ») : coût publié
// > 3 000 € ou > 30 % du prix demandé ⇒ « casse ».
const prix = rejeu.faits.prix_affiche
const cout = delphi.cout_max_eur ?? delphi.cout_min_eur
const gravite = delphi.gravite === 'securite' || cout == null ? delphi.gravite : (cout > 3000 || (prix > 0 && cout > prix * 0.3)) ? 'casse' : cout >= 500 ? 'majeure' : 'mineure'
console.log(`   Delphi : coût ${delphi.cout_min_eur}–${delphi.cout_max_eur} €, prix demandé ${prix} € ⇒ gravité « ${gravite} »`)
const fait = { gravite, rappel_code: null, rappel_officiel: false, couverte_garantie: false, rappel_confirme_effectue: false }
const faits1121 = { ...rejeu.faits, pannes: [fait, ...rejeu.faits.pannes] }
ok(scoreDe(faits1121) === 51, `avec la 11.21, le même passage donne 51 (obtenu ${scoreDe(faits1121)})`)

// Une panne d'une AUTRE version ne devient jamais garantie : le filet ne voit
// que le catalogue déjà filtré par la règle de version.
const autre = { ...delphi, ref: 'F99', titre: 'Panne propre au 1.5 dCi 110 ch', symptome: '' }
ok(decisionVariante(`${autre.titre}`, version).statut !== 'applicable', 'une panne « 1.5 dCi 110 ch » est retirée par la règle de version (véhicule 65 ch) avant le filet')
const sc = fs.readFileSync('supabase/functions/score/index.ts', 'utf8')
const iFiltre = sc.indexOf('const questionsVariante: string[] = [];'), iFilet = sc.indexOf('const vApp = {')
ok(iFiltre > 0 && iFiltre < iFilet && sc.slice(iFiltre, iFilet).match(/catalogue = /g).length === 1, 'score : entre le filtre de version et le filet, le catalogue n’est que filtré (même liste que le dossier)')
ok(/famille_moteur: String\(familleResolue\.famille \?\? ""\),\s*designation: \[vehiculePublic\.modele, vehiculePublic\.generation, vehiculePublic\.motorisation\]/.test(sc), 'score : le filet lit la famille résolue, la génération et la motorisation')

// INVENTAIRE : pannes de fiche qui nomment le code de leur moteur et
// redeviennent garanties (toutes les fiches).
const inventaire = {}
for (const f of fiches) {
  const nom = (FAMILLES_MOTEUR.find((x) => x.marque === f.marque && x.famille.toUpperCase().replace(/[^A-Z0-9]/g, '') === f.famille_norm) ?? FAMILLES_MOTEUR.find((x) => x.famille.toUpperCase().replace(/[^A-Z0-9]/g, '') === f.famille_norm))?.nom_commercial ?? f.famille_moteur
  const vA = { kilometrage: null, boite_code: '', boite_automatique: false, famille_moteur: '', designation: '' }
  const vN = { ...vA, famille_moteur: f.famille_moteur, designation: nom }
  const ver = varianteVehicule({ motorisation: nom })
  for (const e of buildCatalogue(f.marque, f).filter((x) => /^F/.test(x.ref))) {
    if (decisionVariante(`${e.titre} ${e.symptome ?? ''}`, ver).statut !== 'applicable') continue
    if (!entreeApplicable(e, vA).ok && entreeApplicable(e, vN).ok) (inventaire[`${f.marque} ${f.famille_moteur}`] ??= []).push(e.titre)
  }
}
const total = Object.values(inventaire).reduce((s, x) => s + x.length, 0)
console.log(`\nINVENTAIRE — pannes de fiche qui redeviennent garanties : ${total}`)
for (const [m, t] of Object.entries(inventaire)) console.log(`   ${m} (${t.length}) : ${t.map((x) => x.slice(0, 60)).join(' | ')}`)
ok(total > 0, 'inventaire produit')
if (ko) { console.log(`\n${ko} échec(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_})`)
