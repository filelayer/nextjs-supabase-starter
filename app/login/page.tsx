import { signIn, signUp } from "../actions";
import { messageFor } from "@/lib/errors";

export default async function Login({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <section className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <form className="space-y-3">
        <input name="email" type="email" required placeholder="Email" className="w-full rounded border px-2 py-1" />
        <input name="password" type="password" required minLength={6} placeholder="Password" className="w-full rounded border px-2 py-1" />
        <div className="flex gap-2">
          <button formAction={signIn} className="rounded border px-3 py-1">Sign in</button>
          <button formAction={signUp} className="rounded border px-3 py-1">Create account</button>
        </div>
      </form>
      {messageFor(error) && <p className="text-sm text-red-600">{messageFor(error)}</p>}
    </section>
  );
}
