// Décision d'Utku (3 déc. 2026) : aucune date de lancement nulle part sur le site.
// Balaye les pages et composants (hors commentaires) à la recherche d'une
// échéance de sortie annoncée. Usage : node tests/sans-date-lancement.test.mjs
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }
const MOIS = '(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|20\\d\\d|\\d{1,2}(er)? )'
const MOTIF = new RegExp('sortie prévue|prévue? (en|pour|le) ' + MOIS + '|' + /lancement (le|en|prévu)|ouverture (le|en|prévue)|disponible (en|à partir d[eu']|dès) (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|20\d\d)|arrive (en|le) (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)/.source, 'i')
const fichiers = []
const parcourir = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) parcourir(p); else if (/\.jsx?$/.test(e.name) && !/\.gen\.js$/.test(e.name)) fichiers.push(p) } }
parcourir('src/pages'); parcourir('src/components')
const trouves = []
for (const f of fichiers) {
  readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
    const t = l.trim()
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('{/*')) return
    if (MOTIF.test(l)) trouves.push(`${f}:${i + 1} — ${t.slice(0, 120)}`)
  })
}
ok(trouves.length === 0, `aucune date de lancement affichée (${fichiers.length} fichiers balayés)${trouves.length ? '\n   ' + trouves.join('\n   ') : ''}`)
// Contre-épreuve : le motif mord sur la phrase retirée.
ok(MOTIF.test('Sortie prévue en décembre 2026.') && MOTIF.test('Disponible en janvier') && MOTIF.test('ouverture prévue en mars') && !MOTIF.test("l'exemption prévue pour la mesure d'audience"), 'le motif reconnaît une date de lancement (contre-épreuve)')
if (ko) { console.log(`\n${ko} échec(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_})`)
