-- Essai de COMPORTEMENT — plafond mensuel (assiette du coût), transaction annulée.
begin;
create temp table r (nom text, ok boolean);
do $$
declare m text := to_char(now() at time zone 'Europe/Paris', 'YYYY-MM'); base numeric; apres numeric;
begin
  base := public.cout_ia_mois_gratuit(m);
  insert into events (name, props_json) values
    ('score_done', '{"calls":{"analyse":{"input_tokens":1000000,"output_tokens":0}}}'),
    ('score_done', '{"eval":true,"calls":{"analyse":{"input_tokens":1000000,"output_tokens":0}}}'),
    ('score_done', '{"via":"api","calls":{"analyse":{"input_tokens":1000000,"output_tokens":0}}}'),
    ('score_done', '{"pass":true,"calls":{"analyse":{"input_tokens":1000000,"output_tokens":0}}}'),
    ('score_done', '{"admin":true,"calls":{"analyse":{"input_tokens":1000000,"output_tokens":0}}}');
  apres := public.cout_ia_mois_gratuit(m);
  -- 1 M de jetons d'entrée = 3 $ × 0,92 = 2,76 € : seule l'analyse gratuite compte.
  insert into r values ('seule l''analyse gratuite est comptée (2,76 €)', apres - base = 2.76);
  insert into r values ('mois invalide : 0', public.cout_ia_mois_gratuit('2026-13x') = 0);
  insert into r values ('anon ne peut pas lire le coût du mois', not has_function_privilege('anon', 'public.cout_ia_mois_gratuit(text)', 'execute'));
  insert into r values ('plafond semé à 10', (select valeur::text from config where cle = 'plafond_mensuel_gratuit_eur') = '10');
end $$;
do $$
declare n int; l text;
begin
  select count(*) filter (where not ok), string_agg(case when not ok then nom end, ' | ') into n, l from r;
  if n > 0 then raise exception 'ESSAI PLAFOND ECHOUE : %', l; end if;
  raise notice 'ESSAI PLAFOND CONCLUANT : % / % controles passes', (select count(*) from r), (select count(*) from r);
end $$;
rollback;
