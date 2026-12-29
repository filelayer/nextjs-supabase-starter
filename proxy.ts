import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Keeps the Supabase session fresh on every request. It blocks nothing: Filelayer's handler
// refuses a request with no signed-in member of the chosen workspace (401), and a share link
// is opened by anyone holding it, by design.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

export const config = {
  // Everything except Next.js internals, static files and the cleanup route, which checks its
  // own secret (CRON_SECRET).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/cron/filelayer-jobs|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
