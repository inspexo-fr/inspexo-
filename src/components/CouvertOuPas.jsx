import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { MOTEURS, DEFAUTS, RELEVE_LE, MENTION_INFORMATION } from '../data/quiPaie.gen'
import { couvertEtat, couvertVerifier, couvertMesure, envoyerLienMagique } from '../lib/scoreApi'
import { lireSource } from '../lib/source'
import { CONSENT_TEXT } from './EmailCapture'

// CHANTIER B — « Couvert ou pas ? » (section en tête de /pro).
// Même moteur que /qui-paie (src/data/quiPaie.gen.js ≡ _shared/quiPaie.ts),
// formulé pour un marchand qui ACHÈTE une voiture : la panne connue est-elle
// prise en charge par le constructeur ? 10 contrôles gratuits par mois et par
// compte, décomptés par le SERVEUR (fonction pro-couvert). Pas de courrier :
// le marchand n'est pas encore propriétaire.

const LIBELLE = {
  dans_les_conditions: { tete: 'Prise en charge publiée si :', classe: 'c-vert' },
  a_confirmer: { tete: 'À vérifier :', classe: 'c-ambre' },
  hors_conditions: { tete: 'Hors des conditions publiées :', classe: 'c-rouge' },
}
const dateFr = (iso) => String(iso || '').split('-').reverse().join('/')
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const minus = (s) => s.charAt(0).toLowerCase() + s.slice(1)

export default function CouvertOuPas() {
  const [user, setUser] = useState(null)
  const [etat, setEtat] = useState(null)
  useEffect(() => {
    couvertMesure('vue', { src: lireSource() })
    supabase.auth.getSession().then(({ data: { session } }) => setUser(session?.user ?? null))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null))
    return () => subscription.unsubscribe()
  }, [])
  useEffect(() => { if (user) couvertEtat().then(setEtat).catch(() => setEtat(null)) }, [user])

  return (
    <section className="sec couvert" id="couvert" style={{ borderTop: 'none' }}>
      <style>{STYLE}</style>
      <div className="wrap-doc">
        <p className="eyebrow">Pour les marchands</p>
        <h1 style={{ fontSize: 'clamp(30px, 6vw, 46px)', marginTop: 10 }}>Couvert ou pas ?</h1>
        <p className="lead" style={{ marginTop: 12 }}>
          Vous achetez une voiture pour la revendre. Sa panne connue est-elle prise en charge par le constructeur,
          à quelles conditions, et quelles pièces exiger du vendeur avant de signer ? Conditions relues sur les
          documents officiels le {dateFr(RELEVE_LE)}. 10 contrôles gratuits par mois.
        </p>
        {user ? <Outil etat={etat} setEtat={setEtat} /> : <Connexion />}
      </div>
    </section>
  )
}

function Connexion() {
  const [email, setEmail] = useState('')
  const [st, setSt] = useState('idle')
  const [msg, setMsg] = useState(null)
  return (
    <form className="formcard" style={{ marginTop: 20 }} onSubmit={async (e) => {
      e.preventDefault(); setSt('envoi'); setMsg(null)
      try {
        await envoyerLienMagique(email.trim(), '/pro#couvert')
        couvertMesure('lien', { src: lireSource() })
        setSt('ok')
      } catch (err) { setSt('idle'); setMsg(err?.message || 'Envoi impossible. Réessayez.') }
    }}>
      <p><strong>Créez votre accès gratuit</strong> : un lien de connexion vous est envoyé par e-mail, sans mot de passe.</p>
      {st === 'ok' ? <p className="c-vert">Lien envoyé : ouvrez l'e-mail sur cet appareil pour accéder à l'outil.</p> : (
        <>
          <input className="input" type="email" required value={email} placeholder="vous@garage.fr" onChange={(e) => setEmail(e.target.value)} aria-label="Adresse e-mail professionnelle" />
          <small>{CONSENT_TEXT}</small>
          {msg && <p className="c-rouge" style={{ fontSize: 14 }}>{msg}</p>}
          <button className="btn" type="submit" disabled={st === 'envoi'}>{st === 'envoi' ? 'Envoi…' : 'Recevoir le lien'}</button>
        </>
      )}
    </form>
  )
}

function Outil({ etat, setEtat }) {
  const [saisieMoteur, setSaisieMoteur] = useState('')
  const [mec, setMec] = useState('')
  const [km, setKm] = useState('')
  const [defaut, setDefaut] = useState('')
  const [reparation, setReparation] = useState('')
  const [dateRep, setDateRep] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [res, setRes] = useState(null)
  const [testClique, setTestClique] = useState(false)
  const moteur = useMemo(() => MOTEURS.find((m) => norm(m.libelle) === norm(saisieMoteur)) || null, [saisieMoteur])
  const suggestions = useMemo(() => {
    const mots = norm(saisieMoteur).split(/\s+/).filter(Boolean)
    return MOTEURS.filter((m) => mots.every((w) => norm(m.libelle).includes(w))).slice(0, 60)
  }, [saisieMoteur])
  const epuise = etat && !etat.illimite && etat.restants === 0

  const verifier = async () => {
    setErreur(null)
    if (!moteur) return setErreur('Choisissez le moteur dans la liste.')
    if (!/^\d{4}-\d{2}$/.test(mec)) return setErreur('Indiquez la 1re mise en circulation (carte grise, case B).')
    if (!/^\d{1,7}$/.test(String(km).replace(/\s/g, ''))) return setErreur('Indiquez le kilométrage.')
    if (!defaut) return setErreur('Choisissez le problème.')
    setEnvoi(true)
    try {
      const entree = { moteur: moteur.id, mec, km: Number(String(km).replace(/\s/g, '')), defaut }
      if (reparation) { entree.reparation = reparation; if (reparation !== 'non' && dateRep) entree.date_reparation = dateRep }
      const r = await couvertVerifier(entree, lireSource())
      setRes(r)
      if (r.restants != null) setEtat({ illimite: false, restants: r.restants, quota: r.quota })
    } catch (e) {
      if (e?.code === 'quota_atteint') setEtat({ illimite: false, restants: 0, quota: etat?.quota ?? 10 })
      setErreur(e?.message || 'Vérification impossible.')
    } finally { setEnvoi(false) }
  }

  return (
    <>
      <p className="compteur" aria-live="polite">
        {etat?.illimite ? 'Contrôles illimités.' : etat ? `${etat.restants} contrôle${etat.restants > 1 ? 's' : ''} gratuit${etat.restants > 1 ? 's' : ''} restant${etat.restants > 1 ? 's' : ''} ce mois-ci.` : ' '}
      </p>
      <form className="formcard" onSubmit={(e) => { e.preventDefault(); verifier() }}>
        <label className="champ"><span>Moteur</span>
          <input className="input" list="cp-moteurs" value={saisieMoteur} autoComplete="off" placeholder="Ex. : Peugeot 208 1.2 PureTech 110" onChange={(e) => setSaisieMoteur(e.target.value)} />
          <datalist id="cp-moteurs">{suggestions.map((m) => <option key={m.id} value={m.libelle} />)}</datalist>
        </label>
        <label className="champ"><span>1re mise en circulation</span>
          <input className="input" type="month" value={mec} max={RELEVE_LE.slice(0, 7)} onChange={(e) => setMec(e.target.value)} />
        </label>
        <label className="champ"><span>Kilométrage</span>
          <input className="input" inputMode="numeric" value={km} placeholder="Ex. : 85000" onChange={(e) => setKm(e.target.value)} />
        </label>
        <fieldset className="champ"><legend>Le problème</legend>
          <div className="choix">{DEFAUTS.map((d) => (
            <label key={d.id} className={`pastille${defaut === d.id ? ' on' : ''}`}><input type="radio" name="cp-defaut" checked={defaut === d.id} onChange={() => setDefaut(d.id)} /> {d.libelle}</label>
          ))}</div>
        </fieldset>
        <fieldset className="champ"><legend>Déjà réparée ?</legend>
          <div className="choix">{[['', 'Je ne sais pas'], ['non', 'Non'], ['reseau', 'Oui, garage de la marque'], ['independant', 'Oui, autre garage']].map(([v, l]) => (
            <label key={v || 'ns'} className={`pastille${reparation === v ? ' on' : ''}`}><input type="radio" name="cp-rep" checked={reparation === v} onChange={() => setReparation(v)} /> {l}</label>
          ))}</div>
          {reparation && reparation !== 'non' && <input className="input" type="month" aria-label="Mois de la réparation" value={dateRep} max={RELEVE_LE.slice(0, 7)} onChange={(e) => setDateRep(e.target.value)} style={{ marginTop: 8 }} />}
        </fieldset>
        {erreur && <p className="c-rouge" role="alert">{erreur}</p>}
        <button className={res || epuise ? 'btn btn-ghost' : 'btn'} type="submit" disabled={envoi || epuise}>{envoi ? 'Vérification…' : 'Vérifier'}</button>
      </form>

      {res && (
        <div className="resultat" style={{ marginTop: 24 }}>
          <h2 style={{ fontSize: 22 }}>{res.moteur.libelle}</h2>
          {res.aucun && <p style={{ fontSize: 16, marginTop: 8 }}>{res.aucun}</p>}
          {res.programmes.map((pr) => (
            <article key={pr.programme} className="programme">
              <p className={`tete ${LIBELLE[pr.statut].classe}`}>{pr.probablement_hors ? 'Probablement hors des conditions publiées :' : LIBELLE[pr.statut].tete}</p>
              {(pr.statut === 'hors_conditions' ? pr.motifs : pr.a_confirmer).map((m) => <p key={m} className="tete-ligne">{minus(m)}</p>)}
              <h3 style={{ fontSize: 17, marginTop: 10 }}><Link to={`/prise-en-charge/${pr.programme}`}>{pr.nom}</Link></h3>
              <p className="selon">Selon {pr.sources.map((s, i) => <span key={s.url}>{i ? ' et ' : ''}<a href={s.url} target="_blank" rel="noopener noreferrer" onClick={() => couvertMesure('clic', { quoi: 'source', src: lireSource() })}>{s.titre}</a> ({dateFr(s.date)})</span>)}, au {dateFr(res.releve_le)}.</p>
              {pr.prise_en_charge && <p><strong>Prise en charge publiée :</strong> {pr.prise_en_charge}.</p>}
              {pr.statut !== 'hors_conditions' && !pr.probablement_hors && (
                <details style={{ marginTop: 8 }} open><summary>Pièces à demander au vendeur avant d'acheter</summary><ul>{pr.pieces.map((x) => <li key={x}>{x}</li>)}</ul></details>
              )}
            </article>
          ))}
          <p style={{ fontWeight: 600, marginTop: 14 }}>{res.mention || MENTION_INFORMATION}</p>
        </div>
      )}

      {!etat?.illimite && (
        <div style={{ marginTop: 24 }}>
          {testClique
            ? <p className="c-vert">Merci : la formule illimitée n'est pas encore disponible, rien n'a été facturé. Nous vous écrirons à son ouverture.</p>
            : <button type="button" className={epuise || res ? 'btn' : 'btn btn-ghost'} onClick={() => { setTestClique(true); couvertMesure('clic', { quoi: 'illimite', src: lireSource() }) }}>Passer en illimité — 19 €/mois</button>}
        </div>
      )}
    </>
  )
}

const STYLE = `
.couvert .champ{display:flex;flex-direction:column;gap:6px;margin:0 0 16px;border:0;padding:0}
.couvert .champ span,.couvert .champ legend{font-weight:600;font-size:15px}
.couvert .choix{display:flex;flex-wrap:wrap;gap:8px}
.couvert .pastille{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:8px 12px;border:1px solid var(--filet, currentColor);border-radius:2px;font-size:15px;cursor:pointer}
.couvert .pastille.on{border-width:2px;font-weight:600}
.couvert .compteur{font-size:15px;font-weight:600;margin:18px 0 10px;min-height:1.4em}
.couvert .programme{border-top:1px solid var(--filet, currentColor);padding-top:16px;margin-top:18px}
.couvert .programme ul{margin:6px 0 0 18px;line-height:1.55}
.couvert .tete{font-size:20px;font-weight:800;margin:0 0 4px}
.couvert .tete-ligne{font-size:18px;font-weight:700;line-height:1.45;margin:0 0 6px}
.couvert .selon{font-size:14px;color:var(--muted);margin-top:4px}
.couvert details summary{cursor:pointer;min-height:44px;display:flex;align-items:center}
`
