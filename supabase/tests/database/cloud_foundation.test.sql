begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'a@example.test'),
  ('00000000-0000-4000-8000-000000000002', 'b@example.test');

create temporary table fixture (key text primary key, value text not null);
grant select, insert on fixture to authenticated;
grant select on fixture to anon;
insert into fixture values
  ('setup', '{
    "name":"A league","season":{
      "name":"Winter","config":{"direction":"lowest","tiePolicy":"split","assignmentMode":"automatic",
        "privateMetadata":"not public","competitions":{
          "individual":{"kind":"individual","enabled":true,"holes":9,"points":[1,2,3,4]},
          "team":{"kind":"team","enabled":true,"holes":9,"teamSize":2,"points":[1,3]}}},
      "players":[{"id":"a","name":"A"},{"id":"b","name":"B"},{"id":"c","name":"C"},{"id":"d","name":"D"}],
      "nights":[
        {"id":"night-1","number":1,"date":"2026-12-13","teams":[{"id":"t1","playerIds":["a","b"]},{"id":"t2","playerIds":["c","d"]}]},
        {"id":"night-2","number":2,"teams":[{"id":"t3","playerIds":["a","c"]},{"id":"t4","playerIds":["b","d"]}]}]
    }
  }');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
insert into fixture select 'a', turn_create_league(value::jsonb)::text from fixture where key = 'setup';
select is((select count(*) from turn_list_seasons()), 1::bigint, 'A can create and list their league');
select is(turn_get_owned((select value::uuid from fixture where key = 'a'))->'nightRevisions'->>'night-1',
  '0', 'A can load their league and initial revisions');
select is(turn_get_owned((select value::uuid from fixture where key = 'a'))->'sharingEnabled',
  'false'::jsonb, 'Owner sees that a new league is private');
select is(turn_get_shared(repeat('0', 64)), null::jsonb, 'Invalid token is indistinguishable from a missing league');
select is(turn_update_night((select value::uuid from fixture where key = 'a'), 'night-1', 0, 'First course', '2026-12-13',
  '[{"id":"t1","playerIds":["a","c"]},{"id":"t2","playerIds":["b","d"]}]'), 1, 'A can edit course and teams');
select throws_ok($q$select turn_update_night((select value::uuid from fixture where key = 'a'),
  'night-1', 0, 'Stale', null)$q$, 'PT409', null, 'A stale schedule save is refused');
select throws_ok($q$select turn_update_night((select value::uuid from fixture where key = 'a'),
  'night-2', 0, null, null, '[{"id":"t3","playerIds":["a","b"]},{"id":"t4","playerIds":["c","other"]}]')$q$,
  '23503', null, 'Teams cannot reference players outside the season');
select throws_ok($q$select turn_record_result((select value::uuid from fixture where key = 'a'),
  'night-1', 1, '{"a":40.5,"b":41,"c":42,"d":43}', '{"t1":38,"t2":39}')$q$,
  '22023', null, 'Fractional scores are rejected');
select throws_ok($q$select turn_record_result((select value::uuid from fixture where key = 'a'),
  'night-1', 1, '{"a":40,"b":41,"c":42}', '{"t1":38,"t2":39}')$q$,
  '22023', null, 'Incomplete scorecards are rejected');
select throws_ok($q$select turn_record_result((select value::uuid from fixture where key = 'a'),
  'night-1', 1, '{"a":40,"b":41,"c":42,"d":43}', '{"t1":38,"t3":39}')$q$,
  '23503', null, 'Team scores cannot reference a different night');
select is(turn_record_result((select value::uuid from fixture where key = 'a'),
  'night-1', 1, '{"a":40,"b":41,"c":42,"d":43}', '{"t1":38,"t2":39}'), 2, 'A can finalize a complete night');
select throws_ok($q$select turn_record_result((select value::uuid from fixture where key = 'a'),
  'night-1', 1, '{"a":40,"b":41,"c":42,"d":43}', '{"t1":38,"t2":39}')$q$,
  'PT409', null, 'Stale results are refused');
select throws_ok($q$select turn_update_night((select value::uuid from fixture where key = 'a'),
  'night-1', 2, null, '2026-12-13', '[]')$q$, '22023', null, 'Finalized teams are locked');
select is(turn_update_night((select value::uuid from fixture where key = 'a'), 'night-1', 2, 'Corrected course',
  '2026-12-13'), 3, 'A can correct a finalized course independently');
select is(turn_record_result((select value::uuid from fixture where key = 'a'),
  'night-1', 3, '{"a":39,"b":41,"c":42,"d":43}', '{"t1":38,"t2":39}'), 4, 'A can correct finalized scores');
insert into fixture select 'token', turn_set_share(value::uuid, true) from fixture where key = 'a';
select is(turn_get_owned((select value::uuid from fixture where key = 'a'))->'sharingEnabled',
  'true'::jsonb, 'Owner sees that a share link is active');

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
insert into fixture select 'b', turn_create_league(jsonb_set(value::jsonb, '{name}', '"B league"'))::text from fixture where key = 'setup';
select is((select count(*) from turn_list_seasons()), 1::bigint, 'B lists only their own league');
select is(turn_get_owned((select value::uuid from fixture where key = 'a')), null::jsonb, 'B cannot load A as owner');
select throws_ok($q$select turn_update_night((select value::uuid from fixture where key = 'a'),
  'night-1', 4, 'Changed by B', null)$q$, '42501', null, 'B cannot edit A');
select throws_ok($q$select turn_set_share((select value::uuid from fixture where key = 'a'), false)$q$,
  '42501', null, 'B cannot revoke A sharing');
select throws_ok('select * from turn_private.leagues', '42501', null, 'B cannot access underlying tables');

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select throws_ok('select turn_list_seasons()', '42501', null, 'Anonymous cannot enumerate leagues');
select throws_ok('select * from turn_private.leagues', '42501', null, 'Anonymous cannot read underlying tables');
select throws_ok('insert into turn_private.leagues (name) values (''anonymous'')', '42501', null, 'Anonymous cannot insert');
select throws_ok('update turn_private.leagues set name = ''anonymous''', '42501', null, 'Anonymous cannot update');
select throws_ok('delete from turn_private.leagues', '42501', null, 'Anonymous cannot delete');
select throws_ok('select turn_create_league(''{}'')', '42501', null, 'Anonymous cannot call write RPCs');
select is(turn_get_shared((select value from fixture where key = 'token'))->>'name', 'A league', 'Token returns only A league');
select is(turn_get_shared((select value from fixture where key = 'token'))#>>'{season,nights,0,result,individualScores,a}',
  '39', 'Shared view uses latest corrected score');
select is(turn_get_shared((select value from fixture where key = 'token'))#>'{season,nights,0,teams,0,playerIds}',
  '["a","c"]'::jsonb, 'Shared view preserves historical teams');
select ok(turn_get_shared((select value from fixture where key = 'token'))::text
  !~ 'b@example.test|a@example.test|00000000-0000-4000-8000-000000000001|commissioner|privateMetadata|recorded_at|nightRevisions|share_digest',
  'Shared response excludes account identifiers, private config and audit fields');
select is(turn_get_shared('bad'), null::jsonb, 'Malformed token exposes nothing');

reset role;
select ok((select bool_and(c.relrowsecurity and not has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
  and not has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE'))
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'turn_private' and c.relkind = 'r'), 'All application tables enforce RLS and deny direct API access');
select is((select array_agg(strokes order by revision) from turn_private.individual_results
  where season_id = (select value::uuid from fixture where key = 'a') and night_id = 'night-1' and player_id = 'a'),
  array[40,39]::double precision[], 'Correction appends a revision and retains the original score');
select is((select count(*) from turn_private.result_revisions where season_id = (select value::uuid from fixture where key = 'a')),
  2::bigint, 'Failed and course-only writes do not create result revision rows');
select throws_ok($q$insert into turn_private.roster
  select (select league_id from turn_private.seasons where id = (select value::uuid from fixture where key = 'a')),
    (select value::uuid from fixture where key = 'a'), 'foreign', p.id, 5
  from turn_private.players p join turn_private.seasons s on p.league_id = s.league_id
  where s.id = (select value::uuid from fixture where key = 'b') limit 1$q$,
  '23503', null, 'Database foreign keys block cross-league roster references');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
insert into fixture select 'replacement-token', turn_set_share(value::uuid, true) from fixture where key = 'a';
select isnt((select value from fixture where key = 'token'), (select value from fixture where key = 'replacement-token'),
  'Rotating sharing returns a different token');
set local role anon;
select is(turn_get_shared((select value from fixture where key = 'token')), null::jsonb, 'Rotation invalidates the old link');
select is(turn_get_shared((select value from fixture where key = 'replacement-token'))->>'name', 'A league', 'New link works');
set local role authenticated;
select is(turn_set_share((select value::uuid from fixture where key = 'a'), false), null::text, 'A can revoke sharing');
select is(turn_get_owned((select value::uuid from fixture where key = 'a'))->'sharingEnabled',
  'false'::jsonb, 'Owner sees that sharing is off after revocation');
set local role anon;
select is(turn_get_shared((select value from fixture where key = 'replacement-token')), null::jsonb, 'Revoked token exposes nothing');
reset role;
select * from finish();
rollback;
