// SPRINT 25 — « Qui paie cette panne ? » — fonction PUBLIQUE, sans IA.
//
//   GET  ?liste=1                          → moteurs (libellés commerciaux), défauts, date du relevé
//   POST { action: "vue", src }            → mesure : une visite de la page
//   POST { action: "verifier", entree, src } → résultat (module pur quiPaie.ts) + mesure
//   POST { action: "clic", quoi, src }     → mesure : bouton test « dossier complet », copie du courrier
//   POST { action: "alerte", email, moteur, src } → double opt-in (réponse identique quelle que soit l'adresse)
//   POST { action: "confirmer", id, jeton } → appelé par le BOUTON de /qui-paie/confirmer (jamais un GET)
//
// Garde AVANT la lecture du corps : limite par IP (tentative enregistrée avant
// le comptage — anti-TOCTOU). La mesure ne garde que l'étiquette de campagne
// (format imposé) et des agrégats : aucune donnée saisie (moteur, date, km)
// n'est rattachée à une personne ; l'adresse e-mail ne vit que dans
// `alertes_programme`, jamais dans `events`.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { DEFAUTS, evaluer, MOTEURS, moteurParId, RELEVE_LE, signatureProgrammes, type Entree } from "../_shared/quiPaie.ts";
import { emailConfirmationAlerteProgramme, empreinteEmail, empreinteJeton } from "../_shared/notify.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const IP_HASH_SALT = Deno.env.get("IP_HASH_SALT");
if (!IP_HASH_SALT) throw new Error("IP_HASH_SALT manquant — configurez le secret.");

const MAX_PAR_IP = 200;        // requêtes par 24 h (vue + vérifications + clics)
const MAX_ALERTES_PAR_IP = 10; // inscriptions par 24 h
const RENVOI_MIN_MS = 10 * 60 * 1000;
const VALIDITE_JETON_MS = 7 * 24 * 3600 * 1000;
const EMAIL_RE = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,185}\.[a-z]{2,24}$/i;
const SRC_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const CLICS = new Set(["dossier_complet", "courrier_copie", "source"]);
const REPONSE_ALERTE = {
  ok: true,
  message: "Si cette adresse peut recevoir nos e-mails, un lien de confirmation vient de lui être envoyé. Rien ne sera envoyé sans confirmation.",
};

function jsonResponse(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json", ...extra } });
}
async function sha256Hex(input: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const first = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim();
  return first || req.headers.get("x-real-ip") || "unknown";
}
function egal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const srcDe = (v: unknown) => (typeof v === "string" && SRC_RE.test(v) ? v : null);

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const url = new URL(req.url);

  // Liste publique, sans lecture de base : servie et mise en cache telle quelle.
  if (req.method === "GET") {
    if (url.searchParams.get("liste") !== "1") return jsonResponse({ error: "invalid_input" }, 400);
    return jsonResponse(
      { releve_le: RELEVE_LE, moteurs: MOTEURS.map((m) => ({ id: m.id, libelle: m.libelle })), defauts: DEFAUTS },
      200, { "Cache-Control": "public, max-age=3600" },
    );
  }
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);

  try {
    const admin = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    // ---- Garde : limite par IP, AVANT de lire le corps -------------------
    const ipHash = await sha256Hex(IP_HASH_SALT + clientIp(req));
    await admin.from("events").insert({ name: "qui_paie_tentative", ip_hash: ipHash, props_json: {} });
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from("events").select("id", { count: "exact", head: true })
      .eq("name", "qui_paie_tentative").eq("ip_hash", ipHash).gte("created_at", since);
    if ((count ?? 0) > MAX_PAR_IP) return jsonResponse({ error: "rate_limited", message: "Trop de demandes aujourd'hui." }, 429);

    const body = await req.json().catch(() => null);
    const src = srcDe(body?.src);

    if (body?.action === "vue") {
      await admin.from("events").insert({ name: "qui_paie_vue", props_json: { src, page: typeof body.page === "string" ? body.page.slice(0, 20) : null } });
      return jsonResponse({ ok: true });
    }

    if (body?.action === "clic") {
      const quoi = typeof body.quoi === "string" && CLICS.has(body.quoi) ? body.quoi : null;
      if (!quoi) return jsonResponse({ error: "invalid_input" }, 400);
      await admin.from("events").insert({ name: "qui_paie_clic", props_json: { src, quoi } });
      return jsonResponse({ ok: true });
    }

    if (body?.action === "verifier") {
      const e = body.entree ?? {};
      const entree: Entree = {
        moteur: String(e.moteur ?? "").slice(0, 80),
        mec: String(e.mec ?? "").slice(0, 7),
        km: Number(e.km),
        defaut: String(e.defaut ?? "") as Entree["defaut"],
        reparation: ["non", "reseau", "independant"].includes(e.reparation) ? e.reparation : undefined,
        date_reparation: typeof e.date_reparation === "string" && e.date_reparation ? e.date_reparation.slice(0, 7) : undefined,
      };
      const r = evaluer(entree);
      if (!r.ok) return jsonResponse({ error: r.erreur }, 400);
      // Mesure : programmes et statuts seulement — ni moteur, ni date, ni km.
      await admin.from("events").insert({
        name: "qui_paie_verifie",
        props_json: { src, programmes: r.programmes.map((p) => `${p.programme}:${p.statut}`), aucun: r.aucun !== null, affine: entree.reparation !== undefined },
      });
      return jsonResponse(r);
    }

    if (body?.action === "confirmer") {
      const id = typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
      const jeton = typeof body.jeton === "string" && /^[0-9a-f]{64}$/.test(body.jeton) ? body.jeton : null;
      if (!id || !jeton) return jsonResponse({ error: "lien_invalide", message: "Lien de confirmation invalide." }, 400);
      const { data: row } = await admin.from("alertes_programme")
        .select("id, moteur, src, jeton_hash, jeton_envoye_le, confirme_le").eq("id", id).maybeSingle();
      if (!row || !egal(await empreinteJeton(jeton), row.jeton_hash)) {
        return jsonResponse({ error: "lien_invalide", message: "Lien de confirmation invalide ou déjà remplacé." }, 400);
      }
      const libelle = moteurParId(row.moteur)?.libelle ?? row.moteur;
      if (row.confirme_le) return jsonResponse({ ok: true, deja: true, moteur: libelle });
      if (Date.now() - new Date(row.jeton_envoye_le).getTime() > VALIDITE_JETON_MS) {
        return jsonResponse({ error: "lien_expire", message: "Ce lien a expiré : refaites la demande depuis la page." }, 410);
      }
      // Référence : l'empreinte des programmes d'aujourd'hui. Seul un CHANGEMENT alertera.
      await admin.from("alertes_programme").update({
        confirme_le: new Date().toISOString(), programmes_vus: await sha256Hex(signatureProgrammes(row.moteur)),
      }).eq("id", id);
      await admin.from("events").insert({ name: "qui_paie_email_confirme", props_json: { src: srcDe(row.src) } });
      return jsonResponse({ ok: true, moteur: libelle });
    }

    if (body?.action === "alerte") {
      const { count: nAlertes } = await admin.from("events").select("id", { count: "exact", head: true })
        .eq("name", "qui_paie_alerte_tentative").eq("ip_hash", ipHash).gte("created_at", since);
      await admin.from("events").insert({ name: "qui_paie_alerte_tentative", ip_hash: ipHash, props_json: {} });
      if ((nAlertes ?? 0) >= MAX_ALERTES_PAR_IP) return jsonResponse({ error: "rate_limited", message: "Trop de demandes aujourd'hui." }, 429);
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      const m = moteurParId(String(body.moteur ?? ""));
      if (!EMAIL_RE.test(email) || !m) return jsonResponse({ error: "invalid_input", message: "Adresse e-mail invalide." }, 400);
      const emailHash = await empreinteEmail(email);
      if (!emailHash) return jsonResponse({ error: "config", message: "Service momentanément indisponible." }, 503);
      await admin.from("events").insert({ name: "qui_paie_email_demande", props_json: { src } });
      // Adresse désinscrite : on n'écrit pas, et on ne le dit pas.
      const { data: opposee } = await admin.from("desinscriptions").select("email_hash").eq("email_hash", emailHash).maybeSingle();
      if (opposee) return jsonResponse(REPONSE_ALERTE);
      const { data: meme } = await admin.from("alertes_programme")
        .select("id, confirme_le, jeton_envoye_le").eq("email_hash", emailHash).eq("moteur", m.id).maybeSingle();
      if (meme?.confirme_le) return jsonResponse(REPONSE_ALERTE);
      if (meme && Date.now() - new Date(meme.jeton_envoye_le).getTime() < RENVOI_MIN_MS) return jsonResponse(REPONSE_ALERTE);
      const jeton = Array.from(crypto.getRandomValues(new Uint8Array(32))).map((b) => b.toString(16).padStart(2, "0")).join("");
      const jetonHash = await empreinteJeton(jeton);
      let id: string | null = null;
      if (meme) {
        await admin.from("alertes_programme").update({ jeton_hash: jetonHash, jeton_envoye_le: new Date().toISOString() }).eq("id", meme.id);
        id = meme.id;
      } else {
        const { data: ins, error } = await admin.from("alertes_programme")
          .insert({ email, email_hash: emailHash, moteur: m.id, src, jeton_hash: jetonHash }).select("id").single();
        if (error) { console.error("qui-paie insert:", error.message); return jsonResponse(REPONSE_ALERTE); }
        id = ins.id;
      }
      await emailConfirmationAlerteProgramme(email, m.libelle, id!, jeton);
      return jsonResponse(REPONSE_ALERTE);
    }

    return jsonResponse({ error: "invalid_input" }, 400);
  } catch (error) {
    console.error("qui-paie error:", error);
    return jsonResponse({ error: "internal", message: "Erreur interne. Réessayez." }, 500);
  }
});
