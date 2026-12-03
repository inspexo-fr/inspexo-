// Notifications email (Resend) — alerte exploitant et envoi de verdict.
// Si RESEND_API_KEY est absente, rien n'est envoyé et un event le trace :
// aucune erreur n'est propagée à l'utilisateur final.

import { piedIdentiteVendeur } from "./identite.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? null;
const UNSUB_SECRET = Deno.env.get("UNSUB_SECRET") ?? null;
const SUPABASE_URL_PUB = Deno.env.get("SUPABASE_URL") ?? "";
const FROM = "Inspexo <contact@inspexo.io>";
const ADMIN_EMAIL = "contact@inspexo.io";
// Décision d'Utku (3 déc. 2026) : les messages D'EXPLOITATION (bilan, alertes
// [URGENT], service indisponible, versement à régulariser, rapport non remis)
// partent DIRECTEMENT vers la boîte de l'exploitant, sans le transfert
// ImprovMX — deux messages s'y sont perdus (28/11, 01/12) alors que Resend les
// donnait livrés. L'adresse est un secret posé par Utku (jamais dans le code) ;
// absente ou invalide, on retombe sur contact@inspexo.io : une alerte mal
// routée vaut mieux qu'une alerte qui ne part pas. L'expéditeur diffère du
// destinataire (alertes@ ≠ boîte de l'exploitant).
const FROM_ALERTES = "Inspexo alertes <alertes@inspexo.io>";
const ADMIN_ALERT_EMAIL = (() => {
  const v = (Deno.env.get("ADMIN_ALERT_EMAIL") ?? "").trim();
  return /^[^\s@<>"]{1,64}@[^\s@<>"]{1,185}\.[a-z]{2,24}$/i.test(v) ? v : null;
})();
const destinataireExploitant = () => ADMIN_ALERT_EMAIL ?? ADMIN_EMAIL;

async function sendMail(
  to: string,
  subject: string,
  html: string,
  headers?: Record<string, string>,
): Promise<boolean> {
  return (await sendMailDetail(to, subject, html, headers)).ok;
}

/** Message d'EXPLOITATION : boîte directe de l'exploitant, expéditeur alertes@. */
async function sendExploitant(subject: string, html: string) {
  return await sendMailDetail(destinataireExploitant(), subject, html, undefined, FROM_ALERTES);
}

/** Comme sendMail, mais rend l'IDENTIFIANT Resend du message. Ajouté le
 *  3 déc. 2026 : le bilan du 01/12 était « envoyé » (Resend avait accepté) et
 *  n'est jamais arrivé ; sans identifiant, impossible de demander à Resend ce
 *  qu'il était devenu. « Accepté » n'est pas « livré ». */
export async function sendMailDetail(
  to: string,
  subject: string,
  html: string,
  headers?: Record<string, string>,
  from: string = FROM,
): Promise<{ ok: boolean; id: string | null; erreur: string | null }> {
  if (!RESEND_API_KEY) return { ok: false, id: null, erreur: "RESEND_API_KEY absente" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({ from, to: [to], subject, html, ...(headers ? { headers } : {}) }),
    });
    if (!res.ok) {
      const corps = (await res.text()).slice(0, 200);
      console.error("resend error:", res.status, corps);
      return { ok: false, id: null, erreur: `http_${res.status}` };
    }
    const j = await res.json().catch(() => ({}));
    return { ok: true, id: typeof j?.id === "string" ? j.id : null, erreur: null };
  } catch (err) {
    console.error("resend exception:", err);
    return { ok: false, id: null, erreur: String(err).slice(0, 120) };
  }
}

/** Dernier statut de livraison d'un message Resend (« delivered », « bounced »,
 *  « delivery_delayed », « complained »…), ou null si Resend ne répond pas. */
export async function statutResend(id: string): Promise<string | null> {
  if (!RESEND_API_KEY || !id) return null;
  try {
    const res = await fetch(`https://api.resend.com/emails/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${RESEND_API_KEY}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const j = await res.json().catch(() => ({}));
    return typeof j?.last_event === "string" ? j.last_event : null;
  } catch {
    return null;
  }
}

// ---------- Désinscription en un clic (sprint 3.1) ----------
// Lien SIGNÉ (HMAC-SHA256, secret UNSUB_SECRET) vers la fonction
// `desinscription` : infalsifiable sans le secret, aucun login requis.
// En-têtes RFC 8058 (List-Unsubscribe + List-Unsubscribe-Post) sur chaque
// email d'alerte du dossier.
export async function signatureDesinscription(userId: string): Promise<string | null> {
  if (!UNSUB_SECRET) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(UNSUB_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`desinscription:${userId}`));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- Retour d'issue par lien SIGNÉ, sans compte (sprint 10) ----------
// Trois besoins, un seul secret (UNSUB_SECRET) et trois usages distincts
// préfixés, pour qu'une signature d'un usage ne vaille jamais pour un autre.

/** Empreinte d'une adresse email : sert à dédoublonner les invitations et à
 *  enregistrer une opposition, sans conserver l'adresse une seconde fois. */
export async function empreinteEmail(email: string): Promise<string | null> {
  if (!UNSUB_SECRET) return null;
  const data = new TextEncoder().encode(`email:${UNSUB_SECRET}:${email.trim().toLowerCase()}`);
  const d = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmac(message: string): Promise<string | null> {
  if (!UNSUB_SECRET) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(UNSUB_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Jeton du lien de retour d'issue : lie une analyse à UN destinataire. */
export async function signatureRetour(analysisId: string, emailHash: string): Promise<string | null> {
  return await hmac(`retour:${analysisId}:${emailHash}`);
}

/** Empreinte du jeton, seule forme stockée en base (`retours.token_hash`). */
export async function empreinteJeton(token: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`jeton:${token}`));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Signature de désinscription par EMAIL (destinataire sans compte). */
export async function signatureDesinscriptionEmail(emailHash: string): Promise<string | null> {
  return await hmac(`desinscription-email:${emailHash}`);
}

export async function lienDesinscriptionEmail(emailHash: string): Promise<string | null> {
  const t = await signatureDesinscriptionEmail(emailHash);
  return t ? `${SUPABASE_URL_PUB}/functions/v1/desinscription?e=${emailHash}&t=${t}` : null;
}

/** Invitation au retour d'issue — lien signé, aucun compte requis.
 *  Une seule invitation par dossier et par email : aucune relance n'existe
 *  dans le code, c'est une garantie, pas une politique d'envoi. */
export async function emailRetourSigne(
  to: string,
  vehicule: string,
  analysisId: string,
  token: string,
  emailHash: string,
): Promise<boolean> {
  const lienUnsub = await lienDesinscriptionEmail(emailHash);
  const lien = `https://www.inspexo.io/retour/${analysisId}?t=${token}`;
  return await sendMail(
    to,
    `Votre ${vehicule} — qu'est-ce que ça a donné ?`,
    `<p>Il y a trois semaines, vous avez analysé une ${vehicule} avec Inspexo.</p>
     <p>Trois questions, une minute, sans créer de compte : avez-vous acheté ?
     à quel prix ? et les points que nous avions signalés se sont-ils confirmés ?</p>
     <p>Vos réponses servent à mesurer — et publier — la justesse de nos analyses.
     C'est la seule fois où nous vous écrirons à ce sujet.</p>
     <p><a href="${lien}">Répondre en une minute</a></p>
     ${piedDossier(lienUnsub)}`,
    enTetesDesinscription(lienUnsub),
  );
}

/** SPRINT 23 lot 3 — Double opt-in de l'alerte « rappel sur ce modèle ».
 *  Le lien mène à une page qui demande de CONFIRMER par un bouton : un
 *  scanner de messagerie qui précharge le lien ne confirme rien. */
export async function emailConfirmationAlerteModele(
  to: string,
  vehicule: string,
  id: string,
  token: string,
): Promise<boolean> {
  const lien = `https://www.inspexo.io/alerte/confirmer?i=${id}&t=${token}`;
  return await sendMail(
    to,
    `Confirmez votre alerte rappel — ${vehicule}`,
    `<p>Vous avez demandé à être prévenu si un nouveau rappel constructeur est publié dans la base
     officielle RappelConso pour : <strong>${vehicule.replace(/[<>]/g, "")}</strong>.</p>
     <p><a href="${lien}">Confirmer l'alerte</a></p>
     <p>Sans confirmation, rien ne vous sera envoyé et cette adresse sera effacée sous 7 jours.
     Si vous n'êtes pas à l'origine de cette demande, ignorez simplement ce message.</p>
     <p style="color:#6B7280;font-size:12px">Inspexo — contact@inspexo.io</p>`,
  );
}

/** SPRINT 25 — confirmation d'une alerte « programme constructeur » sur un
 *  moteur (double opt-in, même construction que l'alerte rappel). */
export async function emailConfirmationAlerteProgramme(
  to: string,
  moteur: string,
  id: string,
  token: string,
): Promise<boolean> {
  const lien = `https://www.inspexo.io/qui-paie/confirmer?i=${id}&t=${token}`;
  return await sendMail(
    to,
    `Confirmez votre alerte — ${moteur.replace(/[<>]/g, "")}`,
    `<p>Vous avez demandé à être prévenu si un programme de prise en charge du constructeur est publié
     ou modifié pour : <strong>${moteur.replace(/[<>]/g, "")}</strong>.</p>
     <p><a href="${lien}">Confirmer l'alerte</a></p>
     <p>Sans confirmation, rien ne vous sera envoyé et cette adresse sera effacée sous 7 jours.
     Si vous n'êtes pas à l'origine de cette demande, ignorez simplement ce message.</p>
     <p style="color:#6B7280;font-size:12px">Inspexo — contact@inspexo.io</p>`,
  );
}

/** SPRINT 25 — un programme a été publié ou modifié pour un moteur suivi. */
export async function emailProgrammeModifie(
  to: string,
  moteur: string,
  moteurId: string,
  programmes: string[],
  emailHash: string,
): Promise<boolean> {
  const lienUnsub = await lienDesinscriptionEmail(emailHash);
  return await sendMail(
    to,
    `Programme constructeur mis à jour — ${moteur.replace(/[<>]/g, "")}`,
    `<p>Les programmes de prise en charge publiés que nous connaissons pour <strong>${moteur.replace(/[<>]/g, "")}</strong> ont changé :</p>
     <ul>${programmes.slice(0, 5).map((t) => `<li>${t.replace(/[<>]/g, "")}</li>`).join("")}</ul>
     <p><a href="https://www.inspexo.io/qui-paie?moteur=${encodeURIComponent(moteurId)}">Revoir les conditions et les sources</a>.
     Information, pas un conseil juridique.</p>
     <p style="color:#6B7280;font-size:12px">Vous recevez cet email parce que vous avez confirmé cette alerte.
     ${lienUnsub ? `<a href="${lienUnsub}">Vous désinscrire en un clic</a>, ou ` : ""}répondez « STOP » à ce message.</p>`,
    enTetesDesinscription(lienUnsub),
  );
}

/** Nouveau rappel publié sur un modèle suivi SANS compte (alerte confirmée). */
export async function emailRappelModele(
  to: string,
  vehicule: string,
  titres: string[],
  analysisId: string | null,
  emailHash: string,
  essai = false,
): Promise<boolean> {
  const lienUnsub = await lienDesinscriptionEmail(emailHash);
  const lienAnalyse = analysisId ? `<a href="https://www.inspexo.io/a/${analysisId}">Revoir l'analyse et le bloc rappels</a> — ` : "";
  return await sendMail(
    to,
    `${essai ? "[ESSAI] " : ""}Nouveau rappel constructeur — ${vehicule}`,
    `${essai ? "<p><strong>Message d'essai</strong> : aucun nouveau rappel n'a été publié, ce message sert à vérifier l'envoi et le lien de désinscription.</p>" : ""}<p>Un rappel constructeur vient d'être publié dans la base officielle RappelConso pour le modèle
     que vous avez demandé à suivre (${vehicule.replace(/[<>]/g, "")}) :</p>
     <ul>${titres.slice(0, 5).map((t) => `<li>${t.replace(/[<>]/g, "")}</li>`).join("")}</ul>
     <p>${lienAnalyse}seul le numéro de série (VIN), auprès du réseau du constructeur, dit si un véhicule précis est concerné.</p>
     <p style="color:#6B7280;font-size:12px">Vous recevez cet email parce que vous avez confirmé une alerte rappel sur ce modèle.
     ${lienUnsub ? `<a href="${lienUnsub}">Vous désinscrire en un clic</a>, ou ` : ""}répondez « STOP » à ce message.</p>`,
    enTetesDesinscription(lienUnsub),
  );
}

async function lienDesinscription(userId: string): Promise<string | null> {
  const t = await signatureDesinscription(userId);
  return t ? `${SUPABASE_URL_PUB}/functions/v1/desinscription?u=${userId}&t=${t}` : null;
}

function enTetesDesinscription(lien: string | null): Record<string, string> | undefined {
  if (!lien) return undefined;
  return {
    "List-Unsubscribe": `<${lien}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

/** Alerte exploitant « service IA indisponible », au plus une par heure. */
// deno-lint-ignore no-explicit-any
export async function alerteServiceIndisponible(admin: any, detail: string): Promise<void> {
  try {
    const { count } = await admin
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("name", "alerte_service_envoyee")
      .gte("created_at", new Date(Date.now() - 3600 * 1000).toISOString());
    if ((count ?? 0) > 0) return; // déjà alerté dans l'heure

    const { count: enAttente } = await admin
      .from("pending_analyses")
      .select("id", { count: "exact", head: true })
      .eq("statut", "en_attente");

    const envoye = (await sendExploitant(
      "Inspexo — service d'analyse indisponible",
      `<p>Les appels à l'API Anthropic échouent.</p>
       <p><strong>Détail renvoyé par l'API :</strong><br><code>${detail.replace(/[<>]/g, "").slice(0, 400)}</code></p>
       <p><strong>Demandes en attente :</strong> ${enAttente ?? 0}</p>
       <p>Les demandes en attente seront rejouées automatiquement dès le rétablissement du service.</p>`,
    )).ok;
    await admin.from("events").insert({
      name: envoye ? "alerte_service_envoyee" : "alerte_service_non_envoyee",
      props_json: { detail: detail.slice(0, 300), en_attente: enAttente ?? 0 },
    });
  } catch (err) {
    console.error("alerteServiceIndisponible:", err);
  }
}

// Pied commun des emails d'alerte du dossier d'achat : désinscription en UN
// clic (lien signé, sans login) + gestion fine depuis le dossier.
function piedDossier(lienUnsub: string | null): string {
  const unClic = lienUnsub
    ? `<a href="${lienUnsub}">vous désinscrire de toutes les alertes en un clic</a> ou `
    : "";
  return `<p style="color:#6B7280;font-size:12px">Vous recevez cet email parce que cette annonce est suivie dans votre
   <a href="https://www.inspexo.io/dossier">dossier d'achat Inspexo</a>. Vous pouvez ${unClic}gérer
   chaque alerte depuis votre dossier, ou répondre « STOP » à ce message.</p>`;
}

/** Annonce suivie revenue à un autre prix / contenu : alerte aux acheteurs
 *  dont le dossier contient une analyse de la même URL (1 par 24 h chacun). */
// deno-lint-ignore no-explicit-any
export async function alerteAnnonceModifiee(admin: any, p: {
  sourceUrl: string;
  analysisId: string;
  verdict: string;
  score: number;
  label: string;
  marque?: string | null;
  modele?: string | null;
  changements: string[];
}): Promise<void> {
  try {
    const { data: anciennes } = await admin
      .from("analyses")
      .select("id, marque, modele")
      .eq("source_url", p.sourceUrl)
      .eq("is_eval", false)
      .neq("id", p.analysisId)
      .limit(20);
    // Concordance : la nouvelle analyse doit décrire le MÊME véhicule que
    // celle que l'acheteur suit (même marque/modèle identifiés) — un texte
    // fabriqué sur la même URL mais pour un autre véhicule n'alerte personne.
    const normalise = (s: unknown) =>
      String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
    // deno-lint-ignore no-explicit-any
    const ids = ((anciennes ?? []) as any[])
      .filter((a) =>
        normalise(a.marque) === normalise(p.marque) &&
        normalise(a.modele) === normalise(p.modele)
      )
      .map((a) => a.id);
    if (ids.length === 0) return;
    const { data: suivis } = await admin
      .from("dossier")
      .select("user_id")
      .in("analysis_id", ids)
      .eq("alertes", true);
    // deno-lint-ignore no-explicit-any
    const users = [...new Set(((suivis ?? []) as any[]).map((s) => s.user_id))];
    const libelle = p.verdict === "vert" ? "Feu vert" : p.verdict === "orange" ? "Prudence" : "Signaux rouges";
    for (const uid of users.slice(0, 20)) {
      const { count } = await admin
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("name", "alerte_annonce_modifiee")
        .contains("props_json", { user_id: uid, source_url: p.sourceUrl.slice(0, 300) })
        .gte("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString());
      if ((count ?? 0) > 0) continue;
      const { data: userData } = await admin.auth.admin.getUserById(uid);
      const email: string | undefined = userData?.user?.email;
      if (!email) continue;
      const lienUnsub = await lienDesinscription(uid);
      const envoye = await sendMail(
        email,
        `Annonce modifiée — ${p.label}`,
        `<p>Une annonce suivie dans votre dossier d'achat vient d'être réanalysée : elle a changé depuis votre analyse.</p>
         ${p.changements.length ? `<p><strong>Changements :</strong> ${p.changements.map((c) => c.replace(/[<>]/g, "")).join(" · ")}</p>` : ""}
         <p style="font-size:18px"><strong>${libelle} — ${p.score}/100</strong><br>${p.label.replace(/[<>]/g, "")}</p>
         <p><a href="https://www.inspexo.io/a/${p.analysisId}">Voir le nouveau verdict</a></p>
         ${piedDossier(lienUnsub)}`,
        enTetesDesinscription(lienUnsub),
      );
      await admin.from("events").insert({
        name: "alerte_annonce_modifiee",
        analysis_id: p.analysisId,
        props_json: { user_id: uid, source_url: p.sourceUrl.slice(0, 300), envoye },
      });
    }
  } catch (err) {
    console.error("alerteAnnonceModifiee:", err);
  }
}

/** Nouveau rappel constructeur publié sur un modèle suivi. */
export async function emailNouveauRappel(
  to: string,
  analysisId: string,
  vehicule: string,
  titres: string[],
  userId: string,
  achete = false,
): Promise<boolean> {
  const lienUnsub = await lienDesinscription(userId);
  // SPRINT 23 lot 3 : après l'achat, le message parle du véhicule de
  // l'acheteur et de ce qu'il doit faire, pas d'un modèle « suivi ».
  const intro = achete
    ? `Un rappel constructeur vient d'être publié dans la base officielle RappelConso pour le modèle du véhicule que vous avez acheté :`
    : `Un rappel constructeur vient d'être publié dans la base officielle RappelConso pour un modèle suivi dans votre dossier d'achat :`;
  const suite = achete
    ? `Contactez le réseau du constructeur avec le numéro de série (VIN) inscrit sur votre carte grise : lui seul peut dire si votre véhicule est concerné.`
    : `Confirmez toujours avec le VIN auprès du constructeur.`;
  return await sendMail(
    to,
    `Nouveau rappel constructeur — ${vehicule}`,
    `<p>${intro}</p>
     <ul>${titres.slice(0, 5).map((t) => `<li>${t.replace(/[<>]/g, "")}</li>`).join("")}</ul>
     <p><a href="https://www.inspexo.io/a/${analysisId}">Revoir l'analyse et le bloc rappels</a> — ${suite}</p>
     ${piedDossier(lienUnsub)}`,
    enTetesDesinscription(lienUnsub),
  );
}

/** SPRINT 24 lot 2 — Fin de prise en charge constructeur sur un véhicule
 *  ACHETÉ : 6 mois puis 1 mois avant la date de fin calculée. */
export async function emailFinPriseEnCharge(
  to: string,
  analysisId: string,
  vehicule: string,
  programme: { titre: string; fin: string; km_max: number | null; entretien_exige: string | null },
  palier: "6_mois" | "1_mois",
  userId: string,
): Promise<boolean> {
  const lienUnsub = await lienDesinscription(userId);
  const fin = programme.fin.split("-").reverse().join("/");
  const delai = palier === "6_mois" ? "dans moins de 6 mois" : "dans moins d'un mois";
  return await sendMail(
    to,
    `Fin de prise en charge ${delai} — ${vehicule}`,
    `<p>La prise en charge « ${programme.titre.replace(/[<>]/g, "")} » publiée pour le moteur de votre ${vehicule.replace(/[<>]/g, "")}
     prend fin ${delai}, le <strong>${fin}</strong>${programme.km_max ? ` (ou à ${programme.km_max.toLocaleString("fr-FR")} km, au premier terme atteint)` : ""}.</p>
     <p>Si un symptôme couvert apparaît, faites-le constater par le réseau du constructeur avant cette date${programme.entretien_exige ? `, avec ${programme.entretien_exige.replace(/[<>]/g, "")}` : ""}.
     Seul le réseau, avec le numéro de série (VIN), confirme l'éligibilité de votre véhicule.</p>
     <p><a href="https://www.inspexo.io/a/${analysisId}">Revoir le dossier et la facture à prévoir</a></p>
     ${piedDossier(lienUnsub)}`,
    enTetesDesinscription(lienUnsub),
  );
}

// RETIRÉ au sprint 10 : `emailRetourIssue` (J+30 après « acheté ») faisait
// doublon avec l'invitation signée J+21, qui couvre toutes les sources et ne
// se répète jamais. Deux emails pour le même véhicule contrediraient la règle
// « une seule invitation par dossier et par email ».

/** Confirmation d'achat du Pass (sprint 7) — email transactionnel. */
export async function emailPassActif(
  to: string,
  fin: Date,
  mode: "precommande" | "vente",
): Promise<boolean> {
  const finFr = fin.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  return await sendMail(
    to,
    "Votre Pass achat Inspexo est actif",
    `<p>Merci — votre Pass achat${mode === "precommande" ? " (précommande)" : ""} est actif
     jusqu'au <strong>${finFr}</strong> : analyses illimitées, visite guidée complète,
     négociation détaillée, lecture du PV de contrôle technique et kit signature.</p>
     <p>Pour en profiter, connectez-vous avec <strong>cette adresse email</strong> (lien
     magique, sans mot de passe) :</p>
     <p><a href="https://www.inspexo.io/dossier">Ouvrir mon dossier d'achat</a></p>
     <p style="color:#6B7280;font-size:12px">Reçu et conditions disponibles dans l'email Stripe séparé.
     Droit de rétractation : voir les <a href="https://www.inspexo.io/cgv-pass">CGV du Pass</a>.
     Aucune reconduction automatique : le Pass s'arrête seul au bout de 30 jours.<br>
     Vous recevez cet email parce que vous venez d'acheter un Pass. Pour toute question, répondez à ce message.</p>
     ${piedIdentiteVendeur()}`,
    { "List-Unsubscribe": "<mailto:contact@inspexo.io?subject=STOP>" },
  );
}

/** Confirmation de remboursement du Pass (sprint 7). */
export async function emailPassRembourse(to: string, montantCents: number): Promise<boolean> {
  const montant = (montantCents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 });
  return await sendMail(
    to,
    "Votre Pass achat Inspexo a été remboursé",
    `<p>Votre Pass achat a été remboursé (${montant} €). Le remboursement apparaît sous
     5 à 10 jours ouvrés sur le moyen de paiement utilisé, selon votre banque.</p>
     <p>L'accès aux fonctions du Pass est désactivé. Les analyses gratuites restent, elles,
     toujours disponibles.</p>
     <p style="color:#6B7280;font-size:12px">Pour toute question, répondez à ce message.</p>
     ${piedIdentiteVendeur()}`,
    { "List-Unsubscribe": "<mailto:contact@inspexo.io?subject=STOP>" },
  );
}

// ---------- Inspection à la demande (sprint 8) ----------

const dateFr = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", {
      weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit",
      timeZone: "Europe/Paris",
    })
    : "créneau à confirmer";

/** Acheteur : sa commande d'inspection est enregistrée. */
export async function emailInspectionCommandee(
  to: string,
  vehicule: string,
  creneau: string | null,
  refNum: number | null,
): Promise<boolean> {
  return await sendMail(
    to,
    `Inspection commandée — ${vehicule}`,
    `<p>Votre inspection sur place est commandée${refNum ? ` (dossier n° INS-${String(refNum).padStart(5, "0")})` : ""}.</p>
     <p><strong>Véhicule :</strong> ${vehicule.replace(/[<>]/g, "")}<br>
     <strong>Créneau souhaité :</strong> ${dateFr(creneau)}</p>
     <p>Un inspecteur indépendant de votre secteur va confirmer la mission. Vous recevrez son nom
     et son téléphone dès qu'il aura accepté, puis le rapport photo dans votre
     <a href="https://www.inspexo.io/dossier">dossier d'achat</a>.</p>
     <p style="color:#6B7280;font-size:12px">L'inspecteur est payé par vous, jamais par le vendeur :
     il a signé une charte d'indépendance.</p>
     ${piedIdentiteVendeur()}`,
    { "List-Unsubscribe": "<mailto:contact@inspexo.io?subject=STOP>" },
  );
}

/** Inspecteur : une mission est disponible dans sa zone. */
export async function emailNouvelleMission(
  to: string,
  vehicule: string,
  departement: string,
  creneau: string | null,
): Promise<boolean> {
  return await sendMail(
    to,
    `Nouvelle mission d'inspection (${departement}) — ${vehicule}`,
    `<p>Une inspection vient d'être payée dans votre secteur (département ${departement}).</p>
     <p><strong>Véhicule :</strong> ${vehicule.replace(/[<>]/g, "")}<br>
     <strong>Créneau souhaité :</strong> ${dateFr(creneau)}</p>
     <p>La première acceptation emporte la mission. L'adresse et le téléphone du vendeur
     s'affichent une fois que vous avez accepté.</p>
     <p><a href="https://www.inspexo.io/inspecteur">Voir la mission</a></p>
     <p style="color:#6B7280;font-size:12px">Vous recevez cet email parce que vous êtes inspecteur
     validé sur ce département. Pour ne plus être sollicité, répondez « STOP ».</p>`,
    { "List-Unsubscribe": "<mailto:contact@inspexo.io?subject=STOP>" },
  );
}

/** Acheteur : un inspecteur a accepté sa mission. */
export async function emailInspectionAcceptee(
  to: string,
  vehicule: string,
  inspecteur: string,
  telephone: string | null,
  creneau: string | null,
): Promise<boolean> {
  return await sendMail(
    to,
    `Inspecteur confirmé — ${vehicule}`,
    `<p><strong>${inspecteur.replace(/[<>]/g, "")}</strong> prend en charge l'inspection de votre
     ${vehicule.replace(/[<>]/g, "")}.</p>
     <p><strong>Créneau :</strong> ${dateFr(creneau)}${telephone ? `<br><strong>Téléphone :</strong> ${telephone.replace(/[<>]/g, "")}` : ""}</p>
     <p>Prévenez le vendeur de sa venue. Le rapport arrivera dans votre
     <a href="https://www.inspexo.io/dossier">dossier d'achat</a>.</p>
     <p style="color:#6B7280;font-size:12px">Inspecteur indépendant, payé par vous et jamais par le vendeur.</p>`,
    { "List-Unsubscribe": "<mailto:contact@inspexo.io?subject=STOP>" },
  );
}

/** Acheteur : son rapport d'inspection est disponible. */
export async function emailRapportPret(
  to: string,
  vehicule: string,
  analysisId: string,
  decision: string,
): Promise<boolean> {
  const libelle = decision === "acheter"
    ? "Rien de bloquant constaté"
    : decision === "ne_pas_acheter"
    ? "L'inspecteur déconseille l'achat"
    : "À négocier avant d'acheter";
  const couleur = decision === "acheter" ? "#16A34A" : decision === "ne_pas_acheter" ? "#DC2626" : "#D97706";
  return await sendMail(
    to,
    `Rapport d'inspection prêt — ${vehicule}`,
    `<p>L'inspection de votre ${vehicule.replace(/[<>]/g, "")} est terminée.</p>
     <p style="font-size:18px"><strong style="color:${couleur}">${libelle}</strong></p>
     <p><a href="https://www.inspexo.io/a/${analysisId}">Lire le rapport et voir les photos</a></p>
     <p style="color:#6B7280;font-size:12px">Les photos du rapport sont conservées dans votre dossier
     parce qu'elles en font partie ; elles ne sont visibles que par vous et l'inspecteur.</p>`,
    { "List-Unsubscribe": "<mailto:contact@inspexo.io?subject=STOP>" },
  );
}

/** Exploitant : un versement d'inspecteur n'est pas parti. À régulariser. */
export async function alerteVersementBloque(
  inspecteur: string,
  montantCents: number,
  raison: string,
): Promise<boolean> {
  return (await sendExploitant(
    "Inspexo — versement inspecteur à régulariser",
    `<p>Un rapport d'inspection a été remis, mais le versement n'est pas parti.</p>
     <p><strong>Inspecteur :</strong> ${inspecteur.replace(/[<>]/g, "")}<br>
     <strong>Montant dû :</strong> ${(montantCents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €<br>
     <strong>Raison :</strong> ${raison.replace(/[<>]/g, "").slice(0, 200)}</p>
     <p>L'acheteur a bien reçu son rapport. Régularisez depuis l'onglet Inspecteurs.</p>`,
  )).ok;
}

/** Alerte exploitant générique — sujet + corps déjà composés par l'appelant. */
export async function alerteExploitant(sujet: string, html: string): Promise<boolean> {
  return (await sendExploitant(sujet, html)).ok;
}

/** Comme alerteExploitant, avec l'identifiant Resend (suivi de livraison). */
export async function alerteExploitantDetail(sujet: string, html: string) {
  return await sendExploitant(sujet, html);
}

/** Acheteur : aucun inspecteur n'a confirmé, l'autorisation est relâchée.
 *  Rien n'a été débité — c'est la première chose à dire. */
export async function emailAutorisationExpiree(
  to: string,
  vehicule: string,
  analysisId: string | null,
): Promise<boolean> {
  return await sendMail(
    to,
    `Inspection non attribuée — aucun débit — ${vehicule.replace(/[<>]/g, "")}`,
    `<p><strong>Aucun inspecteur n'a pu prendre votre inspection dans les 48 heures.</strong></p>
     <p>L'autorisation de paiement a été annulée&nbsp;: <strong>vous n'avez rien été débité</strong>,
     et vous ne devez rien. Selon votre banque, l'empreinte peut rester visible un jour ou deux
     avant de disparaître.</p>
     <p>Nous constituons le réseau d'inspecteurs zone par zone. Vous pouvez retenter plus tard.</p>
     ${analysisId ? `<p><a href="https://www.inspexo.io/a/${analysisId}">Revoir votre dossier</a></p>` : ""}`,
  );
}

/** Acheteur : son inspection est annulée. Le sort de l'argent est dit en
 *  chiffres, pas en principe — c'est la question qu'il se pose. */
export async function emailInspectionAnnulee(
  to: string,
  vehicule: string,
  rembourseCents: number,
  retenueCents: number,
  motif: string,
): Promise<boolean> {
  const eur = (c: number) => `${(c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €`;
  return await sendMail(
    to,
    `Inspection annulée — ${vehicule.replace(/[<>]/g, "")}`,
    `<p>Votre inspection a été annulée.</p>
     <p>${motif.replace(/[<>]/g, "").slice(0, 300)}</p>
     ${retenueCents > 0
      ? `<p><strong>${eur(rembourseCents)} vous sont remboursés</strong> sur le moyen de paiement utilisé.
         <strong>${eur(retenueCents)}</strong> restent acquis au titre du service déjà fourni — rendez-vous
         organisé et déplacement réservé — et sont versés à l'inspecteur&nbsp;; cette somme ne revient pas
         à Inspexo.</p>`
      : `<p><strong>${eur(rembourseCents)} vous sont remboursés intégralement</strong> sur le moyen de
         paiement utilisé. Rien n'est retenu.</p>`}
     <p>Le remboursement apparaît sous 5 à 10 jours ouvrés selon votre banque.</p>`,
  );
}

/** Exploitant : un rapport n'a pas été remis dans les 24 h suivant le créneau. */
export async function alerteRapportEnRetard(
  inspectionId: string,
  refNum: number | null,
  creneau: string | null,
): Promise<boolean> {
  return (await sendExploitant(
    "Inspexo — rapport d'inspection non remis sous 24 h",
    `<p>Une inspection confirmée n'a pas de rapport plus de 24 heures après son créneau.</p>
     <p><strong>Inspection :</strong> ${inspectionId}${refNum ? ` (n° ${refNum})` : ""}<br>
     <strong>Créneau :</strong> ${creneau ?? "inconnu"}</p>
     <p>L'acheteur attend le rapport qu'il a payé. Relancez l'inspecteur depuis l'onglet Inspecteurs.</p>`,
  )).ok;
}

/** Inspecteur : sa candidature est validée (ou refusée). */
export async function emailInspecteurDecision(
  to: string,
  valide: boolean,
  motif: string | null,
): Promise<boolean> {
  return valide
    ? await sendMail(
      to,
      "Votre compte inspecteur Inspexo est validé",
      `<p>Votre candidature est validée : SIRET, assurance et charte d'indépendance vérifiés.</p>
       <p>Vous recevrez un email à chaque mission disponible dans vos départements.</p>
       <p><a href="https://www.inspexo.io/inspecteur">Ouvrir mon espace inspecteur</a></p>
       <p style="color:#6B7280;font-size:12px">Rappel : 60 % du prix payé par l'acheteur vous revient,
       versé automatiquement à la remise du rapport.</p>
       ${piedIdentiteVendeur()}`,
    )
    : await sendMail(
      to,
      "Votre candidature inspecteur Inspexo",
      `<p>Nous ne pouvons pas donner suite à votre candidature pour le moment.</p>
       ${motif ? `<p><strong>Motif :</strong> ${motif.replace(/[<>]/g, "").slice(0, 300)}</p>` : ""}
       <p>Vous pouvez compléter votre dossier et nous le soumettre à nouveau depuis
       <a href="https://www.inspexo.io/inspecteur/inscription">votre espace</a>.</p>
       ${piedIdentiteVendeur()}`,
    );
}

/** Envoi du verdict à un acheteur dont la demande était en attente. */
export async function envoyerVerdict(
  to: string,
  analysisId: string,
  verdict: string,
  score: number,
  vehicule: string,
): Promise<boolean> {
  const couleur = verdict === "vert" ? "#16A34A" : verdict === "orange" ? "#D97706" : "#DC2626";
  const libelle = verdict === "vert" ? "Feu vert" : verdict === "orange" ? "Prudence" : "Signaux rouges";
  return await sendMail(
    to,
    `Votre analyse Inspexo est prête — ${libelle} (${score}/100)`,
    `<p>Le service était momentanément indisponible lors de votre demande : votre analyse vient d'être réalisée.</p>
     <p style="font-size:18px"><strong style="color:${couleur}">${libelle} — ${score}/100</strong><br>${vehicule}</p>
     <p><a href="https://www.inspexo.io/a/${analysisId}">Voir le verdict complet</a></p>
     <p style="color:#6B7280;font-size:12px">Analyse automatique à partir du texte de l'annonce. Ne remplace pas un examen du véhicule.<br>
     Vous recevez cet email parce que vous avez demandé à être prévenu. Pour ne plus rien recevoir, répondez « STOP » à ce message.</p>`,
    { "List-Unsubscribe": "<mailto:contact@inspexo.io?subject=STOP>" },
  );
}
