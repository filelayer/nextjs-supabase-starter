-- add_member, again, with the rules for changing a role someone already has. The first
-- version (20261228000000_workspaces.sql) changed any existing role without looking at it,
-- so an admin could demote the owner. A database that ran it gets this version here.
--
-- The rules:
--   - only admins and owners add members or change roles;
--   - only an owner gives the owner role;
--   - only an owner changes the role of an owner;
--   - only an owner changes the role of another admin (an admin may change their own);
--   - no change leaves a workspace without an owner.
--
-- Every call locks the workspace's row first, so two changes to the same workspace run one
-- after the other: two owners demoting each other at once cannot both pass the last rule.
create or replace function public.add_member(target_workspace uuid, member_email text, member_role text) returns void
  language plpgsql security definer set search_path = ''
  as $$
declare caller_role text; target_user uuid; target_role text;
begin
  perform 1 from public.workspaces where id = target_workspace for update;
  select role into caller_role from public.memberships where workspace_id = target_workspace and user_id = auth.uid();
  if caller_role is null or caller_role not in ('admin', 'owner') then raise exception 'only admins and owners add members'; end if;
  if member_role is null or member_role not in ('viewer', 'member', 'admin', 'owner') then raise exception 'unknown role'; end if;
  if member_role = 'owner' and caller_role <> 'owner' then raise exception 'only an owner gives the owner role'; end if;
  select id into target_user from auth.users where lower(email) = lower(member_email);
  if target_user is null then raise exception 'no account with that email: ask them to sign up first'; end if;
  select role into target_role from public.memberships where workspace_id = target_workspace and user_id = target_user;
  if target_role = 'owner' and caller_role <> 'owner' then raise exception 'only an owner changes the role of an owner'; end if;
  if target_role = 'admin' and caller_role <> 'owner' and target_user <> auth.uid() then
    raise exception 'only an owner changes the role of another admin';
  end if;
  if target_role = 'owner' and member_role <> 'owner' and not exists (
    select 1 from public.memberships
    where workspace_id = target_workspace and role = 'owner' and user_id <> target_user
  ) then raise exception 'a workspace keeps at least one owner'; end if;
  insert into public.memberships (workspace_id, user_id, role) values (target_workspace, target_user, member_role)
    on conflict (workspace_id, user_id) do update set role = excluded.role;
end $$;

-- create or replace keeps the grants; set them again so this file says them in full.
revoke execute on function public.add_member(uuid, text, text) from public, anon;
grant execute on function public.add_member(uuid, text, text) to authenticated;
