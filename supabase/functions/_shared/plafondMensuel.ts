// Plafond MENSUEL des analyses gratuites (décision d'Utku, 3 déc. 2026).
//
// Le coût IA des analyses GRATUITES du public (site et extension) est cumulé
// sur le mois civil à Paris. Au-delà du plafond (10 € par défaut, réglable en
// base : `config.plafond_mensuel_gratuit_eur`), une nouvelle analyse est
// refusée avec un message clair ; une analyse resservie par le cache passe
// toujours (elle ne coûte rien). Alerte à l'exploitant à 80 %, puis à 100 %,
// une fois chacune par mois.
//
// ⚠️ Le plafond est vérifié AVANT une analyse, sur ce qui est DÉJÀ dépensé :
// des analyses déjà lancées peuvent le dépasser de leur propre coût (de
// l'ordre de 0,10 € chacune). C'est un plafond de déclenchement, pas une
// réservation.
//
// Module PUR, testé hors ligne (tests/plafond-mensuel.test.mjs).

export const PLAFOND_MENSUEL_DEFAUT_EUR = 10;
export const SEUIL_ALERTE = 0.8;
export const MESSAGE_PLAFOND = "Analyses gratuites épuisées pour ce mois, revenez le 1er.";

/** Mois civil à Paris, « AAAA-MM ». */
export function moisParis(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit" }).format(d).slice(0, 7);
}

export type Decision = { bloque: boolean; palier: 0 | 80 | 100; depense: number; plafond: number };

/** Décision pure : bloquer ? quel palier d'alerte est atteint ? Un plafond
 *  absent, nul ou invalide retombe sur le défaut — jamais « illimité » par
 *  accident de configuration. */
export function decisionPlafond(depenseEur: unknown, plafondEur: unknown): Decision {
  const p = Number(plafondEur);
  const plafond = Number.isFinite(p) && p > 0 ? p : PLAFOND_MENSUEL_DEFAUT_EUR;
  const d = Number(depenseEur);
  const depense = Number.isFinite(d) && d > 0 ? d : 0;
  const palier: 0 | 80 | 100 = depense >= plafond ? 100 : depense >= SEUIL_ALERTE * plafond ? 80 : 0;
  return { bloque: depense >= plafond, palier, depense, plafond };
}
