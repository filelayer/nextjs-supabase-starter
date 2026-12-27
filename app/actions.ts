"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { WORKSPACE_COOKIE } from "@/lib/filelayer";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function signIn(form: FormData) {
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email: text(form, "email"), password: text(form, "password") });
  redirect(error ? `/login?error=${encodeURIComponent(error.message)}` : "/");
}

export async function signUp(form: FormData) {
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signUp({ email: text(form, "email"), password: text(form, "password") });
  redirect(error ? `/login?error=${encodeURIComponent(error.message)}` : "/");
}

export async function signOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  (await cookies()).delete(WORKSPACE_COOKIE);
  redirect("/login");
}

// The cookie only names the workspace; resolveActor checks the membership on every request.
async function choose(id: string) {
  (await cookies()).set(WORKSPACE_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
}

export async function chooseWorkspace(form: FormData) {
  await choose(text(form, "workspace"));
  redirect("/");
}

export async function createWorkspace(form: FormData) {
  const supabase = await supabaseServer();
  const { data, error } = await supabase.rpc("create_workspace", { workspace_name: text(form, "name") });
  if (error) redirect(`/?error=${encodeURIComponent(error.message)}`);
  await choose(data as string);
  redirect("/");
}

export async function addMember(form: FormData) {
  const supabase = await supabaseServer();
  const workspace = (await cookies()).get(WORKSPACE_COOKIE)?.value ?? "";
  const { error } = await supabase.rpc("add_member", { target_workspace: workspace, member_email: text(form, "email"), member_role: text(form, "role") });
  redirect(error ? `/?error=${encodeURIComponent(error.message)}` : "/?added=1");
}
