-- Club roles and team roles sit beside profiles.role. The single role column stays.

create table if not exists profile_club_roles (
  profile_id uuid not null references profiles(id) on delete cascade,
  role text not null check (role in ('admin', 'coach')),
  primary key (profile_id, role)
);

create table if not exists team_roles (
  profile_id uuid not null references profiles(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  role text not null check (role in ('player', 'coach')),
  primary key (profile_id, team_id, role)
);

insert into profile_club_roles (profile_id, role)
select id, 'admin' from profiles where role = 'admin'
on conflict do nothing;

insert into profile_club_roles (profile_id, role)
select id, 'coach' from profiles where role = 'coach'
on conflict do nothing;

insert into team_roles (profile_id, team_id, role)
select team_members.profile_id, team_members.team_id, 'player'
from team_members
join profiles on profiles.id = team_members.profile_id
where profiles.role = 'player'
on conflict do nothing;
