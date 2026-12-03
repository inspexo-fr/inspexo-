-- Plafond mensuel des analyses GRATUITES (décision d'Utku, 3 déc. 2026).
-- 1. Seuil réglable en base, sans redéploiement (10 € par défaut).
-- 2. `cout_ia_mois_gratuit(mois)` : coût IA cumulé du mois civil (Paris) des
--    analyses gratuites du public — éval, Pass, admin et API EXCLUS. Même
--    tarification que `cout_ia_jour` (20261117120000), seule l'assiette change.
--    Service role seul.

insert into public.config (cle, valeur, description) values ('plafond_mensuel_gratuit_eur', '10'::jsonb, 'Plafond mensuel (EUR) du coût IA des analyses gratuites du public ; au-delà, nouvelle analyse refusée jusqu''au 1er du mois suivant.')
  on conflict (cle) do nothing;

create or replace function public.cout_ia_mois_gratuit(p_mois text)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  select round(coalesce(sum(
    (coalesce((c.valeur->>'input_tokens')::numeric, 0) * 0.000003)
    + (coalesce((c.valeur->>'output_tokens')::numeric, 0) * 0.000015)
    + (coalesce((c.valeur->>'cache_read_input_tokens')::numeric, 0) * 0.0000003)
    + (coalesce((c.valeur->>'cache_creation_input_tokens')::numeric, 0) * 0.00000375)
  ), 0) * 0.92, 4)
  from public.events e
  cross join lateral jsonb_each(coalesce(e.props_json->'calls', '{}'::jsonb)) as c(cle, valeur)
  where e.name = 'score_done'
    and p_mois ~ '^\d{4}-\d{2}$'
    and to_char(e.created_at at time zone 'Europe/Paris', 'YYYY-MM') = p_mois
    and coalesce((e.props_json->>'eval')::boolean, false) = false
    and coalesce((e.props_json->>'pass')::boolean, false) = false
    and coalesce((e.props_json->>'admin')::boolean, false) = false
    and coalesce(e.props_json->>'via', '') <> 'api'
    and jsonb_typeof(c.valeur) = 'object';
$$;

revoke all on function public.cout_ia_mois_gratuit(text) from public, anon, authenticated;
grant execute on function public.cout_ia_mois_gratuit(text) to service_role;
