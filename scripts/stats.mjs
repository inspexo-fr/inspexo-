#!/usr/bin/env node
// « stats » — chiffres du test, LECTURE SEULE sur la production (5 déc. 2026).
// Usage : node scripts/stats.mjs [--depuis 2026-12-03]
//
// - Aucun jeton admin : le jeton de l'API de gestion Supabase déjà présent dans
//   le trousseau (« Supabase CLI »), celui du CLI.
// - Aucune écriture : chaque requête passe par `assertLectureSeule` (un seul
//   SELECT / WITH, aucun mot d'écriture), et part précédée de
//   une transaction `begin transaction read only … rollback` : la base
//   refuserait toute écriture même si le garde-fou laissait passer quelque chose.
// - Aucune IA, aucune fonction edge appelée : coût 0 €.
// - Les comptes /qui-paie et /pro viennent de `_shared/mesureTest.ts`, le
//   module du bilan quotidien : une seule définition des chiffres.
// - Jour = minuit à minuit UTC, comme le bilan quotidien (les chiffres se
//   recoupent avec l'e-mail).
import { execSync } from 'node:child_process'
import { mesureTest, SRC_EXCLUE } from '../supabase/functions/_shared/mesureTest.ts'

const PROJECT_REF = 'pspsqtokhqmotzkyqnkj'
const i = process.argv.indexOf('--depuis')
const DEPUIS = i > 0 ? process.argv[i + 1] : '2026-12-03'
if (!/^\d{4}-\d{2}-\d{2}$/.test(DEPUIS)) { console.error('--depuis AAAA-MM-JJ'); process.exit(1) }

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

// ── 1. /qui-paie et /pro, par jour et par source ─────────────────────────────
const lignes = await lire(`
  select to_char(created_at at time zone 'UTC', 'YYYY-MM-DD') as jour, name,
         props_json->>'src' as src, props_json->>'quoi' as quoi, count(*)::int as n
  from events
  where name in ('qui_paie_vue','qui_paie_verifie','qui_paie_email_confirme','qui_paie_clic',
                 'pro_couvert_vue','pro_couvert_lien_demande','pro_couvert_verifie','pro_couvert_clic')
    and created_at >= '${DEPUIS}T00:00:00Z'
  group by 1, 2, 3, 4`)

const parJour = new Map()
for (const l of lignes) {
  const evs = parJour.get(l.jour) ?? []
  for (let k = 0; k < l.n; k++) evs.push({ name: l.name, props_json: { src: l.src, quoi: l.quoi } })
  parJour.set(l.jour, evs)
}

const pad = (s, n) => String(s).padEnd(n)
const padn = (s, n) => String(s).padStart(n)
function tableau(titre, cols, cles, lignesSrc) {
  const srcs = Object.keys(lignesSrc).sort((a, b) => cles.reduce((s, k) => s + lignesSrc[b][k] - lignesSrc[a][k], 0) || a.localeCompare(b))
  if (srcs.length === 0) { console.log(`  ${titre} : aucune activité`); return }
  const w = Math.max(8, ...srcs.map((s) => s.length)) + 2
  console.log(`  ${titre}`)
  console.log(`    ${pad('source', w)}${cols.map((c) => padn(c, c.length + 3)).join('')}`)
  for (const s of srcs) console.log(`    ${pad(s, w)}${cles.map((k, j) => padn(lignesSrc[s][k], cols[j].length + 3)).join('')}`)
  if (srcs.length > 1) console.log(`    ${pad('TOTAL', w)}${cles.map((k, j) => padn(srcs.reduce((t, s) => t + lignesSrc[s][k], 0), cols[j].length + 3)).join('')}`)
}

const aujourdhui = new Date().toISOString().slice(0, 10)
console.log(`\nCHIFFRES DU TEST — lecture seule, production, depuis le ${DEPUIS.split('-').reverse().join('/')} (jours UTC, comme le bilan)`)
let exclus = 0
for (let d = new Date(`${DEPUIS}T00:00:00Z`); d.toISOString().slice(0, 10) <= aujourdhui; d = new Date(d.getTime() + 86_400_000)) {
  const jour = d.toISOString().slice(0, 10)
  const m = mesureTest(parJour.get(jour) ?? [])
  exclus += m.exclus_test_interne
  console.log(`\n${jour.split('-').reverse().join('/')}${jour === aujourdhui ? ' (en cours)' : ''}`)
  tableau('/qui-paie', ['visites', 'vérif.', 'e-mails conf.', 'dossier complet'], ['visites', 'verifications', 'emails_confirmes', 'dossier_complet'], m.qui_paie)
  tableau('/pro', ['visites', 'inscriptions', 'contrôles', 'illimité'], ['visites', 'inscriptions', 'controles', 'illimite'], m.pro)
}
console.log(`\n  Essais « ${SRC_EXCLUE} » exclus : ${exclus} événement(s). Inscriptions /pro = lien de connexion demandé.`)

// ── 2. Score : analyses et coût IA du mois face au plafond ───────────────────
const mois = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7)
const [s] = await lire(`
  select
    (select count(*)::int from analyses
      where is_eval = false and coalesce(src, '') <> '${SRC_EXCLUE}'
        and to_char(created_at at time zone 'Europe/Paris', 'YYYY-MM') = '${mois}') as analyses,
    (select count(*)::int from analyses
      where is_eval = false and src = '${SRC_EXCLUE}'
        and to_char(created_at at time zone 'Europe/Paris', 'YYYY-MM') = '${mois}') as analyses_test_interne,
    public.cout_ia_mois_gratuit('${mois}') as cout_gratuit_eur,
    (select valeur::text from config where cle = 'plafond_mensuel_gratuit_eur') as plafond`)
const plafond = Number(JSON.parse(s.plafond ?? '10')) || 10
const cout = Number(s.cout_gratuit_eur ?? 0)
console.log(`\nSCORE — mois ${mois} (Paris)`)
console.log(`  Analyses réelles (hors éval, hors « ${SRC_EXCLUE} ») : ${s.analyses}${s.analyses_test_interne ? `  [${s.analyses_test_interne} « ${SRC_EXCLUE} » écartée(s)]` : ''}`)
console.log(`  Coût IA des analyses gratuites : ${cout.toFixed(2)} € sur ${plafond.toFixed(2)} € (${Math.round((cout / plafond) * 100)} %)`)
console.log(`  (assiette du plafond : public gratuit ; éval, Pass, admin et API exclus — c'est ce qui est réellement imputé au plafond)`)

// ── 3. Google : pas de branchement Search Console, Utku la consulte lui-même ──
console.log(`\nGOOGLE — non branché (décision d'Utku du 5 déc. 2026) : clics à lire directement dans la Search Console.\n`)
