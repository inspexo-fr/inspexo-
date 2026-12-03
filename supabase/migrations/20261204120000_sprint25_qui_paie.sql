-- SPRINT 25 — « Qui paie cette panne ? » (chantier A).
--
-- 1. `alertes_programme` : être prévenu par e-mail si un programme constructeur
--    est publié ou modifié pour un MOTEUR (libellé commercial), en DOUBLE
--    OPT-IN — même construction que `alertes_modele` (sprint 23) : seule
--    l'empreinte du jeton est stockée, rien n'est envoyé sans confirmation,
--    les inscriptions non confirmées sont effacées sous 7 jours.
-- 2. `qui_paie_mesure(jours)` : la MESURE MINIMALE du test (visites,
--    vérifications, e-mails, clics) par étiquette de campagne et par jour.
--    Agrégats uniquement : jamais une adresse, jamais une empreinte d'IP.
--
-- RLS active, zéro policy, aucun droit public (règle 0 quater) : la table ne
-- se lit que par la fonction edge en service role ; la mesure ne s'appelle
-- que par l'admin, en service role.

create table if not exists public.alertes_programme (
  id uuid primary key default gen_random_uuid(),
  email text not null check (char_length(email) between 5 and 254),
  email_hash text not null,
  moteur text not null check (moteur ~ '^[a-z0-9-]{3,80}$'),
  src text check (src is null or src ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  jeton_hash text not null,
  jeton_envoye_le timestamptz not null default now(),
  confirme_le timestamptz,
  programmes_vus text,
  cree_le timestamptz not null default now()
);

create unique index if not exists alertes_programme_unique
  on public.alertes_programme (email_hash, moteur);
create index if not exists alertes_programme_confirmees
  on public.alertes_programme (confirme_le) where confirme_le is not null;

alter table public.alertes_programme enable row level security;
revoke all on table public.alertes_programme from anon, authenticated;

create or replace function public.qui_paie_mesure(p_jours integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(l order by l.jour desc, l.src, l.evenement), '[]'::jsonb)
  from (
    select (created_at at time zone 'Europe/Paris')::date as jour,
           coalesce(props_json->>'src', '(aucune)') as src,
           replace(name, 'qui_paie_', '') ||
             case when name = 'qui_paie_clic' then ':' || coalesce(props_json->>'quoi', '?') else '' end as evenement,
           count(*)::int as nombre
    from events
    where name in ('qui_paie_vue', 'qui_paie_verifie', 'qui_paie_email_demande',
                   'qui_paie_email_confirme', 'qui_paie_clic')
      and created_at > now() - make_interval(days => greatest(1, least(coalesce(p_jours, 30), 365)))
    group by 1, 2, 3
  ) l;
$$;

revoke all on function public.qui_paie_mesure(integer) from public, anon, authenticated;
grant execute on function public.qui_paie_mesure(integer) to service_role;
