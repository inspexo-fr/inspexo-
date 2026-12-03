// Chantier A — les conditions PureTech et AdBlue passent au juge (2 votes,
// +1 en désaccord ; silence ≠ vote), sur le DOCUMENT OFFICIEL de conditions,
// avec des extraits verbatim pour centrer la lecture (PDF de 96 pages).
// Mur : 0,15 € au COÛT MAXIMAL (règle du 28 nov. 2026) — 0,07 € par document.
// Toute condition non confirmée s'affiche « condition à vérifier sur la source ».
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
const env = {}
for (const l of (existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : '').split('\n')) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '') }
const H = { 'Content-Type': 'application/json', Authorization: `Bearer ${env.REACT_APP_SUPABASE_ANON_KEY}`, 'x-eval-secret': env.EVAL_BYPASS_SECRET }
// Mur porté à 0,17 € par Utku le 3 déc. 2026 (AdBlue). `--seul <programme>` rejoue un seul document,
// en comptant la dépense déjà faite (`--deja <eur>`).
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null }
// BlueHDi : mur 0,14 € accordé par Utku le 3 déc. 2026 (`--mur`).
const MUR = Number(arg('--mur') ?? 0.17), MAX_PAR_DOC = 0.07
const DOCS = [
  { programme: 'puretech', cible: 'Peugeot/Citroën/DS/Opel 1.0 et 1.2 PureTech (EB)', moteur: 'STELLANTIS-PURETECH-EB',
    url: 'https://eb2conditions.stellantis-support.com/2026-05-11_PureTech_Terms_and_Conditions_ALL_LANGUAGES.pdf',
    affs: [
      ['periode', "Pour être indemnisé, l'incident doit s'être produit entre le 01/01/2022 et le 31/12/2024.", "L'incident s'est produit entre le 01/01/2022 et le 31/12/2024"],
      ['courroie_atmo', 'Problème de courroie : moteurs 1.0 / 1.2 PureTech atmosphériques produits de juin 2012 à juin 2022.', 'PureTech atmosphérique produit de juin 2012 à juin 2022'],
      ['courroie_turbo', 'Problème de courroie : moteurs 1.2 PureTech turbo produits d’avril 2014 à décembre 2025.', 'PureTech turbo produit d'],
      ['segmentation', 'Surconsommation d’huile liée à la segmentation des pistons : moteur 1.2 PureTech avant EURO 6.2, d’avril 2014 à juillet 2018.', 'avant EURO 6.2, d'],
      ['separateur', 'Surconsommation d’huile liée au séparateur d’huile : moteur 1.2 PureTech EURO 6.2 et au-delà, de février 2018 à décembre 2025.', 'février 2018 à décembre 2025'],
      ['duree', 'Le véhicule doit être couvert par l’extension de garantie de 10 ans / 180 000 km, comptée depuis le début de garantie (en général la 1re immatriculation).', 'extension de garantie (10 ans / 180 000 km)'],
      ['entretien', 'L’entretien doit suivre les recommandations du constructeur, par tout professionnel ; 3 dernières factures ou carnet tamponné ; retard toléré de 3 mois / 3 000 km.', 'retard maximum de 3 mois'],
      ['reseau', 'Le diagnostic et la réparation doivent avoir été faits par un réparateur du réseau agréé Stellantis.', 'Le diagnostic et la réparation doivent avoir été effectués par un réparateur appartenant au réseau agréé Stellantis'],
      ['pieces', 'Pièces demandées : pièce d’identité, VIN, carte grise, facture de la réparation, 3 dernières factures d’entretien ou carnet tamponné.', 'Document d'],
      ['proprietaire', 'Il faut être propriétaire du véhicule pour faire la réclamation.', 'vous devez être le propriétaire du véhicule pour faire la réclamation'],
    ] },
  { programme: 'adblue', cible: 'Réservoir d’urée (AdBlue) Peugeot/Citroën/DS/Opel diesel', moteur: 'STELLANTIS-UREE-SCR',
    url: 'https://adblue-conditions-fr.tiiny.site/2025-06-11-Urea-Tank-Terms-and-Conditions.pdf',
    affs: [
      ['perimetre', 'Couverture spéciale pour les véhicules diesel Peugeot, Citroën, DS et Opel fabriqués entre janvier 2014 et août 2020, réparés dans le réseau agréé.', 'Citroën, DS et Opel fabriqués entre janvier'],
      ['moins5', 'Moins de 5 ans et au plus 150 000 km : le prix des pièces est couvert à 100 %.', 'Le prix des pièces est couvert à 100 %'],
      ['plus5', 'De 5 à 8 ans ou plus de 150 000 km : le prix des pièces est couvert selon le kilométrage (tableau).', 'Le prix des pièces est couvert en fonction du kilométrage du véhicule'],
      ['main_oeuvre', 'Une participation de 30 € à la main-d’œuvre s’ajoute.', 'une mesure complémentaire sous la forme de 30 €'],
      ['rattrapage_date', 'Rattrapage par la plateforme : la réparation a eu lieu après le 1er janvier 2021.', 'a eu lieu après le 1er janvier 2021'],
      ['rattrapage_contribution', 'Rattrapage : le client a déjà reçu une contribution d’une couverture spéciale précédente.', 'client a déjà reçu une contribution'],
      ['rattrapage_montants', 'Montants du rattrapage : 50 €, 100 € ou 200 €, plus 30 €.', '50 €, 100 € ou 200 €'],
      ['renonciation', 'Accepter l’offre de rattrapage suppose de renoncer à toute réclamation sur ce problème.', 'renoncer à toute réclamation'],
      ['proprietaire', 'Le demandeur doit avoir été propriétaire au moment de la réparation et l’avoir payée.', 'propriétaire du véhicule au moment de la réparation'],
    ] },
  { programme: 'bluehdi', cible: 'Peugeot/Citroën/DS/Opel/Fiat 1.5 BlueHDi (DV5)', moteur: 'STELLANTIS-DV5',
    url: 'https://dv5conditions.stellantis-support.com/2026-04-20_DV5_Terms_and_Conditions_ALL_LANGUAGES.pdf',
    affs: [
      ['periode', "Pour être remboursé, l'incident doit s'être produit entre le 1er janvier 2023 et le 30 juin 2025.", "L’incident s’est produit entre le 1er janvier 2023"],
      ['duree', 'Le véhicule doit être couvert par la garantie étendue de 10 ans / 240 000 km, comptée depuis le début de garantie (en général la 1re immatriculation).', '10 ans/240 000 km'],
      ['entretien', 'Entretien selon les recommandations du constructeur par un professionnel, huiles aux normes ; 3 dernières factures ou carnet ; retard toléré de 3 mois / 3 000 km.', 'retard maximum de 3 mois/3 000 km'],
      ['reseau', 'Le diagnostic et la réparation de la chaîne d’arbre à cames doivent avoir été faits par un concessionnaire agréé du réseau Stellantis.', 'Le diagnostic et la réparation de la chaîne d’arbre à cames doivent avoir été effectués'],
      ['proprietaire', 'Le demandeur était propriétaire au moment de l’incident et a payé la réparation.', 'propriétaire du véhicule au moment de l’incident et a payé la réparation'],
      ['pieces', 'Pièces demandées : pièce d’identité, VIN, carte grise, facture de la réparation, 3 dernières factures d’entretien ou carnet.', 'Facture relative à l’incident pour la réparation effectuée'],
    ] },
  { programme: 'bluehdi_communique', cible: 'Peugeot/Citroën/DS/Opel/Fiat 1.5 BlueHDi (DV5)', moteur: 'STELLANTIS-DV5',
    url: 'https://web.archive.org/web/20260615112127id_/https://www.media.stellantis.com/fr-fr/corporate/press/stellantis-etend-sa-couverture-speciale-pour-les-moteurs-1-5-bluehdi-a-10-ans-ou-240-000-km-et-introduit-un-remboursement-retroactif-pour-les-problemes-anterieurs-des-consommateurs-europeens',
    affs: [
      ['production', 'La couverture spéciale concerne les moteurs diesel 1.5 BlueHDi produits entre octobre 2017 et janvier 2023, pour les problèmes de chaîne d’arbre à cames.', 'produits entre octobre 2017 et janvier 2023'],
      ['prise_en_charge', 'Stellantis prend en charge 100 % des coûts de pièces et de main-d’œuvre jusqu’à 10 ans ou 240 000 km, sous conditions.', '100 % des co'],
      ['marques', 'La plateforme est accessible depuis les sites de Citroën, DS Automobiles, Opel/Vauxhall, Fiat et Peugeot.', 'Fiat et Peugeot'],
    ] },
  { programme: 'ea189', cible: 'Volkswagen/Audi/Seat/Škoda diesel EA189 (1.2, 1.6, 2.0 TDI)', moteur: 'VAG-EA189',
    url: 'https://www.skoda.fr/informations/ea189-mesure-restauration-confiance-client',
    affs: [
      ['duree_km', 'La mesure de restauration de la confiance s’applique 24 mois à partir de la mise en œuvre de la mesure technique, et seulement aux véhicules de moins de 250 000 km à ce moment (au premier des deux termes échu).', 'pour une période de 24 mois à partir du jour où la mesure technique est exécutée'],
      ['marques', 'Elle s’applique aux modèles Volkswagen, Audi, Seat, Škoda et Volkswagen Véhicules Utilitaires équipés d’un moteur diesel EA189 sur lesquels la mesure technique a été exécutée.', 'Volkswagen, Audi, Seat'],
      ['composants', 'Elle couvre 11 composants du recyclage des gaz d’échappement, de l’injection et du traitement des gaz d’échappement (dont sonde lambda, vanne de recyclage des gaz, injecteurs).', 'couvre au total 11 composants'],
      ['action_entretien', 'Conditions : véhicule traité dans le cadre de l’action de service 23R6 et correctement entretenu selon les échéances prévues par le constructeur.', 'correctement entretenu conformément aux échéances'],
      ['reseau', 'Elle ne peut être réclamée, évaluée et exécutée qu’auprès d’un prestataire de service agréé.', 'uniquement être réclamée, évaluée et exécutée'],
      ['vin', 'Elle est associée au numéro de châssis (VIN) et suit le véhicule s’il est revendu pendant les 24 mois.', 'associée au numéro de châssis du véhicule'],
      ['retroactif', 'Elle s’applique rétroactivement aux véhicules déjà traités, à partir de la date de l’action de service.', 'également applicable rétroactivement'],
    ] },
]
let cout = Number(arg('--deja') ?? 0)
const SEULS = (arg('--seul') ?? '').split(',').filter(Boolean)
const sortie = existsSync('docs/qui-paie-jugement.json') && SEULS.length ? JSON.parse(readFileSync('docs/qui-paie-jugement.json', 'utf8')).filter((x) => !SEULS.includes(x.programme)) : []
for (const d of DOCS) {
  if (SEULS.length && !SEULS.includes(d.programme)) continue
  if (cout + MAX_PAR_DOC > MUR + 1e-9) { console.log(`⏸ mur : ${d.programme} non joué (${cout.toFixed(3)} € + ${MAX_PAR_DOC} € max > ${MUR} €)`); break }
  const affs = d.affs.map(([id, texte, extrait]) => ({ id, texte, extraits: [extrait] }))
  const appel = async (extra = {}) => { const r = await fetch(`${env.REACT_APP_SUPABASE_URL}/functions/v1/sources-externes`, { method: 'POST', headers: H, signal: AbortSignal.timeout(150000), body: JSON.stringify({ mode: 'juger', url: d.url, cible: d.cible, moteur: d.moteur, affirmations: affs, ...extra }) }); const j = await r.json(); if (!r.ok || typeof j?.cout_eur !== 'number') throw new Error(`juge HTTP ${r.status} ${JSON.stringify(j).slice(0, 200)}`); return j }
  const j = await appel(); cout += j.cout_eur
  const adep = Object.entries(j.verdicts ?? {}).filter(([, v]) => v.a_departager)
  if (adep.length) {
    const j2 = await fetch(`${env.REACT_APP_SUPABASE_URL}/functions/v1/sources-externes`, { method: 'POST', headers: H, signal: AbortSignal.timeout(150000), body: JSON.stringify({ mode: 'juger', departager: true, url: d.url, cible: d.cible, moteur: d.moteur, affirmations: affs.filter((a) => adep.some(([id]) => id === a.id)).map((a) => ({ ...a, votes: j.verdicts[a.id].votes_detail ?? [] })) }) }).then((r) => r.json())
    cout += Number(j2.cout_eur ?? 0)
    for (const [id, v] of Object.entries(j2.verdicts ?? {})) j.verdicts[id] = v
  }
  for (const a of d.affs) {
    const v = j.verdicts?.[a[0]] ?? {}
    sortie.push({ programme: d.programme, id: a[0], affirmation: a[1], url: d.url, verdict: v.verdict ?? null, votes: v.votes ?? null, lecture: v.lecture ?? null, justification: v.justification ?? null, le: new Date().toISOString().slice(0, 10) })
    console.log(`${String(v.verdict).padEnd(14)} ${d.programme}/${a[0].padEnd(24)} ${JSON.stringify(v.votes)} ${v.lecture ?? ''}`)
  }
}
writeFileSync('docs/qui-paie-jugement.json', JSON.stringify(sortie, null, 1))
console.log(`— coût ${cout.toFixed(3)} € / mur ${MUR} €`)
