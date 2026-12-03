import React from 'react'
import { Link } from 'react-router-dom'
import Seal from './Seal'
import { IDENTITE_LIGNE } from '../data/identite'

// Pied de page de la maquette sprint 5 — identique sur toutes les pages.
export default function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="cols">
          <div className="col">
            <Link className="brand" to="/" style={{ marginBottom: 12 }}>
              <Seal />
              <span>Inspexo</span>
            </Link>
            <p className="baseline">L'analyse d'annonce côté acheteur. Toulouse, pour toute la France.</p>
          </div>
          <div className="col">
            <p>Produit</p>
            <Link to="/score">Analyser une annonce</Link>
            <Link to="/pass">Pass achat</Link>
            <Link to="/extension">Extension Chrome</Link>
            <Link to="/extension">Appli mobile</Link>
            <Link to="/moteur">Pannes par moteur</Link>
            <Link to="/qui-paie">Qui paie cette panne ?</Link>
            <Link to="/prise-en-charge">Prise en charge constructeur</Link>
            <Link to="/airbags-takata">Airbags Takata</Link>
            <Link to="/fiabilite">Fiabilité</Link>
            <Link to="/modele">Pannes par modèle</Link>
            <Link to="/methode">Méthode</Link>
            <Link to="/qui-sommes-nous">Qui sommes-nous</Link>
          </div>
          <div className="col">
            <p>Société</p>
            <a href="/#faq">Inspecteurs et garages : liste d'attente</a>
            <Link to="/mentions-legales">Mentions légales</Link>
            <Link to="/cgu">Conditions d'utilisation</Link>
            <Link to="/cgv-pass">CGV du Pass achat</Link>
            <Link to="/cgv-inspection">CGV de l'inspection</Link>
            <Link to="/cgv-visio">CGV de la visio</Link>
            <Link to="/politique-de-confidentialite">Confidentialité</Link>
            <a href="mailto:contact@inspexo.io">Contact</a>
          </div>
        </div>
        <div className="legal">
          <span>{IDENTITE_LIGNE} · 2026</span>
          <span>Analyse automatique. Ne remplace pas l'examen du véhicule par un professionnel.</span>
        </div>
      </div>
    </footer>
  )
}
