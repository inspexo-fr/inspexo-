// CHANTIER B — « Couvert ou pas ? » pour les marchands (fonction, sans IA).
//
//   POST { action: "vue" | "lien" | "clic", quoi?, src }  → mesure (anonyme possible)
//   POST { action: "etat" }                                 → compteur du mois (compte requis)
//   POST { action: "verifier", entree, src }               → résultat (compte requis, quota)
//
// Même moteur que /qui-paie : `_shared/quiPaie.ts`. Le QUOTA est SERVEUR :
// 10 contrôles par compte et par mois civil (Europe/Paris), débités par une
// RPC atomique APRÈS validation de la saisie (une saisie invalide ne coûte
// rien). Abonnement pro actif ⇒ illimité (aucun aujourd'hui).
// Garde par IP AVANT la lecture du corps (anti-TOCTOU), comme qui-paie.
// La mesure ne garde ni identifiant de compte ni saisie : étiquette de
// campagne et statuts seulement.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { evaluer, type Entree } from "../_shared/quiPaie.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const IP_HASH_SALT = Deno.env.get("IP_HASH_SALT");
if (!IP_HASH_SALT) throw new Error("IP_HASH_SALT manquant — configurez le secret.");

export const QUOTA_MENSUEL = 10;
const MAX_PAR_IP = 300;
const SRC_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const CLICS = new Set(["illimite", "source"]);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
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
const srcDe = (v: unknown) => (typeof v === "string" && SRC_RE.test(v) ? v : null);
/** Mois civil courant à Paris, « AAAA-MM ». */
const moisParis = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);

// deno-lint-ignore no-explicit-any
async function compte(admin: any, req: Request): Promise<string | null> {
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt || jwt === SUPABASE_ANON_KEY) return null;
  try {
    const { data } = await admin.auth.getUser(jwt);
    return data?.user?.id ?? null;
  } catch { return null; }
}
// deno-lint-ignore no-explicit-any
async function illimite(admin: any, userId: string): Promise<boolean> {
  const { count } = await admin.from("abonnements_pro").select("id", { count: "exact", head: true })
    .eq("user_id", userId).eq("statut", "actif");
  return (count ?? 0) > 0;
}
// deno-lint-ignore no-explicit-any
async function etat(admin: any, userId: string, mois: string) {
  if (await illimite(admin, userId)) return { illimite: true, restants: null, quota: null };
  const { data } = await admin.from("pro_quota").select("nombre").eq("user_id", userId).eq("mois", mois).maybeSingle();
  const utilises = Number(data?.nombre ?? 0);
  return { illimite: false, restants: Math.max(0, QUOTA_MENSUEL - utilises), quota: QUOTA_MENSUEL };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "method_not_allowed" }, 405);
  try {
    const admin = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    // ---- Garde : limite par IP, AVANT de lire le corps -------------------
    const ipHash = await sha256Hex(IP_HASH_SALT + clientIp(req));
    await admin.from("events").insert({ name: "pro_couvert_tentative", ip_hash: ipHash, props_json: {} });
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from("events").select("id", { count: "exact", head: true })
      .eq("name", "pro_couvert_tentative").eq("ip_hash", ipHash).gte("created_at", since);
    if ((count ?? 0) > MAX_PAR_IP) return jsonResponse({ error: "rate_limited", message: "Trop de demandes aujourd'hui." }, 429);

    const body = await req.json().catch(() => null);
    const src = srcDe(body?.src);

    if (body?.action === "vue" || body?.action === "lien") {
      await admin.from("events").insert({ name: body.action === "vue" ? "pro_couvert_vue" : "pro_couvert_lien_demande", props_json: { src } });
      return jsonResponse({ ok: true });
    }
    if (body?.action === "clic") {
      const quoi = typeof body.quoi === "string" && CLICS.has(body.quoi) ? body.quoi : null;
      if (!quoi) return jsonResponse({ error: "invalid_input" }, 400);
      await admin.from("events").insert({ name: "pro_couvert_clic", props_json: { src, quoi } });
      return jsonResponse({ ok: true });
    }

    // ---- À partir d'ici : compte requis ----------------------------------
    const userId = await compte(admin, req);
    if (!userId) return jsonResponse({ error: "connexion_requise", message: "Connectez-vous avec le lien reçu par e-mail." }, 401);
    const mois = moisParis();

    if (body?.action === "etat") return jsonResponse(await etat(admin, userId, mois));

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
      // 1. Saisie validée AVANT tout débit : une erreur de saisie ne coûte rien.
      const r = evaluer(entree);
      if (!r.ok) return jsonResponse({ error: r.erreur }, 400);
      // 2. Débit atomique (sauf abonnement actif).
      let restants: number | null = null;
      if (!(await illimite(admin, userId))) {
        const { data: n, error } = await admin.rpc("pro_consommer_controle", { p_user: userId, p_mois: mois, p_max: QUOTA_MENSUEL });
        if (error) throw error;
        if (n === -1) {
          await admin.from("events").insert({ name: "pro_couvert_quota_atteint", props_json: { src } });
          return jsonResponse({ error: "quota_atteint", message: `Vos ${QUOTA_MENSUEL} contrôles gratuits de ce mois sont utilisés.`, restants: 0, quota: QUOTA_MENSUEL }, 429);
        }
        restants = QUOTA_MENSUEL - Number(n);
      }
      await admin.from("events").insert({
        name: "pro_couvert_verifie",
        props_json: { src, programmes: r.programmes.map((p) => `${p.programme}:${p.statut}`), aucun: r.aucun !== null },
      });
      // Pas de courrier pour un marchand : il n'est pas (encore) propriétaire.
      return jsonResponse({ ...r, courrier: null, restants, quota: restants === null ? null : QUOTA_MENSUEL });
    }

    return jsonResponse({ error: "invalid_input" }, 400);
  } catch (error) {
    console.error("pro-couvert error:", error);
    return jsonResponse({ error: "internal", message: "Erreur interne. Réessayez." }, 500);
  }
});
