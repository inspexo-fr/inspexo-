// Point 3 (décision d'Utku du 26 nov. 2026) — les 3 pages fiches-auto.fr
// d'allure rédactionnelle repassent au juge avec un CRITÈRE DE PLUS : une
// phrase de la RÉDACTION affirme la panne, pas seulement des témoignages.
// 2 votes, +1 en cas de désaccord, silence ≠ vote (juge sources-externes).
// Sans cache : c'est un nouveau critère, l'ancien verdict ne le jugeait pas.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
const env = {}
for (const l of (existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : '').split('\n')) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '') }
const H = { 'Content-Type': 'application/json', Authorization: `Bearer ${env.REACT_APP_SUPABASE_ANON_KEY}`, 'x-eval-secret': env.EVAL_BYPASS_SECRET }
const PAGES = [
  { moteur: 'RENAULT-H4DT', cible: 'Renault/Dacia/Nissan 1.0 TCe (H4D T)', url: 'https://www.fiches-auto.fr/articles-auto/fiabilite-moteurs-essence/s-2501-fiabilite-du-10-tce-dacia-renault-nissan.php', panne: 'jeu et bruit de la commande de soupape de décharge du turbo (wastegate)' },
  { moteur: 'PEUGEOT-DV5', cible: 'Peugeot/Citroën/DS/Opel 1.5 BlueHDi (DV5)', url: 'https://www.fiches-auto.fr/articles-auto/fiabilite-moteurs-diesel/s-2526-fiabilite-15-bluehdi.php', panne: 'défaut de la poulie de pompe à eau pouvant décaler la distribution' },
  { moteur: 'PEUGEOT-EP6', cible: 'Peugeot/Citroën/Mini 1.6 THP (EP6)', url: 'https://www.fiches-auto.fr/articles-auto/fiabilite-moteurs-essence/s-2280-fiabilite-des-16-thp.php', panne: 'chaîne de distribution qui s’étire prématurément et déphaseurs d’arbre à cames bruyants' },
]
let cout = 0
const sortie = []
for (const p of PAGES) {
  const aff = `Une phrase rédigée par la RÉDACTION de cette page (et non un témoignage ou un avis de propriétaire cité sur la page) affirme que, sur le ${p.cible}, on rencontre ce défaut : ${p.panne}.`
  const juge = async (extra) => { const r = await fetch(`${env.REACT_APP_SUPABASE_URL}/functions/v1/sources-externes`, { method: 'POST', headers: H, signal: AbortSignal.timeout(150000), body: JSON.stringify({ mode: 'juger', sans_cache: true, url: p.url, cible: p.cible, moteur: p.moteur, affirmations: [{ id: 'r', texte: aff, ...extra }] }) }); const j = await r.json(); if (!r.ok || typeof j?.cout_eur !== 'number') throw new Error(`juge HTTP ${r.status}`); return j }
  let j = await juge({}); cout += j.cout_eur
  let v = j.verdicts?.r
  if (v?.a_departager) { const j2 = await juge({ votes: v.votes_detail ?? [] }); cout += j2.cout_eur; v = j2.verdicts?.r ?? v }
  sortie.push({ ...p, verdict: v?.verdict ?? null, votes: v?.votes ?? null, justification: v?.justification ?? null, le: new Date().toISOString().slice(0, 10) })
  console.log(`${String(v?.verdict).padEnd(14)} ${p.moteur.padEnd(13)} votes ${JSON.stringify(v?.votes)} · ${String(v?.justification ?? '').slice(0, 170)}`)
}
writeFileSync('docs/fiches-auto-rejugement.json', JSON.stringify(sortie, null, 1))
console.log(`— coût ${cout.toFixed(3)} €`)
