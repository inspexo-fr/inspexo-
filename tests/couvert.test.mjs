// Tests hors ligne — chantier B « Couvert ou pas ? » (marchands, /pro).
// Usage : node tests/couvert.test.mjs
import { readFileSync } from 'node:fs'
let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }
const lire = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const f = lire('supabase/functions/pro-couvert/index.ts')
const c = lire('src/components/CouvertOuPas.jsx')
const m = lire('supabase/migrations/20261205120000_chantier_b_couvert.sql')

// Même moteur que /qui-paie : aucune règle recopiée.
ok(/from "\.\.\/_shared\/quiPaie\.ts"/.test(f) && /from '\.\.\/data\/quiPaie\.gen'/.test(c), 'même module que /qui-paie, côté serveur et côté page')
ok(!/2014-04|2025-12|180000|240000|250000/.test(f + c), 'aucune condition de programme recopiée dans la fonction ou la page')

// Quota SERVEUR : identité, puis saisie validée, puis débit atomique.
const iId = f.indexOf('const userId = await compte('), iEval = f.indexOf('const r = evaluer(entree)'), iDebit = f.indexOf('pro_consommer_controle')
ok(iId > 0 && iEval > iId && iDebit > iEval, 'ordre : compte vérifié → saisie validée (gratuite si invalide) → débit')
ok(/QUOTA_MENSUEL = 10/.test(f), '10 contrôles gratuits par mois')
ok(/timeZone: "Europe\/Paris"/.test(f), 'mois civil à Paris')
ok(/update pro_quota set nombre = nombre \+ 1[\s\S]*and nombre < p_max/.test(m), 'débit atomique : un seul UPDATE conditionnel')
ok(/revoke all on table public\.pro_quota from anon, authenticated/.test(m) && /grant execute on function public\.pro_consommer_controle\(uuid, text, integer\) to service_role;/.test(m) && !/pro_consommer_controle[^;]*to (anon|authenticated)/.test(m), 'quota : aucun accès public, RPC en service role seul')
ok(!/couvertVerifier|pro_consommer/.test(lire('src/pages/StockPage.jsx')), '/stock n’est pas touché')
ok(!/insert into public\.drapeaux|update public\.drapeaux/.test(m), 'aucun drapeau modifié : /stock reste fermé')

// Bouton test : aucun paiement, un clic compté.
ok(c.includes('Passer en illimité — 19 €/mois'), 'texte exact du bouton test')
ok(!/stripe|checkout|pass-checkout|pro-checkout/i.test(c + f), 'aucun appel de paiement')
ok(/couvertMesure\('clic', \{ quoi: 'illimite'/.test(c) && /CLICS = new Set\(\["illimite"/.test(f), 'clic « illimité » compté côté serveur')
ok(/rien n'a été facturé/.test(c), 'après clic : « rien n’a été facturé »')

// Mesure séparée, sans compte ni saisie.
const inserts = f.match(/name: "pro_couvert_[a-z_]+"[^}]*\}/g) || []
ok(inserts.length >= 4 && inserts.every((x) => !/user_?id|userId|moteur|km|mec|email/.test(x)), 'mesure marchand : ni compte, ni saisie, ni adresse')
ok(/case when name like 'pro_couvert_%' then 'marchand' else 'particulier' end as public/.test(m), 'mesure : colonne public (particulier / marchand)')
for (const n of ['qui_paie_vue', 'qui_paie_verifie', 'qui_paie_email_demande', 'qui_paie_email_confirme', 'qui_paie_clic']) ok(m.includes(`'${n}'`), `redéfinition de qui_paie_mesure : ${n} conservé`)

// Marchand : pas de courrier.
ok(/courrier: null/.test(f) && !/courrier/.test(c.replace(/\/\/.*$/gm, '')), 'pas de courrier pour un marchand')
ok(/envoyerLienMagique\(email\.trim\(\), '\/pro#couvert'\)/.test(c), 'inscription par lien magique, retour sur /pro#couvert')

// Décision d'Utku (3 déc.) : libellés — « Couvert ou pas ? » reste la question.
ok(c.includes("'Prise en charge publiée si :'") && c.includes("'Hors des conditions publiées :'") && c.includes("'À vérifier :'"), 'libellés marchands : « Prise en charge publiée si », « Hors des conditions publiées », « À vérifier »')
ok(!/Couvert si|Pas couvert|pas couvert/.test(c) && c.includes('Couvert ou pas ?'), 'plus de « couvert » affirmé ; le titre-question reste')
// Aucun chemin vers un paiement depuis /pro et /pro/api.
const pages = lire('src/pages/ProPage.jsx') + lire('src/pages/ProApiPage.jsx') + c
ok(!/checkout|stripe|to="\/pass"|href="[^"]*\/pass"/i.test(pages), 'aucun bouton ni lien de /pro ou /pro/api vers un paiement (pro-checkout compris)')

if (ko) { console.log(`\n${ko} échec(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_})`)
