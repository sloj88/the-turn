-- Let the commissioner manage sharing on another device without exposing the
-- secret token or changing the anonymous response.
create or replace function public.turn_get_owned(p_season uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when turn_private.owns_season(p_season) then jsonb_build_object(
    'league', turn_private.league_view(p_season),
    'nightRevisions', (select jsonb_object_agg(n.id, n.revision) from turn_private.nights n where n.season_id = p_season),
    'sharingEnabled', (select s.share_digest is not null from turn_private.seasons s where s.id = p_season)
  ) end;
$$;
