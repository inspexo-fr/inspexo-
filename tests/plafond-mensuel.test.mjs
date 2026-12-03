// Plafond mensuel des analyses gratuites (décision d'Utku, 3 déc. 2026).
// Usage : node tests/plafond-mensuel.test.mjs
import { readFileSync } from 'node:fs'
import { decisionPlafond, moisParis, MESSAGE_PLAFOND, PLAFOND_MENSUEL_DEFAUT_EUR } from '../supabase/functions/_shared/plafondMensuel.ts'
let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }

ok(PLAFOND_MENSUEL_DEFAUT_EUR === 10, 'plafond par défaut : 10 €')
ok(MESSAGE_PLAFOND === 'Analyses gratuites épuisées pour ce mois, revenez le 1er.', 'message exact')
ok(!decisionPlafond(7.99, 10).bloque && decisionPlafond(7.99, 10).palier === 0, '7,99 € : rien')
ok(decisionPlafond(8, 10).palier === 80 && !decisionPlafond(8, 10).bloque, '8 € (80 %) : alerte, pas de blocage')
ok(decisionPlafond(10, 10).bloque && decisionPlafond(10, 10).palier === 100, '10 € : bloqué, palier 100')
ok(decisionPlafond(3, '5').palier === 0 && decisionPlafond(4, '5').palier === 80, 'plafond lu en base sous forme de texte')
ok(decisionPlafond(9, 0).plafond === 10 && decisionPlafond(9, null).plafond === 10 && decisionPlafond(9, 'abc').plafond === 10, 'plafond nul ou invalide : défaut, jamais illimité')
ok(!decisionPlafond(null, 10).bloque && !decisionPlafond(-3, 10).bloque, 'dépense illisible : comptée 0')
ok(moisParis(new Date('2026-11-30T23:30:00Z')) === '2026-12', 'mois à Paris (23 h 30 UTC le 30/11 = 1er décembre à Paris)')

const s = readFileSync('supabase/functions/score/index.ts', 'utf8')
const iCache = s.indexOf('cache: true,'), iPlafond = s.indexOf('decisionPlafond(depenseMois, plafondCfg).bloque')
const iModele = s.indexOf('const annonceBlock')
ok(iCache > 0 && iPlafond > iCache, 'le plafond est vérifié APRÈS le cache (une analyse resservie passe toujours)')
ok(iPlafond > 0 && iModele > iPlafond, 'et AVANT le premier appel au modèle')
const bloc = s.slice(Math.max(0, iPlafond - 900), iPlafond)
ok(/!isEval && !passActif && !isApi && !adminIllimite/.test(bloc), 'éval, Pass, API et admin ne sont ni comptés ni bloqués')
ok(/error: "plafond_mensuel", message: MESSAGE_PLAFOND \}, 429/.test(s), 'réponse 429 « plafond_mensuel » avec le message')
ok(/surveillerPlafondMensuel/.test(s) && /palier === 100/.test(s), 'alerte exploitant à 80 % puis à 100 %, une fois par mois')
const m = readFileSync('supabase/migrations/20261206120000_plafond_mensuel.sql', 'utf8')
for (const x of ["'eval'", "'pass'", "'admin'", "<> 'api'"]) ok(m.includes(x), `assiette : ${x} exclu`)
ok(/grant execute on function public\.cout_ia_mois_gratuit\(text\) to service_role;/.test(m) && !/cout_ia_mois_gratuit[^;]*to (anon|authenticated)/.test(m), 'coût du mois : service role seul')

if (ko) { console.log(`\n${ko} échec(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_})`)
