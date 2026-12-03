// DOUBLE PRIX DÉTERMINISTE (décision d'Utku, 3 déc. 2026).
//
// Un prix d'EN-TÊTE différent du PRIX DE VENTE écrit dans le corps de
// l'annonce est une incohérence relevée D'OFFICE par le serveur. Avant, elle
// dépendait de la lecture du modèle : sur la S7 de référence (31 990 € en
// en-tête, « PRIX DE VENTE : 33 490 € » dans le corps), le verdict valait 38
// ou 39 selon que le modèle voyait l'écart ou non.
//
//   - prix d'en-tête : une ligne qui ne porte QU'UN prix (« 31 990 € »,
//     éventuellement « Prix : 31 990 € »), parmi les 8 premières lignes non
//     vides ;
//   - prix de vente : une mention EXPLICITE « prix de vente » suivie d'un
//     montant, plus loin dans le texte ;
//   - les deux différents (à l'euro près) ⇒ incohérence. Un seul des deux
//     trouvé ⇒ rien : on n'invente pas un écart.
//   - le « montant total » (frais compris) n'est PAS un prix de vente : ce
//     n'est pas le même fait, et ce module ne le compare pas.
//
// Module PUR, testé hors ligne (tests/double-prix.test.mjs).

const MONTANT = String.raw`(\d{1,3}(?:[   .]\d{3})+|\d{3,7})(?:[,.]\d{2})?\s*(?:€|eur(?:os?)?\b)`;
const LIGNE_PRIX_SEUL = new RegExp(String.raw`^\s*(?:prix\s*(?:de\s+vente\s*)?:?\s*)?` + MONTANT + String.raw`\s*(?:ttc)?\s*$`, "i");
const PRIX_DE_VENTE = new RegExp(String.raw`prix\s+de\s+vente\s*:?\s*` + MONTANT, "i");

const versNombre = (s: string) => Number(s.replace(/[   .]/g, ""));
const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " €";

export type DoublePrix = { entete: number; vente: number; incoherence: string };

export function detecterDoublePrix(texte: string): DoublePrix | null {
  const lignes = String(texte ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let entete: number | null = null, iEntete = -1;
  for (let i = 0; i < Math.min(8, lignes.length); i++) {
    const m = LIGNE_PRIX_SEUL.exec(lignes[i]);
    if (m) { entete = versNombre(m[1]); iEntete = i; break; }
  }
  if (entete == null || !(entete > 0)) return null;
  let vente: number | null = null;
  for (let i = iEntete + 1; i < lignes.length; i++) {
    const m = PRIX_DE_VENTE.exec(lignes[i]);
    if (m) { vente = versNombre(m[1]); break; }
  }
  if (vente == null || !(vente > 0) || vente === entete) return null;
  return {
    entete, vente,
    incoherence: `L'annonce affiche ${fmt(entete)} en en-tête mais ${fmt(vente)} comme prix de vente dans le texte.`,
  };
}

/** L'incohérence du MODÈLE qui décrit le même fait (elle cite le prix
 *  d'en-tête, ou parle d'en-tête et de prix) : retirée au profit de celle du
 *  serveur, pour ne jamais compter deux fois le même écart. */
export function decritLeMemeEcart(incoherence: string, dp: DoublePrix): boolean {
  const t = String(incoherence ?? "").replace(/[  ]/g, " ");
  const citeEntete = new RegExp(String(dp.entete).replace(/\B(?=(\d{3})+(?!\d))/g, "[ .]?")).test(t);
  return citeEntete || (/en[- ]t[êe]te/i.test(t) && /prix|€/i.test(t));
}
