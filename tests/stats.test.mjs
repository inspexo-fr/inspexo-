// « stats » : lecture seule garantie (5 déc. 2026). Le script n'est pas importé
// (il interroge la production dès son chargement) : on lit son source et on
// reconstruit ses deux garde-fous.
// Usage : node tests/stats.test.mjs
import { readFileSync } from 'node:fs'
let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }
const s = readFileSync('scripts/stats.mjs', 'utf8')

const m = s.match(/export const enveloppeLectureSeule = \(requete\) =>\n\s*(`[^`]*`)/)
ok(!!m, 'enveloppe trouvée')
const env = new Function('requete', `return ${m[1]}`)('select 1')
ok(env.startsWith('begin transaction read only;'), 'transaction verrouillée en lecture seule')
ok(/\nrollback;$/.test(env), 'et annulée à la fin')
ok(!/default_transaction_read_only/.test(s.replace(/^\s*\/\/.*$/gm, '')), 'plus de « set default_transaction_read_only »')
ok(/body: JSON\.stringify\(\{ query: enveloppeLectureSeule\(requete\) \}\)/.test(s), 'chaque requête passe par l’enveloppe')
ok((s.match(/database\/query/g) ?? []).length === 1, 'un seul point d’envoi vers la base')
ok(!/functions\/v1|anthropic/i.test(s.replace(/^\s*\/\/.*$/gm, '')), 'aucune fonction edge ni IA appelée : coût 0 €')

const g = s.match(/const MOTS_ECRITURE = (\/.*\/i)\n/)
const assertLectureSeule = new Function('q', `const MOTS_ECRITURE = ${g[1]};` +
  s.slice(s.indexOf('const t = q.trim()'), s.indexOf('return t\n}') + 9))
const refuse = (q) => { try { assertLectureSeule(q); return false } catch { return true } }
ok(!refuse('select 1') && !refuse('with a as (select 1) select * from a'), 'filtre : SELECT et WITH passent')
for (const q of ['update config set valeur = valeur', 'delete from events', 'select 1; drop table x', 'with a as (delete from events returning 1) select * from a', 'insert into events default values'])
  ok(refuse(q), `filtre : refusé — ${q}`)
ok(/test-interne|SRC_EXCLUE/.test(s) && /mesureTest/.test(s), 'mêmes comptes que le bilan, « test-interne » exclu')


// Tarif recopié de cout_ia_jour : il ne doit pas diverger de la base.
const mig = readFileSync('supabase/migrations/20261117120000_sprint17_surveillance.sql', 'utf8')
const coefs = (t) => [...t.matchAll(/'(input_tokens|output_tokens|cache_read_input_tokens|cache_creation_input_tokens)'\)::numeric, 0\) \* ([0-9.]+)/g)].map((x) => `${x[1]}=${x[2]}`).sort().join(',')
const fnJour = mig.slice(mig.indexOf('function public.cout_ia_jour'), mig.indexOf('revoke all on function public.cout_ia_jour'))
ok(coefs(fnJour).split(',').length === 4 && coefs(s) === coefs(fnJour), 'tarif IA identique à cout_ia_jour')
ok(/\* 0\.92, 4\)/.test(fnJour) && /\* 0\.92, 4\)/.test(s), 'même conversion en euros (0,92)')
ok(/LANCEMENT_TEST = '2026-12-03'/.test(s) && /if \(JUSQU >= LANCEMENT_TEST\)/.test(s), '/qui-paie et /pro seulement à partir du 03/12/2026')
ok(/CLICS_PASS_INSPECTION_DEPUIS = '2026-11-03'/.test(s) && /n\.m\./.test(s), 'clics pass/inspection : « non mesuré » avant le 03/11/2026')
ok(/--jusqu/.test(s) && /if \(JUSQU > aujourdhui\) JUSQU = aujourdhui/.test(s), 'option --jusqu, bornée à aujourd’hui')

if (ko > 0) { console.log(`\n${ko} échec(s), ${ok_} réussite(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_}).`)
