-- Essai de COMPORTEMENT — chantier B (quota marchand), en transaction annulée.
begin;
create temp table r (nom text, ok boolean);
do $$
declare u uuid := gen_random_uuid(); v int; i int; der int;
begin
  insert into auth.users (id, email, instance_id, aud, role) values (u, 'essai-couvert@example.com', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated');
  for i in 1..10 loop der := public.pro_consommer_controle(u, '2026-12', 10); end loop;
  insert into r values ('10 contrôles consommés : le 10e rend 10', der = 10);
  v := public.pro_consommer_controle(u, '2026-12', 10);
  insert into r values ('11e contrôle refusé (-1)', v = -1);
  insert into r values ('le compteur reste à 10 après le refus', (select nombre from pro_quota where user_id = u and mois = '2026-12') = 10);
  v := public.pro_consommer_controle(u, '2027-01', 10);
  insert into r values ('nouveau mois : compteur repart à 1', v = 1);
  insert into r values ('anon ne peut pas consommer', not has_function_privilege('anon', 'public.pro_consommer_controle(uuid, text, integer)', 'execute'));
  insert into r values ('authenticated ne peut pas consommer', not has_function_privilege('authenticated', 'public.pro_consommer_controle(uuid, text, integer)', 'execute'));
  insert into r values ('anon ne lit pas pro_quota', not has_table_privilege('anon', 'public.pro_quota', 'select'));
  insert into events (name, props_json) values ('pro_couvert_verifie', '{"src":"essai-01"}'), ('qui_paie_verifie', '{"src":"essai-01"}');
  insert into r values ('mesure : marchand et particulier séparés',
    exists (select 1 from jsonb_array_elements(public.qui_paie_mesure(7)) e where e->>'public' = 'marchand' and e->>'evenement' = 'verifie')
    and exists (select 1 from jsonb_array_elements(public.qui_paie_mesure(7)) e where e->>'public' = 'particulier' and e->>'evenement' = 'verifie'));
end $$;
do $$
declare n int; l text;
begin
  select count(*) filter (where not ok), string_agg(case when not ok then nom end, ' | ') into n, l from r;
  if n > 0 then raise exception 'ESSAI COUVERT ECHOUE : %', l; end if;
  raise notice 'ESSAI COUVERT CONCLUANT : % / % controles passes', (select count(*) from r), (select count(*) from r);
end $$;
rollback;
