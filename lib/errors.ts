// What the pages show for ?error=. The URL carries a code, never a sentence: a link can only
// choose one of these messages, not write its own on the app's page.
export const ERRORS = {
  "sign-in": "Wrong email or password.",
  "sign-up": "Could not create the account. Check the email, and use a password of at least 6 characters.",
  "not-admin": "Only admins and owners add members.",
  "owner-gives-owner": "Only an owner gives the owner role.",
  "owner-changes-owner": "Only an owner changes the role of an owner.",
  "owner-changes-admin": "Only an owner changes the role of another admin.",
  "last-owner": "A workspace keeps at least one owner.",
  "no-account": "No account with that email: ask them to sign up first.",
  "bad-role": "Unknown role.",
  failed: "That did not work. Try again.",
} as const;

export type ErrorCode = keyof typeof ERRORS;

// The database functions in supabase/migrations raise these messages.
const FROM_DATABASE: Record<string, ErrorCode> = {
  "only admins and owners add members": "not-admin",
  "only an owner gives the owner role": "owner-gives-owner",
  "only an owner changes the role of an owner": "owner-changes-owner",
  "only an owner changes the role of another admin": "owner-changes-admin",
  "a workspace keeps at least one owner": "last-owner",
  "no account with that email: ask them to sign up first": "no-account",
  "unknown role": "bad-role",
};

export const codeFor = (message: string): ErrorCode => FROM_DATABASE[message] ?? "failed";

export const messageFor = (code: unknown): string | null =>
  typeof code === "string" ? (Object.hasOwn(ERRORS, code) ? ERRORS[code as ErrorCode] : ERRORS.failed) : null;
