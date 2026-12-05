// Chiffres du test dans le bilan quotidien (demande d'Utku, 5 déc. 2026).
// Fonction PURE : reçoit les events de la journée, rend les comptes par
// source pour /qui-paie et /pro. Les essais étiquetés « test-interne » sont
// EXCLUS — ce sont nos propres passages, pas le test.
//
// /qui-paie : visites (qui_paie_vue, pages /puretech, /adblue… comprises),
//   vérifications, e-mails confirmés (double opt-in achevé), clics
//   « Recevoir mon dossier complet ».
// /pro : visites, inscriptions (lien de connexion demandé), contrôles
//   réalisés, clics « Passer en illimité ».

export const SRC_EXCLUE = "test-interne";
export const SANS_SOURCE = "(aucune)";

export const EVENTS_MESURE_TEST = [
  "qui_paie_vue", "qui_paie_verifie", "qui_paie_email_confirme", "qui_paie_clic",
  "pro_couvert_vue", "pro_couvert_lien_demande", "pro_couvert_verifie", "pro_couvert_clic",
] as const;

export type CompteQuiPaie = { visites: number; verifications: number; emails_confirmes: number; dossier_complet: number };
export type ComptePro = { visites: number; inscriptions: number; controles: number; illimite: number };
export type MesureTest = {
  qui_paie: Record<string, CompteQuiPaie>;
  pro: Record<string, ComptePro>;
  exclus_test_interne: number;
};

const videQp = (): CompteQuiPaie => ({ visites: 0, verifications: 0, emails_confirmes: 0, dossier_complet: 0 });
const videPro = (): ComptePro => ({ visites: 0, inscriptions: 0, controles: 0, illimite: 0 });

// deno-lint-ignore no-explicit-any
export function mesureTest(events: Array<{ name: string; props_json?: any }>): MesureTest {
  const m: MesureTest = { qui_paie: {}, pro: {}, exclus_test_interne: 0 };
  for (const e of events ?? []) {
    const p = e?.props_json ?? {};
    const brut = typeof p.src === "string" ? p.src.trim() : "";
    if (brut === SRC_EXCLUE) { m.exclus_test_interne += 1; continue; }
    const src = brut || SANS_SOURCE;
    const quoi = typeof p.quoi === "string" ? p.quoi : "";
    const qp = () => (m.qui_paie[src] ??= videQp());
    const pr = () => (m.pro[src] ??= videPro());
    switch (e?.name) {
      case "qui_paie_vue": qp().visites += 1; break;
      case "qui_paie_verifie": qp().verifications += 1; break;
      case "qui_paie_email_confirme": qp().emails_confirmes += 1; break;
      case "qui_paie_clic": if (quoi === "dossier_complet") qp().dossier_complet += 1; break;
      case "pro_couvert_vue": pr().visites += 1; break;
      case "pro_couvert_lien_demande": pr().inscriptions += 1; break;
      case "pro_couvert_verifie": pr().controles += 1; break;
      case "pro_couvert_clic": if (quoi === "illimite") pr().illimite += 1; break;
    }
  }
  return m;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function tableau(titre: string, colonnes: string[], lignes: Record<string, Record<string, number>>, cles: string[]): string {
  const sources = Object.keys(lignes).sort((a, b) =>
    cles.reduce((s, k) => s + lignes[b][k], 0) - cles.reduce((s, k) => s + lignes[a][k], 0) || a.localeCompare(b));
  const th = (t: string) => `<th style="padding:4px 10px 4px 0;text-align:left;font-weight:600">${t}</th>`;
  const td = (t: string | number) => `<td style="padding:4px 10px 4px 0">${t}</td>`;
  if (sources.length === 0) return `<p style="font-size:14px"><strong>${titre}</strong><br><em>aucune activité</em></p>`;
  const total: Record<string, number> = Object.fromEntries(cles.map((k) => [k, sources.reduce((s, src) => s + lignes[src][k], 0)]));
  return `<p style="font-size:14px;margin-bottom:4px"><strong>${titre}</strong></p>
<table style="border-collapse:collapse;font-size:14px">
  <tr>${th("Source")}${colonnes.map(th).join("")}</tr>
${sources.map((s) => `  <tr>${td(esc(s))}${cles.map((k) => td(lignes[s][k])).join("")}</tr>`).join("\n")}
${sources.length > 1 ? `  <tr>${td("<strong>Total</strong>")}${cles.map((k) => td(`<strong>${total[k]}</strong>`)).join("")}</tr>` : ""}
</table>`;
}

export function mesureTestHtml(m: MesureTest | null): string {
  if (!m) return `<p style="font-size:14px"><strong>Chiffres du test</strong><br><em>indisponibles (lecture des événements en échec)</em></p>`;
  return `<h3 style="font-size:15px;margin:18px 0 4px">Chiffres du test, par source</h3>
${tableau("/qui-paie", ["Visites", "Vérifications", "E-mails confirmés", "Clics « dossier complet »"], m.qui_paie, ["visites", "verifications", "emails_confirmes", "dossier_complet"])}
${tableau("/pro", ["Visites", "Inscriptions", "Contrôles", "Clics « illimité »"], m.pro, ["visites", "inscriptions", "controles", "illimite"])}
<p style="color:#6B7280;font-size:12px">Essais « ${SRC_EXCLUE} » exclus${m.exclus_test_interne > 0 ? ` (${m.exclus_test_interne} événement${m.exclus_test_interne > 1 ? "s" : ""} écarté${m.exclus_test_interne > 1 ? "s" : ""})` : ""}. Visites /qui-paie : pages /puretech, /adblue… comprises. Inscriptions /pro : lien de connexion demandé.</p>`;
}
