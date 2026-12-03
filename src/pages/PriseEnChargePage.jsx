import React from 'react'
import { Link, useParams } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import FilAriane from '../components/FilAriane'
import { PROGRAMMES, MOTEURS, programmesDuMoteur, RELEVE_LE, MENTION_INFORMATION, MENTION_A_VERIFIER } from '../data/quiPaie.gen'

// SPRINT 25 — /prise-en-charge et /prise-en-charge/<programme>.
// Une page par programme constructeur PUBLIÉ et vérifié : les conditions, les
// sources, les pièces et la démarche viennent du MÊME module que l'outil
// /qui-paie (src/data/quiPaie.gen.js, généré depuis _shared/quiPaie.ts) — la
// page ne peut pas dire autre chose que l'outil. Une condition non confirmée
// par le juge porte « condition à vérifier sur la source », avec le lien.

const PAGES = {
  puretech: { preset: 'puretech', court: 'PureTech 1.0 / 1.2', accroche: "Courroie de distribution dégradée ou consommation d'huile excessive sur un moteur PureTech : ce que Stellantis prend en charge, à quelles conditions, et comment le demander." },
  adblue: { preset: 'adblue', court: "Réservoir d'urée (AdBlue)", accroche: "Voyant AdBlue, réservoir d'urée défaillant sur un diesel Peugeot, Citroën, DS ou Opel : la couverture spéciale de Stellantis, selon l'âge et le kilométrage." },
  ea189: { preset: 'qui-paie', court: 'Diesel EA189 (VW, Audi, Seat, Škoda)', accroche: "Après la mise à jour du diesel EA189 (« dieselgate ») : la mesure de restauration de la confiance du groupe Volkswagen, 24 mois, 11 composants de la dépollution et de l'injection." },
  bluehdi: { preset: 'bluehdi', court: "Chaîne du 1.5 BlueHDi", accroche: "Usure prématurée de la chaîne d'arbre à cames du diesel 1.5 BlueHDi : la couverture spéciale de Stellantis jusqu'à 10 ans ou 240 000 km." },
}
const dateFr = (iso) => String(iso || '').split('-').reverse().join('/')

export function PriseEnChargeIndex() {
  return (
    <>
      <Helmet>
        <title>Programmes de prise en charge constructeur — Inspexo</title>
        <meta name="description" content="Les programmes de prise en charge publiés par les constructeurs (PureTech, AdBlue, 1.5 BlueHDi) : conditions sourcées, pièces à réunir, démarche." />
        <link rel="canonical" href="https://www.inspexo.io/prise-en-charge" />
      </Helmet>
      <FilAriane items={[{ nom: 'Prise en charge constructeur', url: '/prise-en-charge' }]} />
      <Navbar />
      <main>
        <section className="sec" style={{ borderTop: 'none' }}>
          <div className="wrap-doc">
            <p className="eyebrow">Prise en charge constructeur</p>
            <h1 style={{ fontSize: 'clamp(30px, 6vw, 44px)', marginTop: 10 }}>Programmes publiés</h1>
            <p className="lead" style={{ marginTop: 12 }}>
              Chaque programme ci-dessous est publié par le constructeur ; ses conditions ont été relues sur le document
              officiel le {dateFr(RELEVE_LE)}.
            </p>
            <ul id="programmes" style={{ listStyle: 'none', padding: 0, marginTop: 20 }}>
              {Object.entries(PAGES).map(([id, pg]) => (
                <li key={id} style={{ borderTop: '1px solid var(--filet, currentColor)', padding: '16px 0' }}>
                  <Link to={`/prise-en-charge/${id}`} style={{ fontSize: 19, fontWeight: 700 }}>{PROGRAMMES[id].nom}</Link>
                  <p style={{ fontSize: 15, lineHeight: 1.55, marginTop: 6 }}>{pg.accroche}</p>
                </li>
              ))}
            </ul>
            <p style={{ marginTop: 18 }}><Link to="/qui-paie">Vérifier ma voiture : qui paie cette panne ?</Link></p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}

export default function PriseEnChargePage() {
  const { programme } = useParams()
  const p = PROGRAMMES[programme]
  const pg = PAGES[programme]
  if (!p || !pg) {
    return (<><Navbar /><main><section className="sec"><div className="wrap-doc"><h1>Programme introuvable</h1><p><Link to="/prise-en-charge">Voir les programmes publiés</Link></p></div></section></main><Footer /></>)
  }
  const moteurs = MOTEURS.filter((m) => programmesDuMoteur(m.id).some((x) => x.id === p.id))
  // Regroupé par marque puis par motorisation : « 1.5 BlueHDi 100 : 208, 2008… ».
  const parMarque = moteurs.reduce((acc, m) => {
    const mk = (acc[m.marque] = acc[m.marque] || {})
    ;(mk[m.moteur] = mk[m.moteur] || []).push(m.modele)
    return acc
  }, {})
  return (
    <>
      <Helmet>
        <title>{`${pg.court} : prise en charge constructeur — Inspexo`}</title>
        <meta name="description" content={pg.accroche} />
        <link rel="canonical" href={`https://www.inspexo.io/prise-en-charge/${p.id}`} />
      </Helmet>
      <FilAriane items={[{ nom: 'Prise en charge constructeur', url: '/prise-en-charge' }, { nom: pg.court, url: `/prise-en-charge/${p.id}` }]} />
      <Navbar />
      <main>
        <section className="sec" style={{ borderTop: 'none' }}>
          <div className="wrap-doc programme-page">
            <p className="eyebrow">Prise en charge constructeur</p>
            <h1 style={{ fontSize: 'clamp(28px, 5.5vw, 40px)', marginTop: 10 }}>{p.nom}</h1>
            <p className="lead" style={{ marginTop: 12 }}>{pg.accroche}</p>
            <p style={{ fontSize: 14, color: 'var(--muted)', marginTop: 8 }}>
              Selon {p.sources.map((s, i) => <span key={s.url}>{i ? ' et ' : ''}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.titre}</a> ({dateFr(s.date)})</span>)}, au {dateFr(RELEVE_LE)}.
            </p>
            <p style={{ marginTop: 18 }}><Link className="btn" to={`/${pg.preset}`}>Vérifier ma voiture</Link></p>

            <h2 id="conditions" style={{ fontSize: 22, marginTop: 30 }}>Conditions publiées</h2>
            <ul style={{ lineHeight: 1.6, marginTop: 8 }}>
              {p.conditions.map((c) => (
                <li key={c.id} style={{ marginTop: 6 }}>{c.texte}{c.verifiee ? '' : <> — <em>{MENTION_A_VERIFIER}</em></>} (<a href={c.source} target="_blank" rel="noopener noreferrer">source</a>)</li>
              ))}
            </ul>

            <h2 style={{ fontSize: 22, marginTop: 28 }}>Pièces à réunir</h2>
            <ul style={{ lineHeight: 1.6, marginTop: 8 }}>{p.pieces.map((x) => <li key={x}>{x}</li>)}</ul>

            <h2 style={{ fontSize: 22, marginTop: 28 }}>Démarche</h2>
            <ul style={{ lineHeight: 1.6, marginTop: 8 }}>{p.demarche.map((x) => <li key={x}>{x}</li>)}</ul>

            <h2 style={{ fontSize: 22, marginTop: 28 }}>Moteurs de notre liste concernés</h2>
            <p style={{ fontSize: 14, color: 'var(--muted)' }}>
              Liste indicative de libellés commerciaux courants ; seule la date de production, lue avec le numéro de série (VIN),
              dit si un véhicule précis entre dans la période publiée.
            </p>
            <ul style={{ lineHeight: 1.6, marginTop: 8 }}>
              {Object.entries(parMarque).map(([marque, parMoteur]) => (
                <li key={marque} style={{ marginTop: 8 }}><strong>{marque}</strong>
                  <ul style={{ marginTop: 2 }}>{Object.entries(parMoteur).map(([mot, modeles]) => <li key={mot}>{mot} : {modeles.join(', ')}</li>)}</ul>
                </li>
              ))}
            </ul>

            <p style={{ marginTop: 26, fontWeight: 600 }}>{MENTION_INFORMATION}</p>
            <p style={{ fontSize: 14, marginTop: 10 }}>
              <Link to="/prise-en-charge">Tous les programmes publiés</Link> · <Link to="/qui-paie">Qui paie cette panne ?</Link>
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  )
}
