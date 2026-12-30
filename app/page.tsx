import Link from "next/link";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { WORKSPACE_COOKIE } from "@/lib/filelayer";
import { addMember, chooseWorkspace, createWorkspace } from "./actions";
import { FilesPanel } from "./files-panel";
import { messageFor } from "@/lib/errors";

type Row = { role: string; workspaces: { id: string; name: string } | null };

export default async function Home({ searchParams }: PageProps<"/">) {
  // Request time only: the Supabase client reads the clock, which a prerender may not.
  await connection();
  const { error, added } = await searchParams;
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth.user) {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Private files for each workspace</h1>
        <p>Upload a file to a workspace and only its members see it. Share it with someone outside through a link, take the link back at any time, and see which member or which link opened each file.</p>
        <Link href="/login" className="underline">Sign in or create an account</Link>
      </section>
    );
  }

  // The user's workspaces, read through row level security.
  const { data } = await supabase.from("memberships").select("role, workspaces(id, name)").eq("user_id", auth.user.id);
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.workspaces);
  const chosen = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  const current = rows.find((r) => r.workspaces!.id === chosen);

  return (
    <div className="space-y-8">
      {messageFor(error) && <p className="text-sm text-red-600">{messageFor(error)}</p>}
      {added && <p className="text-sm">Member added.</p>}

      <section className="flex flex-wrap items-end gap-4">
        {rows.length > 0 && (
          <form action={chooseWorkspace} className="flex items-end gap-2">
            <label className="text-sm">
              Workspace
              <select name="workspace" defaultValue={current?.workspaces!.id} className="ml-2 rounded border px-1 py-0.5">
                {!current && <option value="">Choose one</option>}
                {rows.map((r) => (
                  <option key={r.workspaces!.id} value={r.workspaces!.id}>
                    {r.workspaces!.name} ({r.role})
                  </option>
                ))}
              </select>
            </label>
            <button className="rounded border px-2 py-0.5 text-sm">Open</button>
          </form>
        )}
        <form action={createWorkspace} className="flex items-end gap-2">
          <input name="name" required maxLength={80} placeholder="New workspace" className="rounded border px-2 py-0.5 text-sm" />
          <button className="rounded border px-2 py-0.5 text-sm">Create</button>
        </form>
      </section>

      {!current && <p>Files belong to a workspace. Create one, or open one you belong to.</p>}

      {current && (
        <>
          <FilesPanel canReadAudit={current.role === "admin" || current.role === "owner"} />
          {(current.role === "admin" || current.role === "owner") && (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold">Add a member</h2>
              <form action={addMember} className="flex flex-wrap items-end gap-2">
                <input name="email" type="email" required placeholder="Their account email" className="rounded border px-2 py-0.5 text-sm" />
                <select name="role" defaultValue="member" className="rounded border px-1 py-0.5 text-sm">
                  <option value="viewer">viewer</option>
                  <option value="member">member</option>
                  <option value="admin">admin</option>
                  {current.role === "owner" && <option value="owner">owner</option>}
                </select>
                <button className="rounded border px-2 py-0.5 text-sm">Add</button>
              </form>
            </section>
          )}
        </>
      )}
    </div>
  );
}
