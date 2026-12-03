import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { MOTEURS, DEFAUTS, RELEVE_LE, MENTION_INFORMATION } from '../data/quiPaie.gen'
import { quiPaieVerifier, quiPaieAlerte, quiPaieMesure } from '../lib/scoreApi'
import { lireSource } from '../lib/source'

// SPRINT 25 — /qui-paie (et /puretech, /adblue, /bluehdi préremplis).
// Quatre champs au plus (décision d'Utku) : moteur par libellé commercial,
// date de 1re mise en circulation, kilométrage, problème en mots simples.
// La décision est servie par la fonction `qui-paie` (module pur partagé) :
// c'est elle qui compte les vérifications. Aucune donnée saisie n'est stockée.

const PRESETS = {
  puretech: { defaut: 'courroie', filtre: 'PureTech', titre: 'Courroie ou huile PureTech : qui paie ?' },
  adblue: { defaut: 'adblue', filtre: 'BlueHDi', titre: 'Voyant AdBlue : qui paie le réservoir ?' },
  bluehdi: { defaut: 'chaine', filtre: '1.5 BlueHDi', titre: 'Chaîne du 1.5 BlueHDi : qui paie ?' },
}
const STATUT = {
  dans_les_conditions: { libelle: 'Dans les conditions publiées', classe: 'c-vert' },
  a_confirmer: { libelle: 'À confirmer', classe: 'c-ambre' },
  hors_conditions: { libelle: 'Hors des conditions publiées', classe: 'c-rouge' },
}
const dateFr = (iso) => String(iso || '').split('-').reverse().join('/')
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

const STYLE = `
.qui-paie .champ{display:flex;flex-direction:column;gap:6px;margin:0 0 16px;border:0;padding:0}
.qui-paie .champ span,.qui-paie .champ legend{font-weight:600;font-size:15px}
.qui-paie .champ small{font-size:13px;color:var(--muted)}
.qui-paie .choix{display:flex;flex-wrap:wrap;gap:8px}
.qui-paie .pastille{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:8px 12px;border:1px solid var(--filet, currentColor);border-radius:2px;font-size:15px;cursor:pointer}
.qui-paie .pastille.on{border-width:2px;font-weight:600}
.qui-paie .pastille input{accent-color:currentColor}
.qui-paie .programme{border-top:1px solid var(--filet, currentColor);padding-top:16px;margin-top:18px}
.qui-paie .programme ul{margin:6px 0 0 18px;line-height:1.55}

.qui-paie .tete{font-size:19px;line-height:1.45;font-weight:700;margin:0 0 8px}
.qui-paie .selon{font-size:14px;color:var(--muted);margin-top:4px}
.qui-paie details summary{cursor:pointer;min-height:44px;display:flex;align-items:center}
`

export default function QuiPaiePage({ preset = null }) {
  const p = PRESETS[preset] || null
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()
  const moteurInitial = MOTEURS.find((m) => m.id === params.get('moteur')) || null
  const [saisieMoteur, setSaisieMoteur] = useState(moteurInitial?.libelle || '')
  const [mec, setMec] = useState('')
  const [km, setKm] = useState('')
  const [defaut, setDefaut] = useState(p?.defaut || '')
  const [reparation, setReparation] = useState('')
  const [dateRep, setDateRep] = useState('')
  const [etat, setEtat] = useState('idle')
  const [erreur, setErreur] = useState(null)
  const [res, setRes] = useState(null)
  const [testClique, setTestClique] = useState(false)
  const [copie, setCopie] = useState(false)

  useEffect(() => { quiPaieMesure('vue', { src: lireSource(), page: preset || 'qui-paie' }) }, [preset])

  const moteur = useMemo(() => MOTEURS.find((m) => norm(m.libelle) === norm(saisieMoteur)) || null, [saisieMoteur])
  const suggestions = useMemo(() => {
    const q = norm(saisieMoteur || p?.filtre || '')
    const mots = q.split(/\s+/).filter(Boolean)
    return MOTEURS.filter((m) => mots.every((w) => norm(m.libelle).includes(w))).slice(0, 60)
  }, [saisieMoteur, p])

  const verifier = async (affiner = false) => {
    setErreur(null)
    if (!moteur) { setErreur('Choisissez le moteur dans la liste (par exemple « Peugeot 208 1.2 PureTech 110 »).'); return }
    if (!/^\d{4}-\d{2}$/.test(mec)) { setErreur('Indiquez le mois et l\'année de 1re mise en circulation (carte grise, case B).'); return }
    if (!/^\d{1,7}$/.test(String(km).replace(/\s/g, ''))) { setErreur('Indiquez le kilométrage.'); return }
    if (!defaut) { setErreur('Choisissez le problème.'); return }
    setEtat('envoi')
    try {
      const entree = { moteur: moteur.id, mec, km: Number(String(km).replace(/\s/g, '')), defaut }
      if (affiner && reparation) { entree.reparation = reparation; if (reparation !== 'non' && dateRep) entree.date_reparation = dateRep }
      setRes(await quiPaieVerifier(entree, lireSource()))
      setEtat('ok')
    } catch (e) {
      setEtat('idle')
      setErreur(e?.code === 'date_future' ? 'La date de mise en circulation est dans le futur.'
        : e?.code === 'date_reparation_invalide' ? 'La date de réparation doit être comprise entre la mise en circulation et aujourd\'hui.'
        : e?.message || 'Vérification impossible. Réessayez.')
    }
  }

  return (
    <>
      <Helmet>
        <title>{p ? `${p.titre} — Inspexo` : 'Qui paie cette panne ? — Inspexo'}</title>
        <meta name="description" content="Vérifiez si un programme publié par le constructeur prend en charge la panne de votre voiture (PureTech, AdBlue, 1.5 BlueHDi). Conditions sourcées, courrier prêt à envoyer. Gratuit." />
        <link rel="canonical" href="https://www.inspexo.io/qui-paie" />
      </Helmet>
      <style>{STYLE}</style>
      <Navbar />
      <main>
        <section className="sec" style={{ borderTop: 'none' }}>
          <div className="wrap-doc qui-paie">
            <p className="eyebrow">Prise en charge constructeur</p>
            <h1 style={{ fontSize: 'clamp(30px, 6vw, 44px)', marginTop: 10 }}>{p ? p.titre : 'Qui paie cette panne ?'}</h1>
            <p className="lead" style={{ marginTop: 12 }}>
              Vérifiez si un programme publié par le constructeur couvre la panne de votre voiture, selon quelle source et
              à quelles conditions. Gratuit, sans inscription. Conditions relevées le {dateFr(RELEVE_LE)}.
            </p>

            <form className="formcard" style={{ marginTop: 22 }} onSubmit={(e) => { e.preventDefault(); verifier(false) }}>
              <label className="champ">
                <span>Moteur</span>
                <input className="input" list="qp-moteurs" value={saisieMoteur} autoComplete="off"
                  placeholder={p ? `Ex. : Peugeot 208 ${p.filtre === 'PureTech' ? '1.2 PureTech 110' : p.filtre === 'BlueHDi' ? '1.5 BlueHDi 100' : '1.5 BlueHDi 130'}` : 'Ex. : Peugeot 208 1.2 PureTech 110'}
                  onChange={(e) => setSaisieMoteur(e.target.value)} aria-describedby="qp-aide-moteur" />
                <datalist id="qp-moteurs">{suggestions.map((m) => <option key={m.id} value={m.libelle} />)}</datalist>
                <small id="qp-aide-moteur">Marque, modèle et moteur, tels qu'ils figurent sur l'annonce ou la facture.</small>
              </label>
              <label className="champ">
                <span>1re mise en circulation</span>
                <input className="input" type="month" value={mec} max={RELEVE_LE.slice(0, 7)} onChange={(e) => setMec(e.target.value)} />
                <small>Carte grise, case B.</small>
              </label>
              <label className="champ">
                <span>Kilométrage</span>
                <input className="input" inputMode="numeric" value={km} placeholder="Ex. : 85000" onChange={(e) => setKm(e.target.value)} />
              </label>
              <fieldset className="champ">
                <legend>Le problème</legend>
                <div className="choix">
                  {DEFAUTS.map((d) => (
                    <label key={d.id} className={`pastille${defaut === d.id ? ' on' : ''}`}>
                      <input type="radio" name="defaut" value={d.id} checked={defaut === d.id} onChange={() => setDefaut(d.id)} /> {d.libelle}
                    </label>
                  ))}
                </div>
              </fieldset>
              {erreur && <p className="c-rouge" role="alert" style={{ fontSize: 15 }}>{erreur}</p>}
              {/* Orange = une seule action par écran : une fois le résultat affiché,
                  c'est « Recevoir mon dossier complet » qui la porte. */}
              <button className={res ? 'btn btn-ghost' : 'btn'} type="submit" disabled={etat === 'envoi'}>{etat === 'envoi' ? 'Vérification…' : res ? 'Vérifier à nouveau' : 'Vérifier'}</button>
            </form>

            {res && <Resultat res={res} reparation={reparation} setReparation={setReparation} dateRep={dateRep} setDateRep={setDateRep}
              affiner={() => verifier(true)} testClique={testClique} setTestClique={setTestClique} copie={copie} setCopie={setCopie} moteur={moteur} />}

            <p style={{ fontSize: 14, marginTop: 28, color: 'var(--muted)' }}>
              Nous ne recevons aucune rémunération des constructeurs. Les conditions proviennent des documents publiés
              par les constructeurs, avec le lien sous chaque résultat. <Link to="/">Analyser une annonce d'occasion</Link>.
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}

function Resultat({ res, reparation, setReparation, dateRep, setDateRep, affiner, testClique, setTestClique, copie, setCopie, moteur }) {
  const src = lireSource()
  return (
    <div className="resultat" style={{ marginTop: 28 }} aria-live="polite">
      <h2 style={{ fontSize: 22 }}>{res.moteur.libelle}</h2>
      {res.aucun && <p style={{ fontSize: 16, lineHeight: 1.6, marginTop: 10 }}>{res.aucun}</p>}
      {res.programmes.map((pr) => (
        <article key={pr.programme} className="programme">
          {/* Décision d'Utku (3 déc. 2026) : ce qui décide vient EN PREMIER, en
              gros — les réserves (« À vérifier : … ») ou, hors conditions, les
              motifs. Le reste (source, conditions complètes) suit. */}
          {pr.statut === 'hors_conditions'
            ? pr.motifs.map((m) => <p key={m} className="tete c-rouge">{m}</p>)
            : pr.a_confirmer.map((m) => <p key={m} className="tete">À vérifier : {m.charAt(0).toLowerCase() + m.slice(1)}</p>)}
          <p className={`statut ${STATUT[pr.statut].classe}`} style={{ marginTop: 10 }}><strong>{pr.probablement_hors ? 'Probablement hors des conditions publiées' : STATUT[pr.statut].libelle}{pr.statut !== 'hors_conditions' && pr.a_confirmer.length > 0 && !pr.probablement_hors ? ', sous réserve de ce qui précède' : ''}</strong></p>
          <h3 style={{ fontSize: 18, marginTop: 4 }}><Link to={`/prise-en-charge/${pr.programme}`}>{pr.nom}</Link></h3>
          <p className="selon">Selon {pr.sources.map((s, i) => <span key={s.url}>{i ? ' et ' : ''}<a href={s.url} target="_blank" rel="noopener noreferrer" onClick={() => quiPaieMesure('clic', { quoi: 'source', src })}>{s.titre}</a> ({dateFr(s.date)})</span>)}, au {dateFr(res.releve_le)}.</p>
          {pr.prise_en_charge && <p><strong>Prise en charge publiée :</strong> {pr.prise_en_charge}.</p>}
          {pr.statut === 'hors_conditions' && pr.a_confirmer.length > 0 && (
            <>
              <p style={{ marginTop: 10 }}><strong>Autres conditions :</strong></p>
              <ul>{pr.a_confirmer.map((m) => <li key={m}>{m}</li>)}</ul>
            </>
          )}
          <details style={{ marginTop: 12 }}>
            <summary>Toutes les conditions publiées</summary>
            <ul>{pr.conditions.map((c) => (
              <li key={c.id}>{c.texte}{c.mention && <> — <em>{c.mention}</em> (<a href={c.source} target="_blank" rel="noopener noreferrer">source</a>)</>}</li>
            ))}</ul>
          </details>
          {pr.statut !== 'hors_conditions' && !pr.probablement_hors && (
            <>
              <details style={{ marginTop: 8 }}><summary>Pièces à réunir</summary><ul>{pr.pieces.map((x) => <li key={x}>{x}</li>)}</ul></details>
              <details style={{ marginTop: 8 }}><summary>Démarche</summary><ul>{pr.demarche.map((x) => <li key={x}>{x}</li>)}</ul></details>
            </>
          )}
        </article>
      ))}
      <p className="mention" style={{ marginTop: 14, fontWeight: 600 }}>{res.mention || MENTION_INFORMATION}</p>

      {res.programmes.length > 0 && (
        <div className="affiner" style={{ marginTop: 20 }}>
          <p><strong>La voiture a-t-elle déjà été réparée ?</strong> La réponse change les conditions.</p>
          <div className="choix">
            {[['non', 'Pas encore'], ['reseau', 'Oui, chez un garage de la marque'], ['independant', 'Oui, dans un autre garage']].map(([v, l]) => (
              <label key={v} className={`pastille${reparation === v ? ' on' : ''}`}>
                <input type="radio" name="reparation" checked={reparation === v} onChange={() => setReparation(v)} /> {l}
              </label>
            ))}
          </div>
          {reparation && reparation !== 'non' && (
            <label className="champ" style={{ marginTop: 10 }}>
              <span>Mois de la réparation</span>
              <input className="input" type="month" value={dateRep} max={RELEVE_LE.slice(0, 7)} onChange={(e) => setDateRep(e.target.value)} />
            </label>
          )}
          <button type="button" className="btn btn-ghost" style={{ marginTop: 10 }} disabled={!reparation} onClick={affiner}>Mettre à jour</button>
        </div>
      )}

      {res.courrier && (
        <div style={{ marginTop: 24 }}>
          <h3 style={{ fontSize: 18 }}>Courrier prêt à envoyer</h3>
          <p style={{ fontSize: 14, color: 'var(--muted)' }}>Il reprend vos réponses et les conditions publiées, sans argument juridique. Complétez les crochets.</p>
          <textarea className="input" readOnly rows={14} value={res.courrier} style={{ width: '100%', minHeight: 320, fontFamily: 'inherit', fontSize: 15, lineHeight: 1.5 }} />
          <button type="button" className="btn btn-ghost" style={{ marginTop: 8 }} onClick={() => {
            try { navigator.clipboard?.writeText(res.courrier) } catch (_) { /* rien */ }
            setCopie(true); quiPaieMesure('clic', { quoi: 'courrier_copie', src })
          }}>{copie ? 'Copié' : 'Copier le courrier'}</button>
        </div>
      )}

      <div style={{ marginTop: 24 }}>
        {testClique
          ? <p className="c-vert" style={{ fontSize: 15 }}>Merci : le dossier complet n'est pas encore disponible. Laissez votre e-mail ci-dessous pour être prévenu.</p>
          : <button type="button" className="btn" onClick={() => { setTestClique(true); quiPaieMesure('clic', { quoi: 'dossier_complet', src }) }}>Recevoir mon dossier complet</button>}
      </div>

      <AlerteMoteur moteur={moteur} src={src} />
    </div>
  )
}

function AlerteMoteur({ moteur, src }) {
  const [email, setEmail] = useState('')
  const [etat, setEtat] = useState('idle')
  const [msg, setMsg] = useState(null)
  if (!moteur) return null
  return (
    <form className="formcard" style={{ marginTop: 22 }} onSubmit={async (e) => {
      e.preventDefault(); setEtat('envoi'); setMsg(null)
      try { const r = await quiPaieAlerte(email.trim(), moteur.id, src); setEtat('ok'); setMsg(r?.message) } catch (err) { setEtat('idle'); setMsg(err?.message || 'Inscription impossible.') }
    }}>
      <p><strong>Être prévenu</strong> si un programme est publié ou modifié pour {moteur.libelle}.</p>
      {etat === 'ok' ? <p className="c-vert">{msg}</p> : (
        <>
          <input className="input" type="email" required value={email} placeholder="votre@email.fr" onChange={(e) => setEmail(e.target.value)} aria-label="Adresse e-mail" />
          <small>Uniquement pour cette alerte, après confirmation par e-mail. Désinscription en un clic dans chaque message.</small>
          {msg && <p className="c-rouge" style={{ fontSize: 14 }}>{msg}</p>}
          <button className="btn btn-ghost" type="submit" disabled={etat === 'envoi'}>{etat === 'envoi' ? 'Envoi…' : 'M\'alerter'}</button>
        </>
      )}
    </form>
  )
}
