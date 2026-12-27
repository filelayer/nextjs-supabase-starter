import type { Metadata } from "next";
import { supabaseServer } from "@/lib/supabase/server";
import { signOut } from "./actions";
import "./globals.css";

export const metadata: Metadata = {
  title: "Next.js + Supabase + Filelayer starter",
  description: "Private files per workspace on your Supabase project, with share links you can revoke and a record of access.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { data } = await (await supabaseServer()).auth.getUser();
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-black/10 px-6 py-3 dark:border-white/15">
          <span className="font-semibold">Files</span>
          {data.user && (
            <form action={signOut} className="flex items-center gap-3 text-sm">
              <span>{data.user.email}</span>
              <button className="rounded border px-2 py-0.5">Sign out</button>
            </form>
          )}
        </header>
        <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
