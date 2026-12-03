// Double prix relevé d'office (barème 11.24, décision d'Utku du 3 déc. 2026).
// Usage : node tests/double-prix.test.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { detecterDoublePrix, decritLeMemeEcart } from '../supabase/functions/_shared/doublePrix.ts'
import { calculerAxes } from '../supabase/functions/_shared/bareme.ts'
let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }

// 1. Détection.
const s7 = readFileSync('tests/eval/audi-s7-intermediaire/annonce.txt', 'utf8')
const d = detecterDoublePrix(s7)
ok(d && d.entete === 31990 && d.vente === 33490, 'S7 : en-tête 31 990 € ≠ prix de vente 33 490 €')
ok(d.incoherence === "L'annonce affiche 31 990 € en en-tête mais 33 490 € comme prix de vente dans le texte.", 'texte de l’incohérence')
ok(detecterDoublePrix('Peugeot 208\n12 490 €\nTrès bon état\nPrix de vente : 12 490 €') === null, 'mêmes prix : rien')
ok(detecterDoublePrix('Peugeot 208\n12 490 €\nTrès bon état') === null, 'prix de vente absent : rien (on n’invente pas un écart)')
ok(detecterDoublePrix('Peugeot 208\nTrès bon état, 12 490 € à débattre\nPrix de vente : 13 000 €') === null, 'en-tête absent (prix dans une phrase) : rien')
ok(detecterDoublePrix('Clio\n9 990€\nSOIT UN MONTANT TOTAL DE 10 385€') === null, 'le montant total (frais compris) n’est pas un prix de vente')
ok(detecterDoublePrix('Golf\nPrix : 15 900 €\n...\nPRIX DE VENTE : 16 400 EUR')?.vente === 16400, 'formes « Prix : » et « EUR »')
const neutres = readdirSync('tests/eval').filter((c) => c !== 'audi-s7-intermediaire' && existsSync(`tests/eval/${c}/annonce.txt`))
const faux = neutres.filter((c) => detecterDoublePrix(readFileSync(`tests/eval/${c}/annonce.txt`, 'utf8')))
ok(faux.length === 0, `aucun faux positif sur les ${neutres.length} autres annonces d’éval${faux.length ? ' : ' + faux.join(', ') : ''}`)

// 2. Un même fait ne compte qu'une fois.
ok(decritLeMemeEcart("L'annonce affiche 31 990 € en en-tête mais le montant total réellement dû est de 33 885 €", d), 'l’incohérence du modèle sur le même écart est reconnue')
ok(!decritLeMemeEcart("L'annonce exclut la garantie légale de conformité : demandez le mandat.", d), 'une autre incohérence est conservée')

// 3. PREUVE HORS LIGNE : les deux passages du 26 nov. (39 et 38) convergent vers 38.
const appliquer = (incs) => [d.incoherence, ...incs.filter((i) => !decritLeMemeEcart(i, d))]
for (const f of ['s7-39-2026-11-26', 's7-38-2026-11-26']) {
  const x = JSON.parse(readFileSync(`tests/fixtures/${f}.json`, 'utf8'))
  const avant = calculerAxes(x.faits).score
  const apres = calculerAxes({ ...x.faits, incoherences: appliquer(x.incoherences).length }).score
  console.log(`   ${f} : ${x.incoherences.length} incohérence(s) → ${appliquer(x.incoherences).length} ; score ${avant} → ${apres}`)
  ok(avant === x.score, `${f} : le barème rejoué redonne le score enregistré (${x.score})`)
  ok(apres === 38, `${f} : avec le double prix relevé d’office, rouge 38 (obtenu ${apres})`)
}

// 4. Branchement dans score : incohérence SERVEUR (exempte du filtre linguistique), avant le filtre.
const s = readFileSync('supabase/functions/score/index.ts', 'utf8')
const iDp = s.indexOf('detecterDoublePrix(text)'), iPush = s.indexOf('incoherencesServeur.push(dp.incoherence)'), iFiltre = s.indexOf('filtrerIncoherences(incoherences, incoherencesServeur)')
ok(iDp > 0 && iPush > iDp && iFiltre > iPush, 'posée par le serveur AVANT le filtre linguistique, donc exempte')

// 5. 11.25 — la critique ne peut ni supprimer ni reformuler une incohérence serveur.
{
  const iMap = s.indexOf("(incoherencesServeur.includes(x) ? x : keepOrRephrase(`I${i + 1}`, x))")
  ok(iMap > 0, 'critique : une incohérence serveur est conservée telle quelle')
  ok(iMap > s.indexOf('incoherencesServeur.push(dp.incoherence)'), 'le double prix est inscrit comme incohérence serveur AVANT la critique')
}
if (ko) { console.log(`\n${ko} échec(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_})`)
