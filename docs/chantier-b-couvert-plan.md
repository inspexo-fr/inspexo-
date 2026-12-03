# Chantier B — « Couvert ou pas ? » pour les marchands (plan, 3 déc. 2026)

Branche `chantier-b-couvert`, sans merge avant demande. `/stock` reste fermé
(drapeau `stock_revendeur` inchangé). Aucun paiement.

## Ce que voit le marchand
- Section en tête de `/pro` : « Couvert ou pas ? » — vous achetez une voiture,
  la panne connue est-elle prise en charge par le constructeur ? Même moteur
  que `/qui-paie` (module `_shared/quiPaie.ts`, aucune copie de règle).
- Saisie à la main : les mêmes 4 champs + la question « déjà réparée ? ».
- Formulation acheteur-revendeur : « Couvert si : … » (réserves en tête),
  « À vérifier : … », « Pas couvert : <motif> » ; « Pièces à demander au
  vendeur avant d'acheter » ; source et date ; « Information, pas un conseil
  juridique ». Pas de courrier (le marchand n'est pas encore propriétaire).
- Non connecté : présentation + formulaire e-mail → lien magique
  (`envoyerLienMagique`, retour sur `/pro#couvert`). Connecté : l'outil et le
  compteur « N contrôles restants ce mois-ci ».
- Bouton test « Passer en illimité — 19 €/mois » : n'encaisse rien, compte le
  clic, répond « pas encore disponible ». ⚠️ C'est le premier prix affiché sur
  `/pro` (décision d'Utku) ; il porte sur une offre qui n'existe pas encore,
  donc le message après clic le dit sans ambiguïté.

## Quota — serveur, par compte et par mois
- 10 contrôles par mois civil (Europe/Paris), par compte. Table `pro_quota`
  (user_id, mois, nombre), RPC `pro_consommer_controle` ATOMIQUE (deux appels
  simultanés ne consomment pas le même dernier contrôle), service role seul.
- Ordre : identité vérifiée (JWT) → saisie validée par le module pur (une
  saisie invalide ne coûte rien) → consommation atomique → résultat.
- Abonnement pro actif (`abonnements_pro`, aujourd'hui vide) ⇒ illimité :
  préparé pour la suite, sans effet aujourd'hui.

## Mesure séparée particuliers / marchands
- Événements `pro_couvert_*` (vue, lien_demande, verifie, quota_atteint,
  clic:illimite), étiquette de campagne comprise ; aucun identifiant
  d'utilisateur ni saisie dans la mesure.
- `qui_paie_mesure` redéfinie (corps repris de sa dernière définition) avec
  une colonne `public` ∈ {particulier, marchand} ; onglet Parcours : une
  colonne de plus, deux sous-totaux.

## Fichiers
migration `20261205120000` · fonction `pro-couvert` · `src/pages/ProPage.jsx`
(section) · `src/lib/scoreApi.js` · admin (colonne public) · politique de
confidentialité (section) · `tests/couvert.test.mjs` + `tests/sql/essai-couvert.sql`.

## Coût
Aucun appel au modèle : 0 €.
