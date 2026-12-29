import { filelayer, s3 } from "filelayer";
import { Pool } from "pg";
import { cookies } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";

export const WORKSPACE_COOKIE = "workspace";

// Who is asking: the Supabase user of this session, in the workspace they chose, with their
// role there from public.memberships. The workspace cookie only says which one they mean:
// without a membership row for this user, there is no actor and every file route answers 401.
async function resolveActor() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser(); // checked by Supabase Auth, not read from the cookie
  const workspace = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  if (!data.user || !workspace) return null;
  const { data: membership } = await supabase
    .from("memberships")
    .select("role")
    .eq("workspace_id", workspace)
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (!membership) return null;
  return { user: data.user.id, workspace, role: membership.role as "viewer" | "member" | "admin" | "owner" };
}

// Filelayer keeps its records in this Supabase project's Postgres (schema "filelayer", none in
// public) and the files in Supabase Storage, through its S3 endpoint. The S3 keys bypass row
// level security, so they stay on the server: the check that applies is Filelayer's.
export const fl = filelayer({
  database: new Pool({ connectionString: process.env.DATABASE_URL }),
  storage: s3({
    endpoint: process.env.S3_ENDPOINT!, // https://<project>.supabase.co/storage/v1/s3
    bucket: process.env.S3_BUCKET!,
    region: process.env.S3_REGION!,
    accessKeyId: process.env.S3_ACCESS_KEY_ID!,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
    // Supabase Storage addresses objects as <endpoint>/<bucket>/<key>, under its base path.
    pathStyle: true,
  }),
  publicUrl: process.env.FILELAYER_PUBLIC_URL,
  // Migrated in the deploy step (npm run migrate), never on a request.
  migrations: "deploy",
  resolveActor,
});
