// Chiffres du test dans le bilan quotidien (5 déc. 2026).
// Usage : node tests/mesure-test.test.mjs
import { readFileSync } from 'node:fs'
import { mesureTest, mesureTestHtml, EVENTS_MESURE_TEST, SRC_EXCLUE } from '../supabase/functions/_shared/mesureTest.ts'
let ok_ = 0, ko = 0
const ok = (c, l) => { if (c) { ok_++; console.log(`PASS — ${l}`) } else { ko++; console.log(`FAIL — ${l}`) } }
const ev = (name, props_json = {}) => ({ name, props_json })

const m = mesureTest([
  ev('qui_paie_vue', { src: 'tiktok-01', page: 'puretech' }), ev('qui_paie_vue', { src: 'tiktok-01' }),
  ev('qui_paie_verifie', { src: 'tiktok-01' }), ev('qui_paie_email_confirme', { src: 'tiktok-01' }),
  ev('qui_paie_clic', { src: 'tiktok-01', quoi: 'dossier_complet' }),
  ev('qui_paie_clic', { src: 'tiktok-01', quoi: 'courrier_copie' }),
  ev('qui_paie_clic', { src: 'tiktok-01', quoi: 'source' }),
  ev('qui_paie_vue', {}), ev('qui_paie_vue', { src: null }), ev('qui_paie_vue', { src: '  ' }),
  ev('pro_couvert_vue', { src: 'linkedin-01' }), ev('pro_couvert_lien_demande', { src: 'linkedin-01' }),
  ev('pro_couvert_verifie', { src: 'linkedin-01' }), ev('pro_couvert_verifie', { src: 'linkedin-01' }),
  ev('pro_couvert_clic', { src: 'linkedin-01', quoi: 'illimite' }), ev('pro_couvert_clic', { src: 'linkedin-01', quoi: 'source' }),
  ev('pro_couvert_quota_atteint', { src: 'linkedin-01' }),
  ev('qui_paie_vue', { src: 'test-interne' }), ev('qui_paie_clic', { src: 'test-interne', quoi: 'dossier_complet' }),
  ev('pro_couvert_verifie', { src: 'test-interne' }),
])
const t = m.qui_paie['tiktok-01']
ok(t.visites === 2 && t.verifications === 1 && t.emails_confirmes === 1 && t.dossier_complet === 1, '/qui-paie : visites, vérifications, e-mails confirmés, dossier complet')
ok(m.qui_paie['(aucune)']?.visites === 3, 'sans source, null ou blanc : « (aucune) »')
const p = m.pro['linkedin-01']
ok(p.visites === 1 && p.inscriptions === 1 && p.controles === 2 && p.illimite === 1, '/pro : visites, inscriptions, contrôles, illimité')
ok(!('test-interne' in m.qui_paie) && !('test-interne' in m.pro), `« ${SRC_EXCLUE} » exclu des deux tableaux`)
ok(m.exclus_test_interne === 3, 'et le nombre d’événements écartés est compté')
ok(SRC_EXCLUE === 'test-interne', 'étiquette exclue exacte')
ok(!EVENTS_MESURE_TEST.includes('qui_paie_email_demande'), 'e-mails DEMANDÉS non comptés : seuls les confirmés')

const h = mesureTestHtml(m)
for (const x of ['/qui-paie', '/pro', 'tiktok-01', 'linkedin-01', 'E-mails confirmés', 'Clics « dossier complet »', 'Inscriptions', 'Contrôles', 'Clics « illimité »', '3 événements écartés'])
  ok(h.includes(x), `HTML : ${x}`)
ok(!h.includes('>test-interne<'), 'HTML : aucune ligne « test-interne »')
ok(mesureTestHtml(mesureTest([])).includes('aucune activité'), 'journée vide : « aucune activité »')
ok(mesureTestHtml(null).includes('indisponibles'), 'lecture en échec : le bilan le dit')
ok(!mesureTestHtml(mesureTest([ev('qui_paie_vue', { src: '<b>x' })])).includes('<b>x'), 'source échappée')

const a = readFileSync('supabase/functions/alertes/index.ts', 'utf8')
ok(/bilanHtml\(b\) \+ mesureTestHtml\(test\)/.test(a), 'le bilan quotidien porte les chiffres du test')
const fn = a.slice(a.indexOf('async function lireMesureTest'), a.indexOf('async function envoyerBilan'))
ok(/catch/.test(fn) && /return null/.test(fn), 'une lecture en échec ne bloque pas le bilan')
ok(/\.range\(/.test(fn) && /length < 1000/.test(fn), 'lecture paginée (plafond de 1 000 lignes de PostgREST)')

if (ko > 0) { console.log(`\n${ko} échec(s), ${ok_} réussite(s)`); process.exit(1) } else console.log(`\nTous les tests passent (${ok_}).`)
