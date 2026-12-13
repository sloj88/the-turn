create schema turn_private;
create extension if not exists pgcrypto with schema extensions;
revoke all on schema turn_private from public, anon, authenticated, service_role;

create table turn_private.leagues (
  id uuid primary key default gen_random_uuid(),
  commissioner_id uuid not null references auth.users(id),
  name text not null check (length(btrim(name)) between 1 and 200)
);

create table turn_private.seasons (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references turn_private.leagues(id),
  name text not null check (length(btrim(name)) between 1 and 200),
  start_date date,
  config jsonb not null,
  share_digest bytea unique,
  unique (league_id, id)
);

create table turn_private.players (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references turn_private.leagues(id),
  name text not null check (length(btrim(name)) between 1 and 200),
  unique (league_id, id)
);

create table turn_private.roster (
  league_id uuid not null,
  season_id uuid not null,
  id text not null check (length(id) between 1 and 100),
  player_id uuid not null,
  position integer not null check (position > 0),
  primary key (season_id, id),
  unique (season_id, position),
  unique (season_id, player_id),
  foreign key (league_id, season_id) references turn_private.seasons(league_id, id),
  foreign key (league_id, player_id) references turn_private.players(league_id, id)
);

create table turn_private.nights (
  season_id uuid not null references turn_private.seasons(id),
  id text not null check (length(id) between 1 and 100),
  number integer not null check (number between 1 and 52),
  date date,
  course text check (length(course) <= 200),
  revision integer not null default 0 check (revision >= 0),
  finalized_at timestamptz,
  primary key (season_id, id),
  unique (season_id, number)
);

create table turn_private.teams (
  season_id uuid not null,
  night_id text not null,
  id text not null check (length(id) between 1 and 100),
  position integer not null check (position > 0),
  primary key (season_id, night_id, id),
  unique (season_id, night_id, position),
  foreign key (season_id, night_id) references turn_private.nights(season_id, id)
);

create table turn_private.team_members (
  season_id uuid not null,
  night_id text not null,
  team_id text not null,
  -- Season roster ID, the same ID returned in season.players[].id.
  player_id text not null,
  position integer not null check (position > 0),
  primary key (season_id, night_id, player_id),
  unique (season_id, night_id, team_id, position),
  foreign key (season_id, night_id, team_id) references turn_private.teams(season_id, night_id, id),
  foreign key (season_id, player_id) references turn_private.roster(season_id, id)
);

create table turn_private.result_revisions (
  season_id uuid not null,
  night_id text not null,
  revision integer not null check (revision > 0),
  recorded_at timestamptz not null default now(),
  recorded_by uuid not null references auth.users(id),
  source text not null default 'manual' check (source = 'manual'),
  primary key (season_id, night_id, revision),
  foreign key (season_id, night_id) references turn_private.nights(season_id, id)
);

create table turn_private.individual_results (
  season_id uuid not null,
  night_id text not null,
  revision integer not null,
  player_id text not null,
  strokes double precision not null check (strokes > 0 and strokes < 'Infinity'::double precision and trunc(strokes) = strokes),
  primary key (season_id, night_id, revision, player_id),
  foreign key (season_id, night_id, revision) references turn_private.result_revisions(season_id, night_id, revision),
  foreign key (season_id, player_id) references turn_private.roster(season_id, id)
);

create table turn_private.team_results (
  season_id uuid not null,
  night_id text not null,
  revision integer not null,
  team_id text not null,
  strokes double precision not null check (strokes > 0 and strokes < 'Infinity'::double precision and trunc(strokes) = strokes),
  primary key (season_id, night_id, revision, team_id),
  foreign key (season_id, night_id, revision) references turn_private.result_revisions(season_id, night_id, revision),
  foreign key (season_id, night_id, team_id) references turn_private.teams(season_id, night_id, id)
);

revoke all on all tables in schema turn_private from public, anon, authenticated, service_role;
-- Deny direct API access even if table grants change later. RPCs check the
-- authenticated owner explicitly before accessing these private rows.
do $$
declare table_name text;
begin
  foreach table_name in array array['leagues', 'seasons', 'players', 'roster', 'nights',
    'teams', 'team_members', 'result_revisions', 'individual_results', 'team_results']
  loop
    execute format('alter table turn_private.%I enable row level security', table_name);
    execute format('create policy deny_api on turn_private.%I as restrictive for all to anon, authenticated using (false) with check (false)', table_name);
  end loop;
end;
$$;

create function turn_private.owns_season(p_season uuid)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from turn_private.seasons s join turn_private.leagues l on l.id = s.league_id
    where s.id = p_season and l.commissioner_id = auth.uid()
  );
$$;

create function turn_private.validate_config(p_config jsonb, p_players integer)
returns void language plpgsql set search_path = '' as $$
declare
  kind text;
  competition jsonb;
  points jsonb;
  point jsonb;
  previous numeric;
  current_point numeric;
  count_places integer;
  team_size numeric;
  holes numeric;
begin
  if p_players < 2 or coalesce(p_config->>'direction', '') not in ('lowest', 'highest')
    or p_config->>'tiePolicy' is distinct from 'split'
    or coalesce(p_config->>'assignmentMode', '') not in ('automatic', 'manual') then
    raise exception 'Invalid season configuration' using errcode = '22023';
  end if;
  foreach kind in array array['individual', 'team'] loop
    competition := p_config->'competitions'->kind;
    if competition->>'kind' is distinct from kind or jsonb_typeof(competition->'enabled') is distinct from 'boolean'
      or jsonb_typeof(competition->'holes') is distinct from 'number' then
      raise exception 'Invalid competition configuration' using errcode = '22023';
    end if;
    holes := (competition->>'holes')::numeric;
    if holes not between 1 and 36 or trunc(holes) <> holes then
      raise exception 'Invalid hole count' using errcode = '22023';
    end if;
    if competition->'enabled' = 'false'::jsonb then continue; end if;
    count_places := p_players;
    if kind = 'team' then
      if jsonb_typeof(competition->'teamSize') is distinct from 'number' then
        raise exception 'Invalid team size' using errcode = '22023';
      end if;
      team_size := (competition->>'teamSize')::numeric;
      if team_size < 2 or trunc(team_size) <> team_size or team_size * 2 > p_players or mod(p_players, team_size) <> 0 then
        raise exception 'Invalid team size' using errcode = '22023';
      end if;
      count_places := p_players / team_size;
    end if;
    points := competition->'points';
    if jsonb_typeof(points) is distinct from 'array' or jsonb_array_length(points) <> count_places then
      raise exception 'Invalid point schedule length' using errcode = '22023';
    end if;
    previous := null;
    for point in select value from jsonb_array_elements(points) loop
      if jsonb_typeof(point) <> 'number' then
        raise exception 'Invalid placement point' using errcode = '22023';
      end if;
      current_point := point::numeric;
      if current_point < 0 or current_point > 1.7976931348623157e308::numeric
        or (p_config->>'direction' = 'lowest' and current_point < previous)
        or (p_config->>'direction' = 'highest' and current_point > previous) then
        raise exception 'Invalid placement point' using errcode = '22023';
      end if;
      previous := current_point;
    end loop;
  end loop;
  if p_config->'competitions'->'individual'->'enabled' = 'false'::jsonb
    and p_config->'competitions'->'team'->'enabled' = 'false'::jsonb then
    raise exception 'Enable at least one competition' using errcode = '22023';
  end if;
end;
$$;

create function turn_private.replace_teams(p_season uuid, p_night text, p_teams jsonb, p_config jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  roster_count integer;
  team_size integer;
begin
  if jsonb_typeof(p_teams) is distinct from 'array' then
    raise exception 'Invalid teams' using errcode = '22023';
  end if;
  if p_config->'competitions'->'team'->'enabled' = 'false'::jsonb then
    if jsonb_array_length(p_teams) <> 0 then raise exception 'Team competition is disabled' using errcode = '22023'; end if;
    return;
  end if;
  select count(*) into roster_count from turn_private.roster where season_id = p_season;
  team_size := (p_config->'competitions'->'team'->>'teamSize')::numeric;
  if jsonb_array_length(p_teams) <> roster_count / team_size or exists (
    select 1 from jsonb_array_elements(p_teams) t
    where jsonb_typeof(t->'playerIds') is distinct from 'array' or jsonb_array_length(t->'playerIds') <> team_size
  ) then raise exception 'Invalid team assignments' using errcode = '22023'; end if;
  delete from turn_private.team_members where season_id = p_season and night_id = p_night;
  delete from turn_private.teams where season_id = p_season and night_id = p_night;
  insert into turn_private.teams (season_id, night_id, id, position)
    select p_season, p_night, t->>'id', pos from jsonb_array_elements(p_teams) with ordinality as teams(t, pos);
  insert into turn_private.team_members (season_id, night_id, team_id, player_id, position)
    select p_season, p_night, t->>'id', member, pos
    from jsonb_array_elements(p_teams) t
    cross join lateral jsonb_array_elements_text(t->'playerIds') with ordinality as members(member, pos);
end;
$$;

-- Return the same domain shape for owner and shared reads. Never serialize
-- whole database rows: audit data and authorization fields stay private.
create function turn_private.league_view(p_season uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'name', l.name, 'season', jsonb_strip_nulls(jsonb_build_object(
    'id', s.id, 'name', s.name, 'startDate', s.start_date, 'config', s.config,
    'players', (
      select jsonb_agg(jsonb_build_object('id', r.id, 'name', p.name) order by r.position)
      from turn_private.roster r join turn_private.players p on p.id = r.player_id where r.season_id = s.id
    ),
    'nights', (
      select jsonb_agg(jsonb_build_object(
        'id', n.id, 'number', n.number, 'date', n.date, 'course', n.course,
        'teams', coalesce((
          select jsonb_agg(jsonb_build_object('id', t.id, 'playerIds', (
            select jsonb_agg(m.player_id order by m.position) from turn_private.team_members m
            where (m.season_id, m.night_id, m.team_id) = (t.season_id, t.night_id, t.id)
          )) order by t.position) from turn_private.teams t where (t.season_id, t.night_id) = (s.id, n.id)
        ), '[]'::jsonb),
        'result', (
          select jsonb_build_object(
            'source', r.source, 'finalizedAt', n.finalized_at,
            'individualScores', (select jsonb_object_agg(i.player_id, i.strokes) from turn_private.individual_results i
              where (i.season_id, i.night_id, i.revision) = (r.season_id, r.night_id, r.revision)),
            'teamScores', (select jsonb_object_agg(t.team_id, t.strokes) from turn_private.team_results t
              where (t.season_id, t.night_id, t.revision) = (r.season_id, r.night_id, r.revision))
          ) from turn_private.result_revisions r
          where (r.season_id, r.night_id) = (s.id, n.id) order by r.revision desc limit 1
        )
      ) order by n.number) from turn_private.nights n where n.season_id = s.id
    )
  )))
  from turn_private.seasons s join turn_private.leagues l on l.id = s.league_id where s.id = p_season;
$$;

create function public.turn_create_league(p_league jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  league_id uuid;
  season_id uuid;
  player_id uuid;
  season jsonb := p_league->'season';
  config jsonb := season->'config';
  config_public jsonb;
  competition jsonb;
  kind text;
  player jsonb;
  position integer := 0;
  night jsonb;
  night_number numeric;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if jsonb_typeof(season->'players') is distinct from 'array' or jsonb_typeof(season->'nights') is distinct from 'array'
    or jsonb_array_length(season->'nights') not between 1 and 52 then
    raise exception 'Invalid roster or schedule' using errcode = '22023';
  end if;
  perform turn_private.validate_config(config, jsonb_array_length(season->'players'));
  config_public := jsonb_build_object('direction', config->>'direction', 'tiePolicy', config->>'tiePolicy',
    'assignmentMode', config->>'assignmentMode', 'competitions', '{}'::jsonb);
  foreach kind in array array['individual', 'team'] loop
    competition := config->'competitions'->kind;
    config_public := jsonb_set(config_public, array['competitions', kind], jsonb_strip_nulls(jsonb_build_object(
      'kind', kind, 'enabled', competition->'enabled', 'holes', competition->'holes',
      'teamSize', case when kind = 'team' and competition->'enabled' = 'true'::jsonb then competition->'teamSize' end,
      'points', case when competition->'enabled' = 'true'::jsonb then competition->'points' else '[]'::jsonb end
    )));
  end loop;
  insert into turn_private.leagues (name, commissioner_id) values (btrim(p_league->>'name'), auth.uid()) returning id into league_id;
  insert into turn_private.seasons (league_id, name, start_date, config)
    values (league_id, btrim(season->>'name'), (season->>'startDate')::date, config_public) returning id into season_id;
  for player in select value from jsonb_array_elements(season->'players') loop
    position := position + 1;
    insert into turn_private.players (league_id, name) values (league_id, btrim(player->>'name')) returning id into player_id;
    insert into turn_private.roster values (league_id, season_id, player->>'id', player_id, position);
  end loop;
  for night in select value from jsonb_array_elements(season->'nights') loop
    if jsonb_typeof(night->'number') is distinct from 'number' or night ? 'result' then
      raise exception 'New leagues require unplayed nights with numeric night numbers' using errcode = '22023';
    end if;
    night_number := (night->>'number')::numeric;
    if trunc(night_number) <> night_number or night_number not between 1 and jsonb_array_length(season->'nights') then
      raise exception 'Invalid night number' using errcode = '22023';
    end if;
    insert into turn_private.nights (season_id, id, number, date, course)
      values (season_id, night->>'id', night_number, (night->>'date')::date, nullif(btrim(night->>'course'), ''));
    perform turn_private.replace_teams(season_id, night->>'id', night->'teams', config_public);
  end loop;
  return season_id;
end;
$$;

create function public.turn_list_seasons()
returns table (league_id uuid, league_name text, season_id uuid, season_name text)
language sql stable security definer set search_path = '' as $$
  select l.id, l.name, s.id, s.name from turn_private.leagues l
  join turn_private.seasons s on l.id = s.league_id
  where l.commissioner_id = auth.uid() order by l.name, s.name, s.id;
$$;

create function public.turn_get_owned(p_season uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when turn_private.owns_season(p_season) then jsonb_build_object(
    'league', turn_private.league_view(p_season),
    'nightRevisions', (select jsonb_object_agg(n.id, n.revision) from turn_private.nights n where n.season_id = p_season)
  ) end;
$$;

create function turn_private.lock_night(p_season uuid, p_night text, p_expected integer)
returns turn_private.nights language plpgsql set search_path = '' as $$
declare night turn_private.nights;
begin
  if not turn_private.owns_season(p_season) then
    raise exception 'League not found' using errcode = '42501';
  end if;
  select * into night from turn_private.nights
    where season_id = p_season and id = p_night for update;
  if not found then raise exception 'Night not found' using errcode = '22023'; end if;
  if night.revision is distinct from p_expected then
    raise exception 'Night changed. Reload before saving.' using errcode = 'PT409';
  end if;
  return night;
end;
$$;

create function public.turn_update_night(p_season uuid, p_night text, p_expected integer,
  p_course text, p_date date, p_teams jsonb default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  night turn_private.nights := turn_private.lock_night(p_season, p_night, p_expected);
  config jsonb;
begin
  if night.finalized_at is not null and (night.date is distinct from p_date or p_teams is not null) then
    raise exception 'Finalized dates and teams are locked' using errcode = '22023';
  end if;
  if p_teams is not null then
    select s.config into config from turn_private.seasons s where s.id = p_season;
    perform turn_private.replace_teams(p_season, p_night, p_teams, config);
  end if;
  update turn_private.nights set course = nullif(btrim(p_course), ''), date = p_date, revision = night.revision + 1
    where season_id = p_season and id = p_night;
  return night.revision + 1;
end;
$$;

create function turn_private.validate_scores(p_scores jsonb, p_count integer)
returns void language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(p_scores) is distinct from 'object' then
    raise exception 'Invalid scorecard' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_each(p_scores)) <> p_count or exists (
    select 1 from jsonb_each(p_scores) where case when jsonb_typeof(value) = 'number'
    then value::numeric <= 0 or trunc(value::numeric) <> value::numeric or value::numeric > 1.7976931348623157e308::numeric
    else true end
  ) then raise exception 'Enter a positive whole stroke total for every participant' using errcode = '22023'; end if;
end;
$$;

create function public.turn_record_result(p_season uuid, p_night text, p_expected integer,
  p_individual jsonb, p_team jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  night turn_private.nights := turn_private.lock_night(p_season, p_night, p_expected);
  next_revision integer := night.revision + 1;
  config jsonb;
  entrants integer := 0;
  teams integer := 0;
begin
  select s.config into config from turn_private.seasons s where s.id = p_season;
  if config->'competitions'->'individual'->'enabled' = 'true'::jsonb then
    select count(*) into entrants from turn_private.roster where season_id = p_season;
  end if;
  if config->'competitions'->'team'->'enabled' = 'true'::jsonb then
    select count(*) into teams from turn_private.teams where season_id = p_season and night_id = p_night;
  end if;
  perform turn_private.validate_scores(p_individual, entrants);
  perform turn_private.validate_scores(p_team, teams);
  insert into turn_private.result_revisions (season_id, night_id, revision, recorded_by)
    values (p_season, p_night, next_revision, auth.uid());
  insert into turn_private.individual_results
    select p_season, p_night, next_revision, key, value::double precision from jsonb_each(p_individual);
  insert into turn_private.team_results
    select p_season, p_night, next_revision, key, value::double precision from jsonb_each(p_team);
  update turn_private.nights set finalized_at = coalesce(finalized_at, now()), revision = next_revision
    where season_id = p_season and id = p_night;
  return next_revision;
end;
$$;

create function public.turn_set_share(p_season uuid, p_enabled boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare token text;
begin
  if not turn_private.owns_season(p_season) then raise exception 'League not found' using errcode = '42501'; end if;
  if p_enabled then token := encode(extensions.gen_random_bytes(32), 'hex'); end if;
  update turn_private.seasons set share_digest = extensions.digest(token, 'sha256') where id = p_season;
  return token;
end;
$$;

create function public.turn_get_shared(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select turn_private.league_view(s.id) from turn_private.seasons s
  where length(p_token) = 64 and p_token ~ '^[0-9a-f]+$'
    and s.share_digest = extensions.digest(p_token, 'sha256');
$$;

revoke all on all functions in schema turn_private from public, anon, authenticated, service_role;
revoke all on function public.turn_create_league(jsonb), public.turn_list_seasons(), public.turn_get_owned(uuid),
  public.turn_update_night(uuid, text, integer, text, date, jsonb),
  public.turn_record_result(uuid, text, integer, jsonb, jsonb), public.turn_set_share(uuid, boolean),
  public.turn_get_shared(text) from public, anon, authenticated, service_role;
grant execute on function public.turn_create_league(jsonb), public.turn_list_seasons(), public.turn_get_owned(uuid),
  public.turn_update_night(uuid, text, integer, text, date, jsonb),
  public.turn_record_result(uuid, text, integer, jsonb, jsonb), public.turn_set_share(uuid, boolean) to authenticated;
grant execute on function public.turn_get_shared(text) to anon, authenticated;
