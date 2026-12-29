-- Workspaces and who belongs to them, with their role. This is the app's own data:
-- Filelayer reads it only through resolveActor (lib/filelayer.ts) and keeps its own
-- tables in the schema "filelayer", created by npm run migrate.

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.memberships (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('viewer', 'member', 'admin', 'owner')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

alter table public.workspaces enable row level security;
alter table public.memberships enable row level security;

-- The workspaces of the signed-in user. Security definer, so the policies below can use it
-- without reading memberships through their own policy.
create function public.my_workspace_ids() returns setof uuid
  language sql stable security definer set search_path = ''
  as $$ select workspace_id from public.memberships where user_id = auth.uid() $$;

create policy "members read their workspaces" on public.workspaces
  for select to authenticated using (id in (select public.my_workspace_ids()));

create policy "members read the members of their workspaces" on public.memberships
  for select to authenticated using (workspace_id in (select public.my_workspace_ids()));

-- No insert, update or delete policy: changes go through the two functions below,
-- which check the caller's role themselves.

-- A new workspace, with the caller as its owner.
create function public.create_workspace(workspace_name text) returns uuid
  language plpgsql security definer set search_path = ''
  as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.workspaces (name) values (workspace_name) returning id into new_id;
  insert into public.memberships (workspace_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end $$;

-- Add a user who already has an account, or change their role. Admins and owners only;
-- only an owner gives the owner role.
create function public.add_member(target_workspace uuid, member_email text, member_role text) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare caller_role text; target_user uuid;
begin
  select role into caller_role from public.memberships where workspace_id = target_workspace and user_id = auth.uid();
  if caller_role is null or caller_role not in ('admin', 'owner') then raise exception 'only admins and owners add members'; end if;
  if member_role = 'owner' and caller_role <> 'owner' then raise exception 'only an owner gives the owner role'; end if;
  select id into target_user from auth.users where lower(email) = lower(member_email);
  if target_user is null then raise exception 'no account with that email: ask them to sign up first'; end if;
  insert into public.memberships (workspace_id, user_id, role) values (target_workspace, target_user, member_role)
    on conflict (workspace_id, user_id) do update set role = excluded.role;
end $$;

revoke execute on function public.my_workspace_ids() from public, anon;
revoke execute on function public.create_workspace(text) from public, anon;
revoke execute on function public.add_member(uuid, text, text) from public, anon;
grant execute on function public.my_workspace_ids() to authenticated;
grant execute on function public.create_workspace(text) to authenticated;
grant execute on function public.add_member(uuid, text, text) to authenticated;
