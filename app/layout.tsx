import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { supabaseServer } from "@/lib/supabase/server";
import { signOut } from "./actions";
import "./globals.css";

export const metadata: Metadata = {
  title: "Next.js + Supabase + Filelayer starter",
  description: "Private files per workspace on your Supabase project, with share links you can revoke and a record of access.",
};

// The signed-in user's email and the sign-out button. Reads the session, so it renders on request.
async function Account() {
  // Request time only: the Supabase client reads the clock, which a prerender may not.
  await connection();
  const { data } = await (await supabaseServer()).auth.getUser();
  if (!data.user) return null;
  return (
    <form action={signOut} className="flex items-center gap-3 text-sm">
      <span>{data.user.email}</span>
      <button className="rounded border px-2 py-0.5">Sign out</button>
    </form>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-black/10 px-6 py-3 dark:border-white/15">
          <span className="font-semibold">Files</span>
          <Suspense fallback={null}>
            <Account />
          </Suspense>
        </header>
        <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-8">
          {/* The pages read the session, so they render on request, inside Suspense. */}
          <Suspense fallback={<p className="text-sm opacity-70">Loading...</p>}>{children}</Suspense>
        </main>
      </body>
    </html>
  );
}
