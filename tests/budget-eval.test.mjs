// Test HORS LIGNE du mur budgétaire. Usage : node tests/budget-eval.test.mjs
//
// La règle : « le compteur s'arrête de lui-même au budget annoncé, et tu me
// demandes avant d'aller au-delà, sans exception » (Utku, 5 nov. 2026).
//
// Ce test existe parce que la PREMIÈRE implémentation de cette règle la
// violait : elle s'arrêtait quand le cumul avait déjà dépassé le budget, donc
// le dernier cas démarrait sous le mur et le franchissait en finissant. Un run
// annoncé à 0,40 € a coûté 0,447 €.
import { readFileSync, readdirSync, writeFileSync, unlinkSync } from 'node:fs'
import { COUT_CAS_ESTIME_EUR, coutProchainCas, estimationCas, murAtteint } from '../scripts/budget.mjs'

let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }
const eq = (a, b, l) => ok(a === b, `${l}${a === b ? '' : ` (obtenu ${JSON.stringify(a)}, attendu ${JSON.stringify(b)})`}`)

// ── Réservation ────────────────────────────────────────────────────────────
eq(coutProchainCas(0, 0), COUT_CAS_ESTIME_EUR, 'avant le premier cas : estimation prudente')
eq(coutProchainCas(0.36, 4), 0.09, 'après 4 cas à 0,09 € : la moyenne observée')

// ── LE CAS RÉEL DU 5 NOVEMBRE ──────────────────────────────────────────────
//
// Cinq cas à ≈ 0,0894 €, budget annoncé 0,40 €. L'ancienne règle laissait
// partir le cinquième (cumul 0,358 € < 0,40 €) et finissait à 0,447 €.
// La nouvelle doit s'arrêter après le quatrième.
{
  const C = 0.0894
  const budgetRun = 0.40, plafondSession = 5, coutSession0 = 2.63
  let coutRun = 0, casJoues = 0, joues = 0
  for (let i = 0; i < 5; i++) {
    const m = murAtteint({ coutRun, casJoues, coutSession: coutSession0 + coutRun, budgetRun, plafondSession })
    if (m) break
    coutRun += C; casJoues += 1; joues += 1
  }
  eq(joues, 4, 'budget 0,40 € et cas à 0,0894 € : quatre cas joués, pas cinq')
  ok(coutRun <= budgetRun, `et le total reste SOUS le mur (${coutRun.toFixed(3)} € ≤ 0,40 €)`)
}

// ── Le mur de session l'emporte quand il est plus proche ────────────────────
eq(murAtteint({ coutRun: 0, casJoues: 0, coutSession: 4.95, budgetRun: 2, plafondSession: 5 }), 'session',
  'plafond de session atteint : motif « session », même si le budget du run est large')
eq(murAtteint({ coutRun: 0.35, casJoues: 4, coutSession: 3, budgetRun: 0.40, plafondSession: 5 }), 'run',
  'budget du run atteint : motif « run »')
eq(murAtteint({ coutRun: 0.1, casJoues: 2, coutSession: 1, budgetRun: 1, plafondSession: 5 }), null,
  'loin des deux murs : on continue')

// ── Sans budget annoncé, seul le plafond de session protège ─────────────────
eq(murAtteint({ coutRun: 9, casJoues: 10, coutSession: 4.2, budgetRun: null, plafondSession: 5 }), 'session',
  'sans --budget, le plafond de session garde la main')
eq(murAtteint({ coutRun: 1, casJoues: 10, coutSession: 1, budgetRun: null, plafondSession: 5 }), null,
  'sans --budget et loin du plafond : on continue')

// ⚠️ Un budget inférieur au coût d'un seul cas doit tout bloquer. Autrement
// « --budget 0.01 » laisserait passer un cas à 0,10 €, ce qui est exactement
// le contraire de ce qu'on demande.
eq(murAtteint({ coutRun: 0, casJoues: 0, coutSession: 0, budgetRun: 0.01, plafondSession: 5 }), 'run',
  'budget plus petit que le coût d’un cas : AUCUN cas joué')

// ---------------------------------------------------------------------------
// ⚠️ L'UNITÉ DU MUR — le défaut du 5 novembre 2026, second tour.
//
// Dans l'éval, une unité est un CAS pendant la première phase, puis un PASSAGE
// pendant la phase de stabilité : trois fois moins cher. Le mur divisait le
// coût TOTAL du run par un nombre de PASSAGES, donc réservait un coût de cas
// avant chaque passage — et s'arrêtait beaucoup trop tôt. Mesuré : un run
// annoncé à 1,20 € arrêté à 1,024 €, un run à 0,30 € arrêté à 0,185 €. Les
// passages non joués étaient rapportés comme « analyses en erreur ».
// ---------------------------------------------------------------------------
{
  // Le cas RÉEL de ce jour-là : 4 cas joués pour 0,94 €, puis la phase de
  // stabilité où un passage coûte 0,08 €. Mur à 1,20 €.
  const coutCas = 0.94
  const parPassage = 0.08

  // AVANT (le défaut) : la réserve valait coutRun / passages, soit presque le
  // coût d'un cas entier. Reproduit en ne passant PAS coutUnites.
  const avant = murAtteint({
    coutRun: coutCas + 2 * parPassage, casJoues: 2, coutSession: coutCas + 2 * parPassage,
    budgetRun: 1.2, plafondSession: 5,
  })
  ok(avant === 'run', 'AVANT : le mur se déclenchait après deux passages seulement')

  // APRÈS : la réserve se calcule sur la dépense de la PHASE.
  const apres = murAtteint({
    coutRun: coutCas + 2 * parPassage, casJoues: 2, coutSession: coutCas + 2 * parPassage,
    budgetRun: 1.2, plafondSession: 5, coutUnites: 2 * parPassage,
  })
  ok(apres === null, 'APRÈS : les trois passages tiennent dans le budget annoncé')

  // ⚠️ Et le mur PROTÈGE TOUJOURS : la comparaison porte sur le coût TOTAL,
  // pas sur celui de la phase. On ne s'autorise pas à dépasser le budget sous
  // prétexte qu'une partie de la dépense n'entre pas dans la moyenne.
  const auBord = murAtteint({
    coutRun: 1.15, casJoues: 2, coutSession: 1.15,
    budgetRun: 1.2, plafondSession: 5, coutUnites: 2 * parPassage,
  })
  ok(auBord === 'run', 'le mur mord encore quand le TOTAL approche le budget')

  // Le plafond de session reste évalué de la même façon.
  const session = murAtteint({
    coutRun: 0.5, casJoues: 2, coutSession: 4.97,
    budgetRun: 10, plafondSession: 5, coutUnites: 2 * parPassage,
  })
  ok(session === 'session', 'le plafond de session mord indépendamment du budget du run')

  // Compatibilité : sans coutUnites, le comportement est EXACTEMENT l'ancien.
  for (const [cr, cj] of [[0.4, 4], [1.0, 3], [0.12, 1], [0, 0]]) {
    ok(coutProchainCas(cr, cj) === coutProchainCas(cr, cj, undefined, null),
      `sans coutUnites, la réserve est inchangée (${cr}/${cj})`)
  }
  ok(Math.abs(coutProchainCas(1.1, 2, undefined, 0.16) - 0.08) < 1e-9,
    'avec coutUnites, la réserve est celle de la phase')
  ok(coutProchainCas(1.1, 0, 0.09, 0.0) === 0.09, 'avant la première unité, l’estimation prudente s’applique quand même')
}


console.log(`\n${ok_} contrôles passés, ${ko} échec(s).`)

// ──────────────────────────────────────────────────────────────────────────
// ⚠️ UN MUR QUI LIT UN CHAMP INEXISTANT N'EST PAS UN MUR (6 nov. 2026)
//
// `scripts/resourcer-fiches.mjs` lisait `cout_usd` ; `atlas-builder` rend
// `cout_eur`. Le coût relevé valait donc 0 € à chaque panne, la réserve du mur
// était nulle, et la campagne annoncée à 9 € aurait joué ses 105 unités à
// ≈ 21 €. Le mur existait, son entrée était muette.
//
// Ce contrôle exige que le script S'ARRÊTE quand le coût n'est pas chiffrable,
// au lieu de le lire comme un zéro.
{
  const src = readFileSync('scripts/resourcer-fiches.mjs', 'utf8')
  ok(/typeof r\.cout_eur !== 'number'/.test(src),
    'resourcer-fiches vérifie que le coût est un nombre')
  ok(/process\.exit\(1\)/.test(src.slice(src.indexOf("typeof r.cout_eur !== 'number'"),
    src.indexOf("typeof r.cout_eur !== 'number'") + 700)),
    'et il s’ARRÊTE au lieu de continuer à l’aveugle')
  // ⚠️ Le champ fautif est NOMMÉ dans le commentaire qui explique le défaut,
  // et c'est très bien ainsi : ce qui est interdit, c'est de le LIRE.
  ok(!/r\??[.[]\s*['"]?cout_usd/.test(src), 'et il ne LIT plus le champ fautif')
  const fn = readFileSync('supabase/functions/atlas-builder/index.ts', 'utf8')
  ok(/cout_eur: Math\.round\(usd/.test(fn),
    'et atlas-builder rend bien `cout_eur` — le nom que le script lit')
}


// ──────────────────────────────────────────────────────────────────────────
// ⚠️ « | tail » NE DOIT PLUS JAMAIS MASQUER UN CODE DE SORTIE (8 nov. 2026)
//
// Dans un pipeline shell, le code de sortie est celui du DERNIER maillon. Donc
// `node tests/x.mjs | tail -3` rend le code de `tail`, c'est-à-dire 0, même
// quand le test a échoué. Le 8 nov. 2026, un `node tests/portee-fonctions.
// test.mjs | tail -3 && npx supabase functions deploy …` a ainsi DÉPLOYÉ EN
// PRODUCTION derrière un test en échec — la fonction `alertes` est partie avec
// un identifiant inexistant.
//
// `set -o pipefail` fait rendre au pipeline le code du premier maillon en
// échec. Tout script shell du dépôt doit le porter, et c'est ce que ce
// contrôle exige — y compris des scripts qui n'existent pas encore.
{
  const shells = readdirSync('scripts')
    .filter((f) => f.endsWith('.sh'))
    .map((f) => `scripts/${f}`)
  ok(shells.length > 0, 'au moins un script shell est surveillé (sinon ce test serait vide)')
  for (const f of shells) {
    const tete = readFileSync(f, 'utf8').split('\n').slice(0, 20).join('\n')
    ok(/set -[a-z]*o?\s*pipefail|set -o pipefail/.test(tete),
      `${f} porte « set -o pipefail » dans ses 20 premières lignes`)
  }

  // Contre-épreuve : un script sans la ligne doit faire échouer le contrôle.
  const temoin = 'scripts/__temoin_pipefail.sh'
  writeFileSync(temoin, '#!/usr/bin/env bash\nset -eu\necho bonjour\n')
  let vu
  try {
    const tete = readFileSync(temoin, 'utf8').split('\n').slice(0, 20).join('\n')
    vu = /set -[a-z]*o?\s*pipefail|set -o pipefail/.test(tete)
  } finally { unlinkSync(temoin) }
  ok(vu === false, 'le test MORD : un script shell sans pipefail est détecté')
}

// ⚠️ LA PORTE DE SORTIE EST LA DERNIÈRE INSTRUCTION DU FICHIER, ET ELLE EST
// FUSIONNÉE AVEC LE MESSAGE DE SUCCÈS. Elle se trouvait ligne 118, donc AVANT
// le bloc ajouté le 6 nov. 2026 : la suite affichait « Mur budgétaire :
// conforme » avec un FAIL à l'écran et sortait en 0. CINQUIÈME occurrence de
// ce motif dans le projet (inspection ×2, atlas-source, visio, ici). On ne
// peut plus annoncer la conformité sans avoir franchi le contrôle.
// ── 3 déc. 2026 : estimation d'un cas à 0,15 €, et elle monte au plus haut observé ──
eq(COUT_CAS_ESTIME_EUR, 0.15, 'estimation d’un cas FIGÉE à 0,15 € (décision d’Utku)')
eq(estimationCas(0.138), 0.15, 'un cas sous 0,15 € ne fait pas baisser l’estimation')
eq(estimationCas(0.21), 0.21, 'un cas au-dessus : l’estimation monte au plus haut coût observé')
eq(estimationCas(null), 0.15, 'sans historique : 0,15 €')
// Le cas réel du jour : S7 seule, mur 0,12 €. Avec l'estimation à 0,15 €, le run ne démarre pas.
eq(murAtteint({ coutRun: 0, casJoues: 0, coutSession: 1.16, budgetRun: 0.12, plafondSession: 85, estime: 0.15, plancher: 0.15 }), 'run',
  'S7 seule sous un mur de 0,12 € : refusée AVANT de dépenser (elle a coûté 0,138 €)')
// Une moyenne basse ne fait plus passer un cas cher : la réserve ne descend pas sous l'estimation.
eq(coutProchainCas(0.14, 2, 0.15, null, 0.15), 0.15, 'moyenne observée 0,07 € : la réserve reste à 0,15 € (plancher)')
eq(coutProchainCas(0.14, 2), 0.07, 'sans plancher (autres scripts) : comportement inchangé')
{
  const e = readFileSync('scripts/eval.mjs', 'utf8')
  ok(/plancher: plancher\(\)/.test(e) && /enStabilite \? null : estimationCasEur/.test(e), 'éval : plancher appliqué pendant les cas')
  ok(/noterCoutCas\(name, coutRun - coutAvantCas\)/.test(e) && /plus_haut_cout_cas_eur/.test(e), 'éval : un cas plus cher fait monter l’estimation, écrite dans scripts/estimation-cas.json')
  const j = JSON.parse(readFileSync('scripts/estimation-cas.json', 'utf8'))
  ok(j.plus_haut_cout_cas_eur >= COUT_CAS_ESTIME_EUR, 'le fichier d’estimation n’est jamais sous 0,15 €')
  ok(!/estimation-cas/.test(readFileSync('.gitignore', 'utf8')), 'le fichier d’estimation est suivi par git (survit à --reset-cout)')
}

if (ko > 0) {
  console.error(`\n${ko} échec(s) dans tests/budget-eval.test.mjs`)
  process.exit(1)
}
console.log('Mur budgétaire : conforme.')
