-- Apply on empty policies only. Hosted policies were not dumped (no supabase CLI / DB URL).

create or replace function public.is_club_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from profile_club_roles
    where profile_id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_club_coach()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from profile_club_roles
    where profile_id = auth.uid() and role = 'coach'
  );
$$;

create or replace function public.coaches_team(tid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_club_admin()
    or public.is_club_coach()
    or exists (
      select 1 from team_roles
      where profile_id = auth.uid() and team_id = tid and role = 'coach'
    );
$$;

create or replace function public.accept_invite(invite_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.invites%rowtype;
  uid uuid := auth.uid();
  user_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  job_role text;
begin
  if uid is null then
    raise exception 'not signed in';
  end if;

  select * into inv from public.invites where token = invite_token for update;
  if not found then
    raise exception 'invalid invite';
  end if;
  if inv.status is distinct from 'pending' then
    raise exception 'invite not pending';
  end if;
  if lower(trim(inv.email)) is distinct from user_email then
    raise exception 'email mismatch';
  end if;

  job_role := coalesce(inv.role, 'player');

  if job_role = 'admin' or (job_role = 'coach' and inv.team_id is null) then
    insert into public.profile_club_roles (profile_id, role)
    values (uid, job_role)
    on conflict do nothing;
  elsif inv.team_id is not null and job_role in ('player', 'coach') then
    insert into public.team_members (team_id, profile_id)
    select inv.team_id, uid
    where not exists (
      select 1 from public.team_members
      where team_id = inv.team_id and profile_id = uid
    );
    insert into public.team_roles (profile_id, team_id, role)
    values (uid, inv.team_id, job_role)
    on conflict do nothing;
  else
    raise exception 'invalid invite';
  end if;

  update public.invites set status = 'accepted' where id = inv.id;
  if not found then
    raise exception 'failed to mark invite used';
  end if;
end;
$$;

revoke all on function public.accept_invite(text) from public;
grant execute on function public.accept_invite(text) to authenticated;

alter table public.invites enable row level security;
alter table public.profile_club_roles enable row level security;
alter table public.team_roles enable row level security;
alter table public.team_members enable row level security;
alter table public.events enable row level security;
alter table public.event_signups enable row level security;
alter table public.blackout_dates enable row level security;
alter table public.at_bats enable row level security;
alter table public.pitches enable row level security;
alter table public.base_states enable row level security;
alter table public.scoring_sessions enable row level security;
alter table public.game_lineups enable row level security;
alter table public.opponent_lineups enable row level security;
alter table public.opponent_players enable row level security;

create policy invites_select on public.invites for select to authenticated using (true);
create policy invites_insert on public.invites for insert to authenticated
  with check (public.is_club_admin() or public.is_club_coach());
create policy invites_update on public.invites for update to authenticated
  using (public.is_club_admin())
  with check (public.is_club_admin());

create policy club_roles_select on public.profile_club_roles for select to authenticated using (true);
create policy club_roles_admin_write on public.profile_club_roles for all to authenticated
  using (public.is_club_admin())
  with check (public.is_club_admin());

create policy team_roles_select on public.team_roles for select to authenticated using (true);
create policy team_roles_admin_write on public.team_roles for all to authenticated
  using (public.is_club_admin())
  with check (public.is_club_admin());

create policy team_members_select on public.team_members for select to authenticated using (true);
create policy team_members_admin_write on public.team_members for all to authenticated
  using (public.is_club_admin())
  with check (public.is_club_admin());

create policy events_select on public.events for select to authenticated using (true);
create policy events_admin_write on public.events for all to authenticated
  using (public.is_club_admin())
  with check (public.is_club_admin());

create policy signups_select on public.event_signups for select to authenticated using (true);
create policy signups_own_write on public.event_signups for all to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

create policy blackouts_own on public.blackout_dates for all to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

create policy scoring_sessions_select on public.scoring_sessions for select to authenticated using (true);
create policy scoring_sessions_write on public.scoring_sessions for all to authenticated
  using (public.coaches_team((select team_id from public.events where id = event_id)))
  with check (public.coaches_team((select team_id from public.events where id = event_id)));

create policy at_bats_select on public.at_bats for select to authenticated using (true);
create policy at_bats_write on public.at_bats for all to authenticated
  using (public.coaches_team((
    select events.team_id from public.scoring_sessions
    join public.events on events.id = scoring_sessions.event_id
    where scoring_sessions.id = session_id
  )))
  with check (public.coaches_team((
    select events.team_id from public.scoring_sessions
    join public.events on events.id = scoring_sessions.event_id
    where scoring_sessions.id = session_id
  )));

create policy pitches_select on public.pitches for select to authenticated using (true);
create policy pitches_write on public.pitches for all to authenticated
  using (public.coaches_team((
    select events.team_id from public.scoring_sessions
    join public.events on events.id = scoring_sessions.event_id
    where scoring_sessions.id = session_id
  )))
  with check (public.coaches_team((
    select events.team_id from public.scoring_sessions
    join public.events on events.id = scoring_sessions.event_id
    where scoring_sessions.id = session_id
  )));

create policy base_states_select on public.base_states for select to authenticated using (true);
create policy base_states_write on public.base_states for all to authenticated
  using (public.coaches_team((
    select events.team_id from public.scoring_sessions
    join public.events on events.id = scoring_sessions.event_id
    where scoring_sessions.id = session_id
  )))
  with check (public.coaches_team((
    select events.team_id from public.scoring_sessions
    join public.events on events.id = scoring_sessions.event_id
    where scoring_sessions.id = session_id
  )));

create policy game_lineups_select on public.game_lineups for select to authenticated using (true);
create policy game_lineups_write on public.game_lineups for all to authenticated
  using (public.coaches_team((select team_id from public.events where id = event_id)))
  with check (public.coaches_team((select team_id from public.events where id = event_id)));

create policy opponent_lineups_select on public.opponent_lineups for select to authenticated using (true);
create policy opponent_lineups_write on public.opponent_lineups for all to authenticated
  using (public.coaches_team((select team_id from public.events where id = event_id)))
  with check (public.coaches_team((select team_id from public.events where id = event_id)));

create policy opponent_players_select on public.opponent_players for select to authenticated using (true);
create policy opponent_players_write on public.opponent_players for all to authenticated
  using (public.is_club_admin() or public.is_club_coach() or exists (
    select 1 from team_roles where profile_id = auth.uid() and role = 'coach'
  ))
  with check (public.is_club_admin() or public.is_club_coach() or exists (
    select 1 from team_roles where profile_id = auth.uid() and role = 'coach'
  ));
