// SPRINT 25 — « QUI PAIE CETTE PANNE ? » (chantier A, plan du 26 nov. 2026).
//
// Module PUR : aucune IA, aucun réseau. Il dit, pour un moteur, une date de
// 1re mise en circulation, un kilométrage et un défaut en mots simples, quel
// programme constructeur PUBLIÉ peut s'appliquer, selon quelle source et à
// quelle date — et ce qu'il faut réunir pour le demander.
//
// Règles (décisions d'Utku) :
//   - chaque condition porte son statut de VÉRIFICATION : `verifiee: true`
//     seulement si le juge l'a confirmée sur le document officiel
//     (docs/qui-paie-jugement.json) ; sinon l'écran dit « condition à vérifier
//     sur la source », avec le lien ;
//   - « information, pas un conseil juridique » sous chaque résultat ;
//   - aucun programme connu ⇒ « aucun programme publié connu de notre base au
//     <date> », en disant que cela ne veut pas dire qu'il n'existe aucun
//     recours — et AUCUNE piste juridique rédigée par nous ;
//   - le courrier est DÉTERMINISTE : il reprend les faits saisis et les
//     conditions publiées, sans argument juridique ;
//   - la date de PRODUCTION n'est pas la date de 1re mise en circulation :
//     production ≤ mise en circulation. Près d'une borne, on dit « à confirmer
//     avec le VIN », on ne tranche pas.

export const RELEVE_LE = "2026-12-03";
export const MENTION_INFORMATION = "Information, pas un conseil juridique.";
export const MENTION_A_VERIFIER = "condition à vérifier sur la source";

export type IdProgramme = "puretech" | "adblue" | "bluehdi" | "ea189";
export type IdDefaut = "courroie" | "huile" | "adblue" | "chaine" | "egr" | "autre";
export type TypeMoteur = "puretech_atmo_10" | "puretech_atmo_12" | "puretech_turbo" | "bluehdi_dv5" | "bluehdi_dv6" | "bluehdi_dw10" | "vag_ea189";

export const DEFAUTS: Array<{ id: IdDefaut; libelle: string }> = [
  { id: "courroie", libelle: "Courroie de distribution" },
  { id: "huile", libelle: "Consommation d'huile" },
  { id: "adblue", libelle: "Voyant AdBlue / réservoir d'urée" },
  { id: "chaine", libelle: "Chaîne de distribution" },
  { id: "egr", libelle: "Vanne EGR, injecteurs ou dépollution" },
  { id: "autre", libelle: "Autre problème" },
];

export type Source = { url: string; titre: string; date: string };
export type Condition = { id: string; texte: string; verifiee: boolean; source: string };
export type Programme = {
  id: IdProgramme;
  nom: string;
  marques: string[];
  sources: Source[];
  conditions: Condition[];
  pieces: string[];
  demarche: string[];
};

const PDF_PURETECH = "https://eb2conditions.stellantis-support.com/2026-05-11_PureTech_Terms_and_Conditions_ALL_LANGUAGES.pdf";
const PDF_UREE = "https://adblue-conditions-fr.tiiny.site/2025-06-11-Urea-Tank-Terms-and-Conditions.pdf";
const PAGE_CE = "https://commission.europa.eu/live-work-travel-eu/consumer-rights-and-complaints/enforcement-consumer-protection/coordinated-actions/sustainable-consumption-actions_en";
const PLATEFORME = "https://stellantis-support.com";
const PAGE_EA189 = "https://www.skoda.fr/informations/ea189-mesure-restauration-confiance-client";
const PDF_DV5 = "https://dv5conditions.stellantis-support.com/2026-04-20_DV5_Terms_and_Conditions_ALL_LANGUAGES.pdf";
const COMMUNIQUE_DV5 = "https://web.archive.org/web/20260615112127/https://www.media.stellantis.com/fr-fr/corporate/press/stellantis-etend-sa-couverture-speciale-pour-les-moteurs-1-5-bluehdi-a-10-ans-ou-240-000-km-et-introduit-un-remboursement-retroactif-pour-les-problemes-anterieurs-des-consommateurs-europeens";

export const PROGRAMMES: Record<IdProgramme, Programme> = {
  puretech: {
    id: "puretech",
    nom: "Extension de garantie et indemnisation PureTech 1.0 / 1.2 (Stellantis)",
    marques: ["Peugeot", "Citroën", "DS", "Opel"],
    sources: [
      { url: PDF_PURETECH, titre: "Stellantis — conditions de la politique d'indemnisation PureTech", date: "2026-05-11" },
    ],
    conditions: [
      { id: "duree", texte: "Extension de garantie de 10 ans ou 180 000 km, comptée depuis le début de garantie (en général la date de 1re immatriculation).", verifiee: true, source: PDF_PURETECH },
      { id: "courroie_atmo", texte: "Courroie : moteurs 1.0 / 1.2 PureTech atmosphériques produits de juin 2012 à juin 2022.", verifiee: true, source: PDF_PURETECH },
      { id: "courroie_turbo", texte: "Courroie : moteurs 1.2 PureTech turbo produits d'avril 2014 à décembre 2025.", verifiee: true, source: PDF_PURETECH },
      { id: "segmentation", texte: "Consommation d'huile (segmentation des pistons) : 1.2 PureTech avant Euro 6.2, produits d'avril 2014 à juillet 2018.", verifiee: true, source: PDF_PURETECH },
      { id: "separateur", texte: "Consommation d'huile (séparateur d'huile) : 1.2 PureTech Euro 6.2 et au-delà, produits de février 2018 à décembre 2025.", verifiee: true, source: PDF_PURETECH },
      { id: "entretien", texte: "Entretien selon les recommandations du constructeur, par tout professionnel ; 3 dernières factures ou carnet tamponné ; retard toléré de 3 mois / 3 000 km.", verifiee: true, source: PDF_PURETECH },
      { id: "reseau", texte: "Diagnostic et réparation par un réparateur du réseau agréé Stellantis.", verifiee: true, source: PDF_PURETECH },
      { id: "periode", texte: "Remboursement d'une réparation déjà payée : incident survenu entre le 01/01/2022 et le 31/12/2024.", verifiee: true, source: PDF_PURETECH },
      { id: "proprietaire", texte: "Être propriétaire du véhicule pour faire la réclamation.", verifiee: true, source: PDF_PURETECH },
    ],
    pieces: [
      "Pièce d'identité (carte d'identité ou passeport)",
      "Numéro de série du véhicule (VIN)",
      "Carte grise",
      "Facture de la réparation liée à l'incident, à votre nom (si déjà réparé)",
      "Les 3 dernières factures d'entretien, ou le carnet tamponné par le réseau Stellantis",
      "Facture d'achat du véhicule (si disponible)",
    ],
    demarche: [
      "Panne à faire réparer : prendre rendez-vous dans le réseau agréé de la marque et demander l'application de l'extension de garantie PureTech.",
      `Réparation déjà payée (incident entre le 01/01/2022 et le 31/12/2024) : déposer la demande sur la plateforme ${PLATEFORME}.`,
    ],
  },
  adblue: {
    id: "adblue",
    nom: "Couverture spéciale réservoir d'urée (AdBlue) — Stellantis",
    marques: ["Peugeot", "Citroën", "DS", "Opel"],
    sources: [
      { url: PDF_UREE, titre: "Stellantis — conditions de la plateforme réservoir d'urée", date: "2025-06-11" },
      { url: PAGE_CE, titre: "Commission européenne — AdBlue tanks in Stellantis cars", date: "2026-11-27" },
    ],
    conditions: [
      { id: "perimetre", texte: "Véhicules diesel Peugeot, Citroën, DS et Opel fabriqués entre janvier 2014 et août 2020, réparés dans le réseau agréé.", verifiee: true, source: PDF_UREE },
      { id: "moins5", texte: "Moins de 5 ans et au plus 150 000 km : prix des pièces couvert à 100 %.", verifiee: true, source: PDF_UREE },
      { id: "plus5", texte: "De 5 à 8 ans ou plus de 150 000 km : prix des pièces couvert selon le kilométrage.", verifiee: true, source: PDF_UREE },
      { id: "grille", texte: "Pièces couvertes : 90 % jusqu'à 30 000 km, 80 % jusqu'à 50 000, 70 % jusqu'à 80 000, 60 % jusqu'à 110 000, 50 % jusqu'à 140 000, 40 % jusqu'à 180 000, 30 % jusqu'à 210 000, 0 % au-delà.", verifiee: false, source: PDF_UREE },
      { id: "main_oeuvre", texte: "Participation de 30 € à la main-d'œuvre.", verifiee: true, source: PDF_UREE },
      { id: "huit_ans", texte: "Couverture jusqu'à 8 ans après la date de fabrication (jusqu'en 2028 pour les véhicules d'août 2020).", verifiee: false, source: PAGE_CE },
      { id: "recidive", texte: "Second remplacement dans les 50 000 km ou 24 mois après un premier fait dans le réseau (facture) : pièces et main-d'œuvre à 100 % ; véhicules d'occasion exclus.", verifiee: false, source: PAGE_CE },
      { id: "rattrapage", texte: "Rattrapage sur la plateforme : réparation faite après le 1er janvier 2021, client ayant déjà reçu une participation, propriétaire au moment de la réparation et l'ayant payée ; montants de 50 €, 100 € ou 200 €, plus 30 €.", verifiee: true, source: PDF_UREE },
      { id: "renonciation", texte: "Accepter l'offre de rattrapage suppose de renoncer à toute réclamation sur ce problème.", verifiee: true, source: PDF_UREE },
    ],
    pieces: [
      "Numéro de série du véhicule (VIN)",
      "Carte grise",
      "Facture de la réparation du réservoir d'urée, à votre nom (si déjà réparé)",
      "Justificatifs d'entretien",
    ],
    demarche: [
      "Panne à faire réparer : la prise en charge s'applique chez les concessionnaires agréés ; demandez-la au moment du devis.",
      `Réparation déjà faite dans le réseau depuis 2021 avec une participation partielle : demande de complément sur ${PLATEFORME}.`,
    ],
  },
  ea189: {
    id: "ea189",
    nom: "Mesure de restauration de la confiance EA189 (groupe Volkswagen)",
    marques: ["Volkswagen", "Audi", "Seat", "Škoda"],
    sources: [
      { url: PAGE_EA189, titre: "Škoda France — Mesure de restauration de la confiance client EA189", date: "2026-12-03" },
    ],
    conditions: [
      { id: "marques", texte: "Modèles Volkswagen, Audi, Seat, Škoda et Volkswagen Véhicules Utilitaires à moteur diesel EA189 ayant reçu la mesure technique (mise à jour, action de service 23R6).", verifiee: true, source: PAGE_EA189 },
      { id: "duree_km", texte: "24 mois à partir de la mise en œuvre de la mesure technique, et seulement si le véhicule avait moins de 250 000 km à ce moment (au premier des deux termes échu).", verifiee: true, source: PAGE_EA189 },
      { id: "composants", texte: "11 composants couverts : recyclage des gaz d'échappement (vanne EGR…), injection (injecteurs…) et traitement des gaz d'échappement (sonde lambda…).", verifiee: true, source: PAGE_EA189 },
      { id: "entretien", texte: "Véhicule correctement entretenu selon les échéances prévues par le constructeur.", verifiee: true, source: PAGE_EA189 },
      { id: "reseau", texte: "Réclamée, évaluée et exécutée uniquement par un prestataire de service agréé de la marque.", verifiee: true, source: PAGE_EA189 },
      { id: "vin", texte: "Associée au numéro de série (VIN) : elle suit le véhicule s'il est revendu pendant les 24 mois.", verifiee: true, source: PAGE_EA189 },
      { id: "retroactif", texte: "Applicable rétroactivement aux véhicules déjà traités, à partir de la date de l'action de service.", verifiee: true, source: PAGE_EA189 },
    ],
    pieces: [
      "Numéro de série du véhicule (VIN)",
      "Justificatif de la mise à jour (action de service 23R6) et sa date",
      "Justificatifs d'entretien",
    ],
    demarche: [
      "S'adresser à un réparateur agréé de la marque, qui vérifie avec le VIN la date de la mise à jour et le kilométrage à cette date.",
    ],
  },
  bluehdi: {
    id: "bluehdi",
    nom: "Couverture spéciale chaîne d'arbre à cames 1.5 BlueHDi (Stellantis)",
    marques: ["Peugeot", "Citroën", "DS", "Opel", "Fiat"],
    sources: [
      { url: PDF_DV5, titre: "Stellantis — conditions de la plateforme 1.5 BlueHDi", date: "2026-04-20" },
      { url: COMMUNIQUE_DV5, titre: "Stellantis — communiqué du 3 juillet 2025 (copie archivée)", date: "2025-07-03" },
    ],
    conditions: [
      { id: "production", texte: "Moteurs diesel 1.5 BlueHDi produits entre octobre 2017 et janvier 2023, pour les problèmes de chaîne d'arbre à cames.", verifiee: true, source: COMMUNIQUE_DV5 },
      { id: "prise_en_charge", texte: "100 % des coûts de pièces et de main-d'œuvre jusqu'à 10 ans ou 240 000 km, sous conditions.", verifiee: true, source: COMMUNIQUE_DV5 },
      { id: "duree", texte: "10 ans ou 240 000 km, comptés depuis le début de garantie (en général la date de 1re immatriculation).", verifiee: true, source: PDF_DV5 },
      { id: "entretien", texte: "Entretien selon les recommandations du constructeur par un professionnel, huiles aux normes ; 3 dernières factures ou carnet ; retard toléré de 3 mois / 3 000 km.", verifiee: true, source: PDF_DV5 },
      { id: "reseau", texte: "Diagnostic et réparation de la chaîne d'arbre à cames par un concessionnaire agréé du réseau Stellantis.", verifiee: true, source: PDF_DV5 },
      { id: "periode", texte: "Remboursement d'une réparation déjà payée : incident survenu entre le 1er janvier 2023 et le 30 juin 2025.", verifiee: true, source: PDF_DV5 },
      { id: "proprietaire", texte: "Propriétaire du véhicule au moment de l'incident, ayant payé la réparation.", verifiee: true, source: PDF_DV5 },
    ],
    pieces: [
      "Pièce d'identité (carte d'identité ou passeport)",
      "Numéro de série du véhicule (VIN)",
      "Carte grise",
      "Facture de la réparation liée à l'incident (si déjà réparé)",
      "Les 3 dernières factures d'entretien avant la réparation, ou le carnet certifié par le réseau Stellantis",
      "Facture d'achat du véhicule (si disponible)",
    ],
    demarche: [
      "Panne à faire réparer : diagnostic et réparation dans le réseau agréé de la marque, en demandant la couverture spéciale 1.5 BlueHDi.",
      `Réparation déjà payée (incident entre le 01/01/2023 et le 30/06/2025) : déposer la demande sur la plateforme ${PLATEFORME}.`,
    ],
  },
};

// ---------------------------------------------------------------------------
// Moteurs, par LIBELLÉ COMMERCIAL (« Peugeot 208 1.2 PureTech 110 »). Le type
// technique se déduit de la puissance : PureTech ≤ 83 ch = atmosphérique,
// ≥ 100 ch = turbo. Liste volontairement limitée aux associations courantes.
type Gamme = { marque: string; modeles: string[]; moteurs: string[] };
const GAMMES: Array<Gamme & { type: TypeMoteur }> = [
  { type: "puretech_atmo_10", marque: "Peugeot", modeles: ["108"], moteurs: ["1.0 VTi 68", "1.0 VTi 72"] },
  { type: "puretech_atmo_10", marque: "Citroën", modeles: ["C1"], moteurs: ["1.0 VTi 68", "1.0 VTi 72"] },
  { type: "puretech_atmo_12", marque: "Peugeot", modeles: ["108", "208", "2008", "301", "308"], moteurs: ["1.2 PureTech 75", "1.2 PureTech 82"] },
  { type: "puretech_atmo_12", marque: "Citroën", modeles: ["C3", "C3 Aircross", "C4 Cactus", "C-Elysée"], moteurs: ["1.2 PureTech 75", "1.2 PureTech 82"] },
  { type: "puretech_atmo_12", marque: "DS", modeles: ["DS 3"], moteurs: ["1.2 PureTech 82"] },
  { type: "puretech_atmo_12", marque: "Opel", modeles: ["Corsa"], moteurs: ["1.2 75"] },
  { type: "puretech_turbo", marque: "Peugeot", modeles: ["208", "2008", "308", "3008", "5008", "508", "Partner", "Rifter"], moteurs: ["1.2 PureTech 100", "1.2 PureTech 110", "1.2 PureTech 130"] },
  { type: "puretech_turbo", marque: "Citroën", modeles: ["C3", "C3 Aircross", "C4", "C4 Cactus", "C5 Aircross", "Berlingo"], moteurs: ["1.2 PureTech 100", "1.2 PureTech 110", "1.2 PureTech 130"] },
  { type: "puretech_turbo", marque: "DS", modeles: ["DS 3 Crossback", "DS 4", "DS 7 Crossback"], moteurs: ["1.2 PureTech 100", "1.2 PureTech 130"] },
  { type: "puretech_turbo", marque: "Opel", modeles: ["Corsa", "Crossland", "Grandland", "Astra", "Mokka", "Combo"], moteurs: ["1.2 Turbo 100", "1.2 Turbo 110", "1.2 Turbo 130"] },
  { type: "bluehdi_dv5", marque: "Peugeot", modeles: ["208", "2008", "308", "3008", "5008", "508", "Partner", "Rifter"], moteurs: ["1.5 BlueHDi 100", "1.5 BlueHDi 130"] },
  { type: "bluehdi_dv5", marque: "Citroën", modeles: ["C3", "C3 Aircross", "C4", "C5 Aircross", "Berlingo"], moteurs: ["1.5 BlueHDi 100", "1.5 BlueHDi 130"] },
  { type: "bluehdi_dv5", marque: "DS", modeles: ["DS 3 Crossback", "DS 7 Crossback"], moteurs: ["1.5 BlueHDi 100", "1.5 BlueHDi 130"] },
  { type: "bluehdi_dv5", marque: "Opel", modeles: ["Corsa", "Crossland", "Grandland", "Astra", "Combo"], moteurs: ["1.5 Diesel 100", "1.5 Diesel 130"] },
  { type: "bluehdi_dv5", marque: "Fiat", modeles: ["Doblo"], moteurs: ["1.5 BlueHDi 100", "1.5 BlueHDi 130"] },
  { type: "bluehdi_dv6", marque: "Peugeot", modeles: ["208", "2008", "308", "3008", "Partner"], moteurs: ["1.6 BlueHDi 75", "1.6 BlueHDi 100", "1.6 BlueHDi 120"] },
  { type: "bluehdi_dv6", marque: "Citroën", modeles: ["C3", "C4", "C4 Cactus", "C4 Picasso", "Berlingo"], moteurs: ["1.6 BlueHDi 75", "1.6 BlueHDi 100", "1.6 BlueHDi 120"] },
  { type: "bluehdi_dv6", marque: "DS", modeles: ["DS 3", "DS 4", "DS 5"], moteurs: ["1.6 BlueHDi 100", "1.6 BlueHDi 120"] },
  { type: "bluehdi_dw10", marque: "Peugeot", modeles: ["308", "3008", "5008", "508", "Expert"], moteurs: ["2.0 BlueHDi 150", "2.0 BlueHDi 180"] },
  { type: "bluehdi_dw10", marque: "Citroën", modeles: ["C5 Aircross", "C4 Picasso", "Jumpy"], moteurs: ["2.0 BlueHDi 150", "2.0 BlueHDi 180"] },
  { type: "bluehdi_dw10", marque: "DS", modeles: ["DS 5", "DS 7 Crossback"], moteurs: ["2.0 BlueHDi 180"] },
  // EA189 (1.2 / 1.6 / 2.0 TDI, 2009-2015 environ) : la GÉNÉRATION est dans le
  // libellé, car ses successeurs (EA288) portent les mêmes cylindrées.
  { type: "vag_ea189", marque: "Volkswagen", modeles: ["Golf VI", "Passat B7", "Touran I", "Tiguan I", "Caddy III"], moteurs: ["1.6 TDI 105", "2.0 TDI 140"] },
  { type: "vag_ea189", marque: "Volkswagen", modeles: ["Polo V"], moteurs: ["1.2 TDI 75", "1.6 TDI 90", "1.6 TDI 105"] },
  { type: "vag_ea189", marque: "Audi", modeles: ["A3 8P", "A4 B8", "Q5 8R"], moteurs: ["2.0 TDI 143"] },
  { type: "vag_ea189", marque: "Audi", modeles: ["A1", "A3 8P"], moteurs: ["1.6 TDI 105"] },
  { type: "vag_ea189", marque: "Seat", modeles: ["Ibiza IV"], moteurs: ["1.2 TDI 75", "1.6 TDI 105"] },
  { type: "vag_ea189", marque: "Seat", modeles: ["Leon II"], moteurs: ["1.6 TDI 105", "2.0 TDI 140"] },
  { type: "vag_ea189", marque: "Škoda", modeles: ["Fabia II"], moteurs: ["1.2 TDI 75", "1.6 TDI 105"] },
  { type: "vag_ea189", marque: "Škoda", modeles: ["Octavia II", "Superb II", "Yeti"], moteurs: ["1.6 TDI 105", "2.0 TDI 140"] },
];

export type Moteur = { id: string; libelle: string; marque: string; modele: string; moteur: string; type: TypeMoteur };

const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const MOTEURS: Moteur[] = GAMMES.flatMap((g) =>
  g.modeles.flatMap((modele) => g.moteurs.map((moteur) => ({
    id: slug(`${g.marque} ${modele} ${moteur}`),
    libelle: `${g.marque} ${modele} ${moteur}`,
    marque: g.marque, modele, moteur, type: g.type,
  }))));

export const moteurParId = (id: string): Moteur | null => MOTEURS.find((m) => m.id === id) ?? null;

// ---------------------------------------------------------------------------
// Dates au mois (« AAAA-MM »), comparées en nombre de mois.
const mois = (s: string): number | null => {
  const m = /^(\d{4})-(\d{2})$/.exec(String(s ?? ""));
  if (!m) return null;
  const a = Number(m[1]), mm = Number(m[2]);
  if (mm < 1 || mm > 12 || a < 1990 || a > 2100) return null;
  return a * 12 + (mm - 1);
};
const libMois = (n: number) => {
  const N = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  return `${N[n % 12]} ${Math.floor(n / 12)}`;
};
const fmtKm = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " km";

/** Une fenêtre de PRODUCTION, jugée à partir de la date de 1re mise en
 *  circulation (production ≤ mise en circulation ; écart de stock ≤ 12 mois). */
export function productionDans(mec: number, debut: number, fin: number): "oui" | "non" | "a_confirmer" {
  if (mec < debut) return "non";               // produit forcément avant le début
  if (mec < debut + 12) return "a_confirmer";  // a pu être produit juste avant
  if (mec <= fin) return "oui";
  if (mec <= fin + 12) return "a_confirmer";   // a pu être produit avant la fin, immatriculé après
  return "non";
}

/** Grille AdBlue (tableau du PDF du 11/06/2025, lu sur l'image — non jugé). */
export function tauxGrilleUree(km: number): number {
  const paliers: Array<[number, number]> = [[30000, 90], [50000, 80], [80000, 70], [110000, 60], [140000, 50], [180000, 40], [210000, 30]];
  for (const [max, t] of paliers) if (km <= max) return t;
  return 0;
}

export type Entree = {
  moteur: string;            // id de MOTEURS
  mec: string;               // « AAAA-MM »
  km: number;
  defaut: IdDefaut;
  reparation?: "non" | "reseau" | "independant";
  date_reparation?: string;  // « AAAA-MM »
  aujourdhui?: string;       // « AAAA-MM-JJ » (tests) ; défaut : RELEVE_LE
};

export type Statut = "dans_les_conditions" | "hors_conditions" | "a_confirmer";
export type ResultatProgramme = {
  programme: IdProgramme;
  nom: string;
  statut: Statut;
  voie: "reparation_reseau" | "remboursement_plateforme" | null;
  prise_en_charge: string | null;
  motifs: string[];
  a_confirmer: string[];
  conditions: Array<Condition & { mention: string | null }>;
  pieces: string[];
  demarche: string[];
  sources: Source[];
  /** AdBlue : fabrication probablement hors période (MEC après août 2021). */
  probablement_hors?: boolean;
};
export type Resultat =
  | { ok: false; erreur: string }
  | {
    ok: true;
    moteur: Moteur;
    releve_le: string;
    programmes: ResultatProgramme[];
    aucun: string | null;
    mention: string;
    courrier: string | null;
  };

const avecMention = (p: Programme) => p.conditions.map((c) => ({ ...c, mention: c.verifiee ? null : MENTION_A_VERIFIER }));

function evaluerPuretech(m: Moteur, mec: number, km: number, defaut: IdDefaut, rep: Entree["reparation"], dRep: number | null, maintenant: number): ResultatProgramme | null {
  if (!m.type.startsWith("puretech")) return null;
  if (defaut !== "courroie" && defaut !== "huile") return null;
  const p = PROGRAMMES.puretech;
  const motifs: string[] = [], aConfirmer: string[] = [];
  let hors = false;
  // Fenêtre de production selon le défaut et la version.
  let fen: Array<[number, number, string]> = [];
  if (defaut === "courroie") {
    fen = m.type === "puretech_turbo"
      ? [[mois("2014-04")!, mois("2025-12")!, "1.2 PureTech turbo produits d'avril 2014 à décembre 2025"]]
      : [[mois("2012-06")!, mois("2022-06")!, "PureTech atmosphériques produits de juin 2012 à juin 2022"]];
  } else {
    if (m.type === "puretech_atmo_10") return null; // aucune condition « huile » publiée pour le 1.0
    fen = [
      [mois("2014-04")!, mois("2018-07")!, "segmentation des pistons : 1.2 PureTech avant Euro 6.2, produits d'avril 2014 à juillet 2018"],
      [mois("2018-02")!, mois("2025-12")!, "séparateur d'huile : 1.2 PureTech Euro 6.2 et au-delà, produits de février 2018 à décembre 2025"],
    ];
  }
  const verdicts = fen.map(([d, f]) => productionDans(mec, d, f));
  if (verdicts.every((v) => v === "non")) {
    hors = true;
    motifs.push(`Date de production hors de la période publiée (${fen.map((x) => x[2]).join(" ; ")}).`);
  } else if (!verdicts.includes("oui")) {
    aConfirmer.push(`Date de production à confirmer avec le VIN (${fen.map((x) => x[2]).join(" ; ")}).`);
  }
  // Âge et kilométrage au moment de l'incident.
  const tIncident = dRep ?? maintenant;
  const age = tIncident - mec;
  if (age > 120) { hors = true; motifs.push(`Plus de 10 ans entre la 1re mise en circulation et l'incident (limite publiée : 10 ans ou 180 000 km).`); }
  if (km > 180000) { hors = true; motifs.push(`Plus de 180 000 km (limite publiée : 10 ans ou 180 000 km).`); }
  if (rep === "independant") { hors = true; motifs.push("Réparation faite hors du réseau agréé : les conditions publiées exigent diagnostic et réparation dans le réseau agréé Stellantis."); }
  let voie: ResultatProgramme["voie"] = null;
  if (rep === "reseau" && dRep != null) {
    if (dRep < mois("2022-01")!) { hors = true; motifs.push("Réparation antérieure au 01/01/2022 : hors de la période de remboursement publiée (01/01/2022 – 31/12/2024)."); }
    else if (dRep <= mois("2024-12")!) voie = "remboursement_plateforme";
    else voie = "reparation_reseau";
  } else if (rep !== "independant") voie = "reparation_reseau";
  aConfirmer.push("Entretien fait selon le plan constructeur, 3 mois (ou 3 000 km) de retard au plus ; 3 dernières factures ou carnet tamponné.");
  const statut: Statut = hors ? "hors_conditions" : aConfirmer.length > 1 ? "a_confirmer" : "dans_les_conditions";
  return {
    programme: "puretech", nom: p.nom, statut, voie: hors ? null : voie,
    prise_en_charge: hors ? null : "100 % des coûts, pièces et main-d'œuvre, sous conditions",
    motifs, a_confirmer: aConfirmer, conditions: avecMention(p), pieces: p.pieces, demarche: p.demarche, sources: p.sources,
  };
}

function evaluerUree(m: Moteur, mec: number, km: number, defaut: IdDefaut, rep: Entree["reparation"], dRep: number | null, maintenant: number): ResultatProgramme | null {
  if (!m.type.startsWith("bluehdi")) return null;
  if (defaut !== "adblue") return null;
  const p = PROGRAMMES.adblue;
  const motifs: string[] = [], aConfirmer: string[] = [];
  let hors = false;
  const prod = productionDans(mec, mois("2014-01")!, mois("2020-08")!);
  // Décision d'Utku (3 déc. 2026) : une 1re mise en circulation APRÈS août
  // 2021 rend la fabrication PROBABLEMENT hors période — mais seul le VIN
  // tranche (un véhicule de stock peut être immatriculé tard). On ne dit donc
  // pas « hors conditions » : on le dit probable, sans annoncer de prise en
  // charge ni proposer de courrier. Avant janvier 2014, en revanche, la
  // fabrication est forcément antérieure : hors période, sans réserve.
  let probableHors = false;
  if (prod === "non" && mec > mois("2021-08")!) {
    probableHors = true;
    aConfirmer.push("Date de fabrication probablement hors de la période publiée (janvier 2014 – août 2020), à confirmer avec le VIN.");
  } else if (prod === "non") { hors = true; motifs.push("Date de fabrication hors de la période publiée (janvier 2014 – août 2020)."); }
  else if (prod === "a_confirmer") aConfirmer.push("Date de fabrication à confirmer avec le VIN (période publiée : janvier 2014 – août 2020).");
  const tIncident = dRep ?? maintenant;
  const ageMois = tIncident - mec;
  let prise: string | null = null;
  if (ageMois < 60 && km <= 150000) prise = "100 % du prix des pièces, plus 30 € de main-d'œuvre";
  else {
    const t = tauxGrilleUree(km);
    if (t === 0) { hors = true; motifs.push(`Au-delà de 210 000 km, la grille publiée couvre 0 % des pièces (${MENTION_A_VERIFIER}).`); }
    else prise = `${t} % du prix des pièces selon la grille kilométrique (${MENTION_A_VERIFIER}), plus 30 € de main-d'œuvre`;
    if (ageMois > 96) aConfirmer.push(`Plus de 8 ans depuis la mise en circulation : la couverture s'arrête 8 ans après la date de fabrication (${MENTION_A_VERIFIER}).`);
  }
  if (rep === "independant") { hors = true; motifs.push("Réparation faite hors du réseau agréé : la couverture publiée vise les véhicules réparés dans le réseau agréé."); }
  let voie: ResultatProgramme["voie"] = null;
  if (rep === "reseau" && dRep != null) {
    if (dRep < mois("2021-01")!) { hors = true; motifs.push("Réparation antérieure au 1er janvier 2021 : hors du rattrapage publié."); }
    else { voie = "remboursement_plateforme"; aConfirmer.push("Rattrapage réservé aux clients ayant déjà reçu une participation lors de la réparation."); }
  } else if (rep !== "independant") voie = "reparation_reseau";
  const statut: Statut = hors ? "hors_conditions" : aConfirmer.length ? "a_confirmer" : "dans_les_conditions";
  return {
    programme: "adblue", nom: p.nom, statut, voie: hors || probableHors ? null : voie,
    prise_en_charge: hors || probableHors ? null : prise,
    ...(probableHors ? { probablement_hors: true } : {}),
    motifs, a_confirmer: aConfirmer, conditions: avecMention(p), pieces: p.pieces, demarche: p.demarche, sources: p.sources,
  };
}

function evaluerBluehdi(m: Moteur, mec: number, km: number, defaut: IdDefaut, rep: Entree["reparation"], dRep: number | null, maintenant: number): ResultatProgramme | null {
  if (m.type !== "bluehdi_dv5") return null;
  if (defaut !== "chaine") return null;
  const p = PROGRAMMES.bluehdi;
  const motifs: string[] = [], aConfirmer: string[] = [];
  let hors = false;
  const prod = productionDans(mec, mois("2017-10")!, mois("2023-01")!);
  if (prod === "non") { hors = true; motifs.push("Date de production hors de la période publiée (octobre 2017 – janvier 2023)."); }
  else if (prod === "a_confirmer") aConfirmer.push("Date de production à confirmer avec le VIN (période publiée : octobre 2017 – janvier 2023).");
  const tIncident = dRep ?? maintenant;
  if (tIncident - mec > 120) { hors = true; motifs.push("Plus de 10 ans entre la 1re mise en circulation et l'incident (limite publiée : 10 ans ou 240 000 km)."); }
  if (km > 240000) { hors = true; motifs.push("Plus de 240 000 km (limite publiée : 10 ans ou 240 000 km)."); }
  if (rep === "independant") { hors = true; motifs.push("Réparation faite hors du réseau agréé : les conditions publiées exigent diagnostic et réparation par un concessionnaire agréé Stellantis."); }
  let voie: ResultatProgramme["voie"] = null;
  if (rep === "reseau" && dRep != null) {
    if (dRep < mois("2023-01")!) { hors = true; motifs.push("Réparation antérieure au 01/01/2023 : hors de la période de remboursement publiée (01/01/2023 – 30/06/2025)."); }
    else if (dRep <= mois("2025-06")!) voie = "remboursement_plateforme";
    else voie = "reparation_reseau";
  } else if (rep !== "independant") voie = "reparation_reseau";
  aConfirmer.push("Entretien fait selon le plan constructeur, 3 mois (ou 3 000 km) de retard au plus ; 3 dernières factures ou carnet tamponné.");
  const statut: Statut = hors ? "hors_conditions" : aConfirmer.length > 1 ? "a_confirmer" : "dans_les_conditions";
  return {
    programme: "bluehdi", nom: p.nom, statut, voie: hors ? null : voie,
    prise_en_charge: hors ? null : "100 % des coûts, pièces et main-d'œuvre, sous conditions",
    motifs, a_confirmer: aConfirmer, conditions: avecMention(p), pieces: p.pieces, demarche: p.demarche, sources: p.sources,
  };
}

function evaluerEa189(m: Moteur, mec: number, km: number, defaut: IdDefaut, rep: Entree["reparation"]): ResultatProgramme | null {
  if (m.type !== "vag_ea189") return null;
  if (defaut !== "egr") return null;
  const p = PROGRAMMES.ea189;
  const motifs: string[] = [], aConfirmer: string[] = [];
  let hors = false;
  // La couverture court 24 mois À PARTIR DE LA MISE À JOUR : le formulaire ne
  // connaît pas cette date, elle est donc toujours une réserve, en tête.
  // Décision d'Utku (3 déc. 2026) : la plupart des mises à jour datent de
  // 2016-2018. Mise en circulation avant 2019 ⇒ la couverture de 24 mois a de
  // fortes chances d'être échue : on le dit, sans promesse dans un sens ni
  // dans l'autre — seule la date de la mise à jour tranche.
  aConfirmer.push(mec < mois("2019-01")!
    ? "Mise à jour EA189 probablement faite il y a plus de 24 mois : la mesure a de fortes chances d'être échue, demandez sa date (facture ou carnet)."
    : "Mise à jour EA189 (action de service 23R6) faite il y a moins de 24 mois : demandez sa date (facture ou carnet). Au-delà, la mesure ne s'applique plus.");
  if (km >= 250000) aConfirmer.push("Moins de 250 000 km au moment de la mise à jour (le kilométrage actuel dépasse 250 000 km).");
  if (rep === "independant") { hors = true; motifs.push("Réparation faite hors du réseau : la mesure se réclame et s'exécute uniquement chez un prestataire de service agréé."); }
  aConfirmer.push("Entretien fait selon les échéances prévues par le constructeur.");
  return {
    programme: "ea189", nom: p.nom, statut: hors ? "hors_conditions" : "a_confirmer", voie: hors ? null : "reparation_reseau",
    prise_en_charge: hors ? null : "réparation des 11 composants couverts (matériaux et travail), sous conditions",
    motifs, a_confirmer: aConfirmer, conditions: avecMention(p), pieces: p.pieces, demarche: p.demarche, sources: p.sources,
  };
}

/** Le courrier : déterministe, factuel, sans argument juridique. */
export function courrier(m: Moteur, e: Entree, r: ResultatProgramme): string {
  const dMec = mois(e.mec)!;
  const lignes = [
    `Objet : demande de prise en charge — ${r.nom}`,
    "",
    "Madame, Monsieur,",
    "",
    `Je suis propriétaire d'un véhicule ${m.libelle}, mis en circulation en ${libMois(dMec)}, affichant ${fmtKm(e.km)}.`,
    `Numéro de série (VIN) : [à compléter]. Immatriculation : [à compléter].`,
    "",
    `Le véhicule présente le problème suivant : ${DEFAUTS.find((d) => d.id === e.defaut)?.libelle.toLowerCase()}.`,
    `${r.sources[0] ? `Selon vos conditions publiées (${r.sources[0].titre}, ${r.sources[0].date.split("-").reverse().join("/")}),` : "Selon vos conditions publiées,"} ce problème fait l'objet d'une prise en charge : ${r.prise_en_charge ?? "à préciser"}.`,
    "",
    "Je vous remercie d'examiner ma demande et de me confirmer la prise en charge applicable à mon véhicule.",
    "Je tiens à votre disposition la carte grise, les justificatifs d'entretien et, le cas échéant, la facture de réparation.",
    "",
    "Veuillez agréer, Madame, Monsieur, mes salutations distinguées.",
    "",
    "[Nom, prénom]",
    "[Date]",
  ];
  return lignes.join("\n");
}

export function evaluer(e: Entree): Resultat {
  const m = moteurParId(e.moteur);
  if (!m) return { ok: false, erreur: "moteur_inconnu" };
  const mec = mois(e.mec);
  if (mec == null) return { ok: false, erreur: "date_invalide" };
  const km = Number(e.km);
  if (!Number.isFinite(km) || km < 0 || km > 1_000_000) return { ok: false, erreur: "km_invalide" };
  if (!DEFAUTS.some((d) => d.id === e.defaut)) return { ok: false, erreur: "defaut_inconnu" };
  const maintenant = mois((e.aujourdhui ?? RELEVE_LE).slice(0, 7))!;
  if (mec > maintenant) return { ok: false, erreur: "date_future" };
  const dRep = e.date_reparation ? mois(e.date_reparation) : null;
  if (e.date_reparation && (dRep == null || dRep < mec || dRep > maintenant)) return { ok: false, erreur: "date_reparation_invalide" };
  const progs = [
    evaluerPuretech(m, mec, km, e.defaut, e.reparation, dRep, maintenant),
    evaluerUree(m, mec, km, e.defaut, e.reparation, dRep, maintenant),
    evaluerBluehdi(m, mec, km, e.defaut, e.reparation, dRep, maintenant),
    evaluerEa189(m, mec, km, e.defaut, e.reparation),
  ].filter((x): x is ResultatProgramme => x !== null);
  const dateFr = RELEVE_LE.split("-").reverse().join("/");
  const aucun = progs.length === 0
    ? `Aucun programme publié connu de notre base au ${dateFr} pour ce moteur et ce problème. Cela ne veut pas dire qu'il n'existe aucun recours : seulement que nous ne connaissons pas de programme constructeur publié qui le couvre.`
    : null;
  const applicable = progs.find((p) => p.statut !== "hors_conditions" && !p.probablement_hors);
  return {
    ok: true, moteur: m, releve_le: RELEVE_LE, programmes: progs, aucun,
    mention: MENTION_INFORMATION,
    courrier: applicable ? courrier(m, e, applicable) : null,
  };
}

/** Programmes qui peuvent concerner un moteur, tous défauts confondus. */
export function programmesDuMoteur(moteurId: string): Programme[] {
  const m = moteurParId(moteurId);
  if (!m) return [];
  const ids: IdProgramme[] = m.type.startsWith("puretech") ? ["puretech"]
    : m.type === "bluehdi_dv5" ? ["adblue", "bluehdi"]
    : m.type.startsWith("bluehdi") ? ["adblue"]
    : m.type === "vag_ea189" ? ["ea189"] : [];
  return ids.map((i) => PROGRAMMES[i]);
}

/** Texte stable décrivant les programmes d'un moteur : s'il change, les
 *  abonnés à l'alerte de ce moteur sont prévenus (le cron en garde
 *  l'empreinte). Un simple changement de libellé de condition compte : on
 *  préfère un e-mail de trop qu'une modification tue. */
export function signatureProgrammes(moteurId: string): string {
  return programmesDuMoteur(moteurId)
    .map((p) => [p.id, p.nom, ...p.sources.map((s) => `${s.url}@${s.date}`), ...p.conditions.map((c) => `${c.id}:${c.texte}`)].join("|"))
    .join("\n");
}
