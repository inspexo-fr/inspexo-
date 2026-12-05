#!/usr/bin/env node
// « stats » — chiffres du test, LECTURE SEULE sur la production (5 déc. 2026).
// Usage : node scripts/stats.mjs [--depuis AAAA-MM-JJ] [--jusqu AAAA-MM-JJ]
//         (par défaut : du 03/12/2026 à aujourd'hui ; bornes incluses)
//
// - Aucun jeton admin : le jeton de l'API de gestion Supabase déjà présent dans
//   le trousseau (« Supabase CLI »), celui du CLI.
// - Aucune écriture : chaque requête passe par `assertLectureSeule` (un seul
//   SELECT / WITH, aucun mot d'écriture), puis part dans une transaction
//   `begin transaction read only … rollback` : la base refuserait toute
//   écriture même si le garde-fou laissait passer quelque chose.
// - Aucune IA, aucune fonction edge appelée : coût 0 €.
// - Les comptes /qui-paie et /pro viennent de `_shared/mesureTest.ts`, le
//   module du bilan quotidien : une seule définition des chiffres. Ils ne
//   s'affichent que si la période touche le lancement du test (03/12/2026).
// - Jour = minuit à minuit UTC, comme le bilan quotidien (les chiffres se
//   recoupent avec l'e-mail). Essais « test-interne » exclus partout.
import { execSync } from 'node:child_process'
import { mesureTest, SRC_EXCLUE } from '../supabase/functions/_shared/mesureTest.ts'

const PROJECT_REF = 'pspsqtokhqmotzkyqnkj'
// /qui-paie et /pro mis en ligne le 3 déc. 2026 : avant, ils n'existaient pas.
export const LANCEMENT_TEST = '2026-12-03'
// `pass_clicked` et `inspection_clicked` ajoutés à la mesure le 3 nov. 2026
// (sprint 11) : avant, un 0 serait faux — « non mesuré ».
export const CLICS_PASS_INSPECTION_DEPUIS = '2026-11-03'

const RE_DATE = /^\d{4}-\d{2}-\d{2}$/
const arg = (nom, defaut) => { const k = process.argv.indexOf(nom); return k > 0 ? process.argv[k + 1] : defaut }
const aujourdhui = new Date().toISOString().slice(0, 10)
const DEPUIS = arg('--depuis', LANCEMENT_TEST)
let JUSQU = arg('--jusqu', aujourdhui)
if (!RE_DATE.test(DEPUIS) || !RE_DATE.test(JUSQU) || Number.isNaN(Date.parse(DEPUIS)) || Number.isNaN(Date.parse(JUSQU))) {
  console.error('--depuis et --jusqu : AAAA-MM-JJ'); process.exit(1)
}
if (JUSQU > aujourdhui) JUSQU = aujourdhui
if (DEPUIS > JUSQU) { console.error('--depuis doit précéder --jusqu'); process.exit(1) }
const lendemain = (j) => new Date(Date.parse(`${j}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
const joursDe = (a, b) => { const r = []; for (let j = a; j <= b; j = lendemain(j)) r.push(j); return r }
const fr = (j) => j.split('-').reverse().join('/')
const FIN_EXCLUE = `${lendemain(JUSQU)}T00:00:00Z`

const MOTS_ECRITURE = /\b(insert|update|delete|merge|upsert|truncate|drop|alter|create|grant|revoke|copy|call|do|vacuum|refresh|comment|lock|set|reset|begin|commit|rollback|security|nextval|setval)\b/i
export function assertLectureSeule(q) {
  const t = q.trim().replace(/;\s*$/, '')
  if (!/^(select|with)\b/i.test(t)) throw new Error('requête refusée : ni SELECT ni WITH')
  if (t.includes(';')) throw new Error('requête refusée : une seule instruction')
  if (MOTS_ECRITURE.test(t)) throw new Error('requête refusée : mot d’écriture')
  return t
}

let jeton
try { jeton = execSync('security find-generic-password -s "Supabase CLI" -w', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { jeton = '' }
if (!jeton) { console.error('Jeton de l’API de gestion absent du trousseau (« Supabase CLI »).'); process.exit(1) }

// Transaction VERROUILLÉE en lecture seule, annulée à la fin : même une
// écriture qui passerait le filtre de mots serait refusée par la base
// (« cannot execute … in a read-only transaction »). Prouvé le 5 déc. 2026.
export const enveloppeLectureSeule = (requete) =>
  `begin transaction read only;\nset local statement_timeout = '15s';\n${requete};\nrollback;`

async function lire(q) {
  const requete = assertLectureSeule(q)
  const r = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: enveloppeLectureSeule(requete) }),
  })
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new Error(`lecture ${r.status} : ${JSON.stringify(j).slice(0, 200)}`)
  return j
}

const pad = (s, n) => String(s).padEnd(n)
const padn = (s, n) => String(s).padStart(n)

console.log(`\nSTATS — lecture seule, production, du ${fr(DEPUIS)} au ${fr(JUSQU)} (jours UTC, comme le bilan)`)

// ── 1. Score, par jour : analyses, sources, verdicts, coût IA, clics ────────
const analyses = await lire(`
  select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as jour,
         coalesce(nullif(btrim(src), ''), 'direct') as src,
         case when result_json->>'statut_analyse' = 'en_cours' then 'non_terminee'
              else coalesce(verdict, 'inconnu') end as verdict,
         count(*)::int as n
  from analyses
  where is_eval = false and coalesce(src, '') <> '${SRC_EXCLUE}'
    and created_at >= '${DEPUIS}T00:00:00Z' and created_at < '${FIN_EXCLUE}'
  group by 1, 2, 3`)
const [{ n: analysesExclues }] = await lire(`
  select count(*)::int as n from analyses
  where is_eval = false and src = '${SRC_EXCLUE}'
    and created_at >= '${DEPUIS}T00:00:00Z' and created_at < '${FIN_EXCLUE}'`)

// Même tarif que `cout_ia_jour` (migration 20261117120000) — figé par
// tests/stats.test.mjs. Ventilé par nature de l'analyse : réelle, éval,
// test-interne, ou événement non rattaché à une analyse.
const couts = await lire(`
  select to_char(e.created_at at time zone 'UTC', 'YYYY-MM-DD') as jour,
         case when a.id is null then 'non_rattache' when a.is_eval then 'eval'
              when a.src = '${SRC_EXCLUE}' then 'test_interne' else 'reel' end as cat,
         count(distinct e.id)::int as n,
         count(distinct e.id) filter (where jsonb_typeof(e.props_json->'calls') is distinct from 'object')::int as sans_detail,
         round(coalesce(sum(case when jsonb_typeof(c.valeur) = 'object' then
             (coalesce((c.valeur->>'input_tokens')::numeric, 0) * 0.000003)
           + (coalesce((c.valeur->>'output_tokens')::numeric, 0) * 0.000015)
           + (coalesce((c.valeur->>'cache_read_input_tokens')::numeric, 0) * 0.0000003)
           + (coalesce((c.valeur->>'cache_creation_input_tokens')::numeric, 0) * 0.00000375)
           else 0 end), 0) * 0.92, 4) as cout
  from events e
  left join analyses a on a.id = e.analysis_id
  left join lateral jsonb_each(case when jsonb_typeof(e.props_json->'calls') = 'object'
                                    then e.props_json->'calls' else '{}'::jsonb end) as c(cle, valeur) on true
  where e.name = 'score_done'
    and e.created_at >= '${DEPUIS}T00:00:00Z' and e.created_at < '${FIN_EXCLUE}'
  group by 1, 2`)

const clics = await lire(`
  select to_char(e.created_at at time zone 'UTC', 'YYYY-MM-DD') as jour, e.name, count(*)::int as n
  from events e left join analyses a on a.id = e.analysis_id
  where e.name in ('share_clicked', 'pass_clicked', 'inspection_clicked')
    and coalesce(a.src, '') <> '${SRC_EXCLUE}'
    and e.created_at >= '${DEPUIS}T00:00:00Z' and e.created_at < '${FIN_EXCLUE}'
  group by 1, 2`)

const jours = joursDe(DEPUIS, JUSQU)
const parJ = Object.fromEntries(jours.map((j) => [j, { n: 0, src: {}, v: {}, reel: 0, eval: 0, nEval: 0, autre: 0, sansDetail: 0, partage: 0, pass: 0, inspection: 0 }]))
for (const l of analyses) { const d = parJ[l.jour]; if (!d) continue; d.n += l.n; d.src[l.src] = (d.src[l.src] ?? 0) + l.n; d.v[l.verdict] = (d.v[l.verdict] ?? 0) + l.n }
for (const l of couts) {
  const d = parJ[l.jour]; if (!d) continue
  const c = Number(l.cout); d.sansDetail += l.sans_detail
  if (l.cat === 'reel') d.reel += c
  else if (l.cat === 'eval') { d.eval += c; d.nEval += l.n }
  else d.autre += c
}
for (const l of clics) { const d = parJ[l.jour]; if (!d) continue; d[{ share_clicked: 'partage', pass_clicked: 'pass', inspection_clicked: 'inspection' }[l.name]] += l.n }

const mesure = (j) => j >= CLICS_PASS_INSPECTION_DEPUIS
const verdicts = (v) => ['vert', 'orange', 'rouge'].map((k) => v[k] ?? 0).join('/') +
  Object.entries(v).filter(([k]) => !['vert', 'orange', 'rouge'].includes(k)).map(([k, n]) => ` +${n} ${k.replace('_', ' ')}`).join('')
const sources = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, n]) => `${k} ${n}`).join(', ')
const eur = (x) => x.toFixed(2)

console.log(`\nSCORE, par jour`)
console.log(`  ${pad('jour', 12)}${padn('analyses', 9)}  ${pad('V/O/R', 12)}${padn('IA réel €', 10)}${padn('IA éval €', 10)}${padn('partage', 9)}${padn('pass', 6)}${padn('inspect.', 9)}  sources`)
const T = { n: 0, v: {}, src: {}, reel: 0, eval: 0, nEval: 0, autre: 0, sansDetail: 0, partage: 0, pass: 0, inspection: 0 }
for (const j of jours) {
  const d = parJ[j]
  for (const k of ['n', 'reel', 'eval', 'nEval', 'autre', 'sansDetail', 'partage', 'pass', 'inspection']) T[k] += d[k]
  for (const [k, n] of Object.entries(d.v)) T.v[k] = (T.v[k] ?? 0) + n
  for (const [k, n] of Object.entries(d.src)) T.src[k] = (T.src[k] ?? 0) + n
  const pi = (x) => (mesure(j) ? x : 'n.m.')
  console.log(`  ${pad(fr(j) + (j === aujourdhui ? '*' : ''), 12)}${padn(d.n, 9)}  ${pad(d.n ? verdicts(d.v) : '—', 12)}${padn(eur(d.reel), 10)}${padn(eur(d.eval), 10)}${padn(d.partage, 9)}${padn(pi(d.pass), 6)}${padn(pi(d.inspection), 9)}  ${sources(d.src) || '—'}`)
}
const toutMesure = mesure(DEPUIS), rienMesure = !mesure(JUSQU)
const piT = (x) => (rienMesure ? 'n.m.' : toutMesure ? x : `${x}*`)
console.log(`  ${pad('TOTAL', 12)}${padn(T.n, 9)}  ${pad(verdicts(T.v), 12)}${padn(eur(T.reel), 10)}${padn(eur(T.eval), 10)}${padn(T.partage, 9)}${padn(piT(T.pass), 6)}${padn(piT(T.inspection), 9)}  ${sources(T.src) || '—'}`)
console.log(`\n  Analyses réelles : hors éval, hors « ${SRC_EXCLUE} »${analysesExclues ? ` (${analysesExclues} écartée(s))` : ''}. V/O/R = vert/orange/rouge.`)
console.log(`  Coût IA total de la période : ${eur(T.reel + T.eval + T.autre)} € — analyses réelles ${eur(T.reel)} €, éval ${eur(T.eval)} € (${T.nEval} analyses)${T.autre ? `, autres ${eur(T.autre)} € (non rattachées ou « ${SRC_EXCLUE} »)` : ''}.`)
if (T.sansDetail) console.log(`  ⚠ ${T.sansDetail} analyse(s) sans détail de jetons : non chiffrées, le coût est donc légèrement sous-estimé.`)
if (!toutMesure) console.log(`  n.m. = non mesuré : les clics « pass » et « inspection » ne sont enregistrés que depuis le ${fr(CLICS_PASS_INSPECTION_DEPUIS)}${rienMesure ? '' : ' (* total partiel)'}.`)
if (jours.includes(aujourdhui)) console.log(`  * journée en cours.`)

// ── 2. /qui-paie et /pro, par jour et par source (à partir du lancement) ────
if (JUSQU >= LANCEMENT_TEST) {
  const debutTest = DEPUIS > LANCEMENT_TEST ? DEPUIS : LANCEMENT_TEST
  const lignes = await lire(`
    select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as jour, name,
           props_json->>'src' as src, props_json->>'quoi' as quoi, count(*)::int as n
    from events
    where name in ('qui_paie_vue','qui_paie_verifie','qui_paie_email_confirme','qui_paie_clic',
                   'pro_couvert_vue','pro_couvert_lien_demande','pro_couvert_verifie','pro_couvert_clic')
      and created_at >= '${debutTest}T00:00:00Z' and created_at < '${FIN_EXCLUE}'
    group by 1, 2, 3, 4`)
  const parJour = new Map()
  for (const l of lignes) {
    const evs = parJour.get(l.jour) ?? []
    for (let k = 0; k < l.n; k++) evs.push({ name: l.name, props_json: { src: l.src, quoi: l.quoi } })
    parJour.set(l.jour, evs)
  }
  function tableau(titre, cols, cles, lignesSrc) {
    const srcs = Object.keys(lignesSrc).sort((a, b) => cles.reduce((s, k) => s + lignesSrc[b][k] - lignesSrc[a][k], 0) || a.localeCompare(b))
    if (srcs.length === 0) { console.log(`  ${titre} : aucune activité`); return }
    const w = Math.max(8, ...srcs.map((s) => s.length)) + 2
    console.log(`  ${titre}`)
    console.log(`    ${pad('source', w)}${cols.map((c) => padn(c, c.length + 3)).join('')}`)
    for (const s of srcs) console.log(`    ${pad(s, w)}${cles.map((k, j) => padn(lignesSrc[s][k], cols[j].length + 3)).join('')}`)
    if (srcs.length > 1) console.log(`    ${pad('TOTAL', w)}${cles.map((k, j) => padn(srcs.reduce((t, s) => t + lignesSrc[s][k], 0), cols[j].length + 3)).join('')}`)
  }
  console.log(`\nTEST /qui-paie et /pro, par jour et par source`)
  let exclus = 0
  for (const jour of joursDe(debutTest, JUSQU)) {
    const m = mesureTest(parJour.get(jour) ?? [])
    exclus += m.exclus_test_interne
    console.log(`\n${fr(jour)}${jour === aujourdhui ? ' (en cours)' : ''}`)
    tableau('/qui-paie', ['visites', 'vérif.', 'e-mails conf.', 'dossier complet'], ['visites', 'verifications', 'emails_confirmes', 'dossier_complet'], m.qui_paie)
    tableau('/pro', ['visites', 'inscriptions', 'contrôles', 'illimité'], ['visites', 'inscriptions', 'controles', 'illimite'], m.pro)
  }
  console.log(`\n  Essais « ${SRC_EXCLUE} » exclus : ${exclus} événement(s). Inscriptions /pro = lien de connexion demandé.`)
}

// ── 3. Plafond du mois en cours (seulement si la période le touche) ─────────
const mois = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7)
if (JUSQU >= `${mois}-01`) {
  const [s] = await lire(`
    select
      (select count(*)::int from analyses
        where is_eval = false and coalesce(src, '') <> '${SRC_EXCLUE}'
          and to_char(created_at at time zone 'Europe/Paris', 'YYYY-MM') = '${mois}') as analyses,
      public.cout_ia_mois_gratuit('${mois}') as cout_gratuit_eur,
      (select valeur::text from config where cle = 'plafond_mensuel_gratuit_eur') as plafond`)
  const plafond = Number(JSON.parse(s.plafond ?? '10')) || 10
  const cout = Number(s.cout_gratuit_eur ?? 0)
  console.log(`\nPLAFOND — mois ${mois} (Paris)`)
  console.log(`  Analyses réelles du mois : ${s.analyses}`)
  console.log(`  Coût IA des analyses gratuites : ${cout.toFixed(2)} € sur ${plafond.toFixed(2)} € (${Math.round((cout / plafond) * 100)} %)`)
  console.log(`  (assiette du plafond : public gratuit ; éval, Pass, admin et API exclus — c'est ce qui est réellement imputé au plafond)`)
}

// ── 4. Google : pas de branchement Search Console, Utku la consulte lui-même ──
console.log(`\nGOOGLE — non branché (décision d'Utku du 5 déc. 2026) : clics à lire directement dans la Search Console.\n`)
