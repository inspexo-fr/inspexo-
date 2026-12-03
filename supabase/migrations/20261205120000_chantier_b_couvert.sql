-- CHANTIER B — « Couvert ou pas ? » pour les marchands (3 déc. 2026).
--
-- 1. `pro_quota` : contrôles consommés par compte et par mois civil. RLS
--    active, zéro policy, aucun droit public. Seule la fonction edge
--    `pro-couvert` (service role) y touche, via la RPC ci-dessous.
-- 2. `pro_consommer_controle(user, mois, max)` : décision et débit ATOMIQUES
--    (un seul UPDATE conditionnel) — deux appels simultanés ne consomment pas
--    le même dernier contrôle. Rend le nouveau compte, ou -1 si épuisé.
-- 3. `qui_paie_mesure` redéfinie — corps repris de sa DERNIÈRE définition
--    (20261204120000), seule la colonne `public` et les événements
--    `pro_couvert_*` sont ajoutés : mesure séparée particuliers / marchands.

create table if not exists public.pro_quota (
  user_id uuid not null references auth.users(id) on delete cascade,
  mois text not null check (mois ~ '^\d{4}-\d{2}$'),
  nombre integer not null default 0 check (nombre >= 0),
  maj timestamptz not null default now(),
  primary key (user_id, mois)
);
alter table public.pro_quota enable row level security;
revoke all on table public.pro_quota from anon, authenticated;

create or replace function public.pro_consommer_controle(p_user uuid, p_mois text, p_max integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v integer;
begin
  if p_user is null or p_mois !~ '^\d{4}-\d{2}$' or p_max is null or p_max < 1 then
    raise exception 'pro_consommer_controle : arguments invalides';
  end if;
  insert into pro_quota (user_id, mois, nombre) values (p_user, p_mois, 0)
    on conflict (user_id, mois) do nothing;
  update pro_quota set nombre = nombre + 1, maj = now()
    where user_id = p_user and mois = p_mois and nombre < p_max
    returning nombre into v;
  return coalesce(v, -1);
end;
$$;
revoke all on function public.pro_consommer_controle(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.pro_consommer_controle(uuid, text, integer) to service_role;

create or replace function public.qui_paie_mesure(p_jours integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(l order by l.jour desc, l.public, l.src, l.evenement), '[]'::jsonb)
  from (
    select (created_at at time zone 'Europe/Paris')::date as jour,
           case when name like 'pro_couvert_%' then 'marchand' else 'particulier' end as public,
           coalesce(props_json->>'src', '(aucune)') as src,
           regexp_replace(name, '^(qui_paie_|pro_couvert_)', '') ||
             case when name in ('qui_paie_clic', 'pro_couvert_clic') then ':' || coalesce(props_json->>'quoi', '?') else '' end as evenement,
           count(*)::int as nombre
    from events
    where name in ('qui_paie_vue', 'qui_paie_verifie', 'qui_paie_email_demande',
                   'qui_paie_email_confirme', 'qui_paie_clic',
                   'pro_couvert_vue', 'pro_couvert_lien_demande', 'pro_couvert_verifie',
                   'pro_couvert_quota_atteint', 'pro_couvert_clic')
      and created_at > now() - make_interval(days => greatest(1, least(coalesce(p_jours, 30), 365)))
    group by 1, 2, 3, 4
  ) l;
$$;
revoke all on function public.qui_paie_mesure(integer) from public, anon, authenticated;
grant execute on function public.qui_paie_mesure(integer) to service_role;
