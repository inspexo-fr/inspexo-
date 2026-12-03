// Tests hors ligne — « Qui paie cette panne ? » (sprint 25).
// Usage : node tests/qui-paie.test.mjs
import { readFileSync } from 'node:fs'
import {
  evaluer, MOTEURS, PROGRAMMES, DEFAUTS, productionDans, tauxGrilleUree,
  MENTION_INFORMATION, MENTION_A_VERIFIER, RELEVE_LE,
} from '../supabase/functions/_shared/quiPaie.ts'

let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }
const AUJ = '2026-12-03'
const id = (libelle) => MOTEURS.find((m) => m.libelle === libelle)?.id
const ev = (e) => evaluer({ aujourdhui: AUJ, ...e })
const prog = (r, p) => r.ok ? r.programmes.find((x) => x.programme === p) : null

// ── 1. Données ─────────────────────────────────────────────────────────────
ok(MOTEURS.length > 150 && new Set(MOTEURS.map((m) => m.id)).size === MOTEURS.length, `libellés commerciaux uniques (${MOTEURS.length})`)
ok(!!id('Peugeot 208 1.2 PureTech 110'), 'le libellé de référence « Peugeot 208 1.2 PureTech 110 » existe')
ok(DEFAUTS.map((d) => d.libelle).join('|').match(/Courroie.*huile.*AdBlue.*Chaîne.*EGR/i), 'défauts en mots simples')
// Toute condition « vérifiée » l'est par le juge : on recoupe avec le relevé.
const juge = JSON.parse(readFileSync('docs/qui-paie-jugement.json', 'utf8'))
ok(juge.length === 35 && juge.every((x) => x.verdict === 'soutenue'), '35 conditions jugées (dont 7 EA189), toutes soutenues')
for (const p of Object.values(PROGRAMMES)) {
  ok(p.conditions.length > 0 && p.sources.length > 0, `${p.id} : conditions et sources présentes`)
  ok(p.conditions.every((c) => c.source && /^https:\/\//.test(c.source)), `${p.id} : chaque condition porte le lien de sa source`)
}
const nonVerifiees = Object.values(PROGRAMMES).flatMap((p) => p.conditions.filter((c) => !c.verifiee).map((c) => `${p.id}/${c.id}`))
ok(JSON.stringify(nonVerifiees) === JSON.stringify(['adblue/grille', 'adblue/huit_ans', 'adblue/recidive']), `conditions non jugées = exactement la grille (image) et les 2 points de la page Commission (${nonVerifiees.join(', ')})`)

// ── 2. Règles ──────────────────────────────────────────────────────────────
const m = (s) => { const [a, b] = s.split('-').map(Number); return a * 12 + b - 1 }
ok(productionDans(m('2014-03'), m('2014-04'), m('2025-12')) === 'non', 'mise en circulation avant le début : production forcément hors période')
ok(productionDans(m('2014-09'), m('2014-04'), m('2025-12')) === 'a_confirmer', 'juste après le début : à confirmer avec le VIN')
ok(productionDans(m('2020-09'), m('2014-01'), m('2020-08')) === 'a_confirmer', 'juste après la fin : à confirmer (stock)')
ok(productionDans(m('2021-09'), m('2014-01'), m('2020-08')) === 'non', 'plus de 12 mois après la fin : hors période')
ok(tauxGrilleUree(30000) === 90 && tauxGrilleUree(150000) === 40 && tauxGrilleUree(210000) === 30 && tauxGrilleUree(210001) === 0, 'grille AdBlue lue sur le PDF')
{
  const r = ev({ moteur: id('Peugeot 208 1.2 PureTech 110'), mec: '2019-05', km: 70000, defaut: 'courroie' })
  ok(r.ok && prog(r, 'puretech')?.statut === 'dans_les_conditions' && prog(r, 'puretech').voie === 'reparation_reseau', '208 PureTech 110 de 2019 à 70 000 km : couvert, réparation dans le réseau')
  ok(r.mention === MENTION_INFORMATION, '« Information, pas un conseil juridique. » sous chaque résultat')
  ok(r.courrier && !/article|code civil|L\.?\s?\d|vice caché|tribunal|mise en demeure/i.test(r.courrier), 'courrier sans argument juridique')
  ok(/\[à compléter\]/.test(r.courrier) && r.courrier.includes('Peugeot 208 1.2 PureTech 110'), 'courrier déterministe, VIN à compléter')
  ok(prog(r, 'puretech').conditions.every((c) => c.verifiee ? c.mention === null : c.mention === MENTION_A_VERIFIER), 'chaque condition non jugée porte « condition à vérifier sur la source »')
}
ok(prog(ev({ moteur: id('Peugeot 208 1.2 PureTech 110'), mec: '2015-01', km: 70000, defaut: 'courroie' }), 'puretech').statut === 'hors_conditions', 'plus de 10 ans : hors conditions')
ok(prog(ev({ moteur: id('Peugeot 208 1.2 PureTech 110'), mec: '2019-05', km: 185000, defaut: 'courroie' }), 'puretech').statut === 'hors_conditions', 'plus de 180 000 km : hors conditions')
ok(prog(ev({ moteur: id('Peugeot 108 1.0 VTi 72'), mec: '2016-05', km: 60000, defaut: 'huile' }), 'puretech') === undefined, '1.0 atmo + huile : aucune condition publiée, pas de programme')
{
  const r = ev({ moteur: id('Peugeot 208 1.2 PureTech 110'), mec: '2019-05', km: 70000, defaut: 'chaine' })
  ok(r.ok && r.programmes.length === 0 && /^Aucun programme publié connu de notre base au 03\/12\/2026/.test(r.aucun) && /ne veut pas dire qu'il n'existe aucun recours/.test(r.aucun), 'aucun programme : phrase exacte, sans piste juridique')
  ok(r.courrier === null, 'aucun programme : pas de courrier')
}
ok(prog(ev({ moteur: id('Peugeot 308 1.5 BlueHDi 130'), mec: '2019-03', km: 90000, defaut: 'chaine' }), 'bluehdi')?.statut === 'dans_les_conditions', '308 1.5 BlueHDi de 2019 : chaîne couverte')
ok(prog(ev({ moteur: id('Peugeot 308 1.6 BlueHDi 120'), mec: '2016-03', km: 90000, defaut: 'chaine' }), 'bluehdi') === undefined, '1.6 BlueHDi : le programme chaîne ne vise que le 1.5')
ok(ev({ moteur: 'inconnu', mec: '2019-05', km: 1, defaut: 'courroie' }).ok === false, 'moteur inconnu refusé')
ok(ev({ moteur: id('Peugeot 208 1.2 PureTech 110'), mec: '2027-05', km: 1, defaut: 'courroie' }).ok === false, 'date future refusée')

// ── 3. Les 6 CAS RÉELS (presse et associations de consommateurs) ───────────
// Une donnée absente de la source est fixée dans la période plausible, et le
// test vérifie que le verdict NE DÉPEND PAS de cette valeur (« robuste »).
const CAS = [
  { nom: 'PureTech — Peugeot 2008, courroie remplacée chez Euro Repar (indépendant) en 06/2024', source: 'https://www.test-achats.be/plainte/plaintes-publiques/demande-de-remboursement/784c180a2e5e4471da',
    reel: 'refus (réparation hors réseau)', entree: { moteur: id('Peugeot 2008 1.2 PureTech 130'), mec: '2020-05', km: 63139, defaut: 'courroie', reparation: 'independant', date_reparation: '2024-06' },
    attendu: (r) => prog(r, 'puretech').statut === 'hors_conditions' && prog(r, 'puretech').motifs.some((x) => /hors du réseau/.test(x)),
    variantes: [{ mec: '2019-12' }, { mec: '2020-06' }, { moteur: id('Peugeot 2008 1.2 PureTech 100') }] },
  { nom: 'PureTech — Citroën C3 1.2 PureTech de 2017, réparée en 2024, moteur et courroie pris en charge', source: 'https://www.test-achats.be/plainte/plaintes-publiques/refus-intervention-demande-i/06ac3e23134800125b',
    reel: 'éligible : moteur et courroie pris en charge (main-d’œuvre refusée, sans explication)', entree: { moteur: id('Citroën C3 1.2 PureTech 82'), mec: '2017-06', km: 90000, defaut: 'courroie', reparation: 'reseau', date_reparation: '2024-06' },
    attendu: (r) => prog(r, 'puretech').statut === 'dans_les_conditions' && prog(r, 'puretech').voie === 'remboursement_plateforme',
    variantes: [{ mec: '2017-01' }, { mec: '2017-12' }, { km: 60000 }, { moteur: id('Citroën C3 1.2 PureTech 110') }] },
  { nom: 'AdBlue — Peugeot de 2021, dossier non ouvert « en raison de son numéro de châssis »', source: 'https://www.test-achats.be/plainte/plaintes-publiques/adblue/e20b67028b06dd4890',
    reel: 'refus (fabrication hors période, lu sur le VIN)', entree: { moteur: id('Peugeot 208 1.5 BlueHDi 100'), mec: '2021-06', km: 60000, defaut: 'adblue', reparation: 'reseau', date_reparation: '2025-05' },
    attendu: (r) => ['hors_conditions', 'a_confirmer'].includes(prog(r, 'adblue').statut) && [...prog(r, 'adblue').motifs, ...prog(r, 'adblue').a_confirmer].some((x) => /fabrication/.test(x)) && prog(r, 'adblue').statut !== 'dans_les_conditions',
    variantes: [{ mec: '2021-01' }, { mec: '2021-12' }] },
  { nom: 'AdBlue — Peugeot 208 immatriculée en 03/2021 (commandée en 2020), ~90 000 km, refus', source: 'https://www.test-achats.be/plainte/plaintes-publiques/probl-C3-A8me-li-C3-A9-ad-blue/b623eb1593e2214abf',
    reel: 'refus', entree: { moteur: id('Peugeot 208 1.5 BlueHDi 100'), mec: '2021-03', km: 90000, defaut: 'adblue', reparation: 'reseau', date_reparation: '2024-12' },
    attendu: (r) => prog(r, 'adblue').statut !== 'dans_les_conditions' && prog(r, 'adblue').a_confirmer.some((x) => /fabrication à confirmer avec le VIN/.test(x)),
    variantes: [] },
  { nom: '1.5 BlueHDi — DS 7, chaîne en 04/2026, réparée dans un garage indépendant', source: 'https://www.test-achats.be/plainte/plaintes-publiques/probl-C3-A8me-de-remboursement/f09fd6a1ac219cc709',
    reel: 'refus (réparation hors réseau, entretien fait soi-même)', entree: { moteur: id('DS DS 7 Crossback 1.5 BlueHDi 130'), mec: '2019-06', km: 100000, defaut: 'chaine', reparation: 'independant', date_reparation: '2026-04' },
    attendu: (r) => prog(r, 'bluehdi').statut === 'hors_conditions' && prog(r, 'bluehdi').motifs.some((x) => /hors du réseau/.test(x)),
    variantes: [{ mec: '2018-06' }, { mec: '2021-06' }, { km: 200000 }] },
  { nom: '1.5 BlueHDi — Peugeot 2008 BlueHDi 130, 56 000 km, chaîne cassée en 11/2023, entretien en retard de 6 mois', source: 'https://www.quechoisir.org/actualite-moteur-diesel-1-5-bluehdi-de-stellantis-la-grogne-monte-n132914/',
    reel: 'refus (un entretien fait six mois en retard)', entree: { moteur: id('Peugeot 2008 1.5 BlueHDi 130'), mec: '2020-03', km: 56000, defaut: 'chaine' },
    attendu: (r) => prog(r, 'bluehdi').a_confirmer.some((x) => /3 mois \(ou 3 000 km\) de retard au plus/.test(x)),
    variantes: [{ mec: '2020-09' }, { mec: '2021-03' }] },
]
console.log('\n| Cas | Issue réelle | Réponse de l’outil | Juste |')
console.log('|---|---|---|---|')
let justes = 0
for (const c of CAS) {
  const r = ev(c.entree)
  const pr = r.ok ? r.programmes[0] : null
  const juste = r.ok && c.attendu(r)
  const robuste = c.variantes.every((v) => { const rv = ev({ ...c.entree, ...v }); return rv.ok && c.attendu(rv) })
  if (juste && robuste) justes++
  const rep = pr ? `${pr.statut}${pr.motifs[0] ? ' — ' + pr.motifs[0] : pr.a_confirmer[0] ? ' — ' + pr.a_confirmer[0] : ''}` : (r.aucun ?? r.erreur)
  console.log(`| ${c.nom} | ${c.reel} | ${rep.slice(0, 170)} | ${juste && robuste ? 'oui' : 'NON'} |`)
  ok(juste, `cas réel : ${c.nom}`)
  ok(robuste, `cas réel robuste aux données absentes : ${c.nom}`)
}
ok(justes === 6, `6 cas réels sur 6 justes (${justes})`)
ok(RELEVE_LE === '2026-12-03', 'date du relevé affichée')
{ // EA189 (jugé le 3 déc. 2026, page officielle Škoda France)
  const r = ev({ moteur: id('Volkswagen Golf VI 1.6 TDI 105'), mec: '2011-04', km: 160000, defaut: 'egr' })
  const e = prog(r, 'ea189')
  ok(e && e.statut === 'a_confirmer' && e.a_confirmer[0] === "Mise à jour EA189 probablement faite il y a plus de 24 mois : la mesure a de fortes chances d'être échue, demandez sa date (facture ou carnet).", 'EA189 mis en circulation avant 2019 : « probablement échue », en tête, sans promesse')
  ok(e.prise_en_charge && !/garanti|certain|assur/i.test(e.a_confirmer.join(' ')), 'EA189 : aucune promesse dans les réserves')
  const e19 = prog(ev({ moteur: id('Volkswagen Golf VI 1.6 TDI 105'), mec: '2019-02', km: 60000, defaut: 'egr' }), 'ea189')
  ok(/moins de 24 mois/.test(e19.a_confirmer[0]), 'EA189 mis en circulation en 2019 ou après : réserve standard (date de la mise à jour)')
  ok(prog(ev({ moteur: id('Volkswagen Golf VI 1.6 TDI 105'), mec: '2011-04', km: 160000, defaut: 'egr', reparation: 'independant', date_reparation: '2025-01' }), 'ea189').statut === 'hors_conditions', 'EA189 : réparation hors réseau = hors conditions')
  ok(prog(ev({ moteur: id('Volkswagen Golf VI 1.6 TDI 105'), mec: '2011-04', km: 160000, defaut: 'courroie' }), 'ea189') === undefined, 'EA189 : ne vise pas la courroie')
  ok(MOTEURS.filter((m) => m.type === 'vag_ea189').every((m) => /\s(VI|V|B7|B8|I|II|III|IV|8P|8R)$/.test(m.modele) || ['A1', 'Yeti'].includes(m.modele)), 'EA189 : chaque libellé porte la génération du modèle (pas de confusion avec l’EA288)')
}
{ // Décision du 3 déc. : AdBlue, 1re mise en circulation après août 2021.
  const r = ev({ moteur: id('Peugeot 208 1.5 BlueHDi 100'), mec: '2021-09', km: 40000, defaut: 'adblue' })
  const a = prog(r, 'adblue')
  ok(a.statut === 'a_confirmer' && a.a_confirmer[0] === 'Date de fabrication probablement hors de la période publiée (janvier 2014 – août 2020), à confirmer avec le VIN.', 'AdBlue après août 2021 : « probablement hors de la période publiée… à confirmer avec le VIN », en tête')
  ok(a.prise_en_charge === null && a.voie === null && r.courrier === null, 'AdBlue probablement hors période : ni prise en charge annoncée, ni courrier')
  const b = prog(ev({ moteur: id('Peugeot 208 1.5 BlueHDi 100'), mec: '2021-08', km: 40000, defaut: 'adblue' }), 'adblue')
  ok(!b.probablement_hors && b.a_confirmer.some((x) => /^Date de fabrication à confirmer avec le VIN/.test(x)), 'AdBlue en août 2021 : seulement « à confirmer avec le VIN »')
  const c = prog(ev({ moteur: id('Peugeot 308 1.6 BlueHDi 120'), mec: '2013-11', km: 90000, defaut: 'adblue' }), 'adblue')
  ok(c.statut === 'hors_conditions', 'AdBlue mis en circulation avant 2014 : hors période, sans réserve')
}

{ // Décision d'Utku (3 déc.) : depuis l'EA189, les sources ne sont plus toutes de Stellantis.
  const page = readFileSync('src/pages/QuiPaiePage.jsx', 'utf8')
  ok(page.includes('Les conditions proviennent des documents publiés') && page.includes('par les constructeurs, avec le lien sous chaque résultat'), 'mention générale : « documents publiés par les constructeurs, avec le lien sous chaque résultat »')
  ok(!/publiés par\s+Stellantis/.test(page), 'plus de « publiés par Stellantis » en mention générale')
}
if (ko) { console.log(`\n${ko} échec(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_})`)
