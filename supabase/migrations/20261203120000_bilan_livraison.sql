-- 3 déc. 2026 — le bilan du 01/12 a été « envoyé » (accepté par Resend) et
-- n'est jamais arrivé. `sante()` rend désormais l'état du bilan quotidien,
-- pour que le MONITEUR EXTERNE le voie : un email qui n'arrive pas ne peut pas
-- annoncer lui-même qu'il n'arrive pas.
--
-- Corps repris de la DERNIÈRE définition (20261117120000_sprint17_surveillance),
-- seule la clé `bilan` est ajoutée. Aucune donnée d'affaires : 'ok' ou 'ko'.
--   ko = aucun bilan accepté depuis 26 h, OU le dernier constat de livraison
--        (bilan_livre / bilan_non_livre) est un échec.
create or replace function public.sante()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'base', 'ok',
    'schema', (select count(*) >= 3 from information_schema.tables
                where table_schema = 'public' and table_name in ('analyses', 'events', 'drapeaux')),
    'bilan', case
      when not exists (select 1 from events
                       where name = 'bilan_quotidien_envoye'
                         and created_at > now() - interval '26 hours') then 'ko'
      when (select name from events
            where name in ('bilan_livre', 'bilan_non_livre')
            order by created_at desc limit 1) = 'bilan_non_livre' then 'ko'
      else 'ok'
    end
  );
$$;

grant execute on function public.sante() to anon, authenticated, service_role;
