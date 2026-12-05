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

if (ko > 0) { console.log(`\n${ko} échec(s), ${ok_} réussite(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_}).`)
