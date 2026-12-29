// The role rules of public.add_member (supabase/migrations), against a local `supabase start`.
// Each case calls the function the way the app does: as the role "authenticated", with the
// caller's id in request.jwt.claims, so auth.uid() is what Supabase gives it.
//
//   supabase start && supabase db reset
//   npm run test:db
//
// SUPABASE_DB_URL overrides the local default. The test makes its own users and workspaces
// and deletes them at the end.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const url = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const admin = new pg.Client({ connectionString: url });
const users = {};
const workspaces = [];
const tag = randomUUID().slice(0, 8);

const email = (name) => `${name}-${tag}@member-roles.test`;

async function makeUser(name) {
  const id = randomUUID();
  await admin.query("insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')", [id, email(name)]);
  users[name] = id;
  return id;
}

// A workspace with these members, made directly: the cases test add_member, not this setup.
async function workspace(members) {
  const { rows } = await admin.query("insert into public.workspaces (name) values ($1) returning id", [`ws-${tag}`]);
  const id = rows[0].id;
  workspaces.push(id);
  for (const [name, role] of Object.entries(members)) {
    await admin.query("insert into public.memberships (workspace_id, user_id, role) values ($1, $2, $3)", [id, users[name], role]);
  }
  return id;
}

const roleOf = async (ws, name) =>
  (await admin.query("select role from public.memberships where workspace_id = $1 and user_id = $2", [ws, users[name]])).rows[0]?.role;

// One call as `caller`, in its own transaction on its own connection unless one is given.
async function asUser(caller, sql, params, client) {
  const own = !client;
  const c = client ?? new pg.Client({ connectionString: url });
  if (own) await c.connect();
  try {
    await c.query("begin");
    await c.query("set local role authenticated");
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: users[caller], role: "authenticated" })]);
    await c.query(sql, params);
    await c.query("commit");
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    if (own) await c.end();
  }
}

const addMember = (caller, ws, target, role) =>
  asUser(caller, "select public.add_member($1, $2, $3)", [ws, email(target), role]);

const refused = (message) => (e) => e.message === message;

before(async () => {
  await admin.connect();
  for (const name of ["owner", "owner2", "admin", "admin2", "member", "outsider"]) await makeUser(name);
});

after(async () => {
  if (workspaces.length) await admin.query("delete from public.workspaces where id = any($1)", [workspaces]);
  await admin.query("delete from auth.users where id = any($1)", [Object.values(users)]);
  await admin.end();
});

test("an admin cannot demote the owner", async () => {
  const ws = await workspace({ owner: "owner", admin: "admin" });
  await assert.rejects(addMember("admin", ws, "owner", "viewer"), refused("only an owner changes the role of an owner"));
  assert.equal(await roleOf(ws, "owner"), "owner");
});

test("an admin cannot change another admin", async () => {
  const ws = await workspace({ owner: "owner", admin: "admin", admin2: "admin" });
  await assert.rejects(addMember("admin", ws, "admin2", "viewer"), refused("only an owner changes the role of another admin"));
  assert.equal(await roleOf(ws, "admin2"), "admin");
});

test("the only owner cannot demote themselves", async () => {
  const ws = await workspace({ owner: "owner", admin: "admin" });
  await assert.rejects(addMember("owner", ws, "owner", "admin"), refused("a workspace keeps at least one owner"));
  assert.equal(await roleOf(ws, "owner"), "owner");
});

test("an admin cannot give the owner role", async () => {
  const ws = await workspace({ owner: "owner", admin: "admin", member: "member" });
  await assert.rejects(addMember("admin", ws, "member", "owner"), refused("only an owner gives the owner role"));
  assert.equal(await roleOf(ws, "member"), "member");
});

test("a member cannot add anyone", async () => {
  const ws = await workspace({ owner: "owner", member: "member" });
  await assert.rejects(addMember("member", ws, "outsider", "viewer"), refused("only admins and owners add members"));
  assert.equal(await roleOf(ws, "outsider"), undefined);
});

test("what stays allowed: an admin adds a member and changes their own role", async () => {
  const ws = await workspace({ owner: "owner", admin: "admin" });
  await addMember("admin", ws, "outsider", "member");
  assert.equal(await roleOf(ws, "outsider"), "member");
  await addMember("admin", ws, "admin", "member");
  assert.equal(await roleOf(ws, "admin"), "member");
});

test("what stays allowed: an owner changes an admin, and one of two owners steps down", async () => {
  const ws = await workspace({ owner: "owner", owner2: "owner", admin: "admin" });
  await addMember("owner", ws, "admin", "viewer");
  assert.equal(await roleOf(ws, "admin"), "viewer");
  await addMember("owner2", ws, "owner2", "admin");
  assert.equal(await roleOf(ws, "owner2"), "admin");
  assert.equal(await roleOf(ws, "owner"), "owner");
});

// Two owners demote each other at once. Without the row lock both see themselves and the
// other still owners and both succeed, leaving none. The test holds the first call's transaction open and
// checks that the second one is waiting on a lock before letting the first commit, so the
// race is reached rather than missed by timing.
test("two owners demoting each other at once leave one owner", async () => {
  const ws = await workspace({ owner: "owner", owner2: "owner" });
  const a = new pg.Client({ connectionString: url });
  const b = new pg.Client({ connectionString: url });
  await a.connect();
  await b.connect();
  try {
    await a.query("begin");
    await a.query("set local role authenticated");
    await a.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: users.owner, role: "authenticated" })]);
    await a.query("select public.add_member($1, $2, 'admin')", [ws, email("owner2")]);

    const { rows } = await b.query("select pg_backend_pid() as pid");
    const second = asUser("owner2", "select public.add_member($1, $2, 'admin')", [ws, email("owner")], b).then(
      () => "ok",
      (e) => e.message,
    );

    let waiting = false;
    for (let i = 0; i < 50 && !waiting; i++) {
      await new Promise((r) => setTimeout(r, 100));
      const w = await admin.query("select wait_event_type from pg_stat_activity where pid = $1", [rows[0].pid]);
      waiting = w.rows[0]?.wait_event_type === "Lock";
    }
    await a.query("commit");
    const result = await second;

    const owners = await admin.query("select count(*)::int as n from public.memberships where workspace_id = $1 and role = 'owner'", [ws]);
    assert.equal(owners.rows[0].n, 1, "owners left in the workspace");
    // By the time the second call holds the lock, its caller is no longer an owner.
    assert.equal(result, "only an owner changes the role of an owner");
    assert.equal(waiting, true, "the second call did not wait for the first");
  } finally {
    await a.end();
    await b.end();
  }
});
