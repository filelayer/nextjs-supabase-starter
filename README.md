# Next.js + Supabase + Filelayer starter

A Next.js app on Supabase where each workspace has its own private files. Members upload and download, share a file with someone outside through a link, take that link back at any time, and admins see which member, or which share link, opened each file.

Sign-in is Supabase Auth. Files are handled by [Filelayer](https://filelayer.dev), an open-source TypeScript library for your users' files, which keeps its records in your Supabase Postgres and the files in Supabase Storage. It is an alpha (`filelayer@1.0.0-alpha.6`): read its [LIMITATIONS.md](https://github.com/filelayer/filelayer/blob/a1-core/packages/a1/LIMITATIONS.md) before you depend on it. Filelayer on Supabase Storage has been tried against a local `supabase start`, not against a hosted Supabase project.

## Why not only Supabase Storage

Supabase Storage is a good place for the bytes, and this starter keeps them there. Filelayer adds what is otherwise left to your code:

- One share link you can take back. Supabase's documentation says: "You can't revoke individual signed URLs." Here, a revoked link stops working on the next request, and the file and its other links stay as they are.
- A record of access your app can show: allowed and refused calls on files, links and uploads, with ids, never file names or contents.
- Access per workspace and role in one place (`lib/filelayer.ts`), instead of policies on `storage.objects`.

## What is in it

- Supabase Auth with email and password, and the session kept fresh by `proxy.ts`.
- `public.workspaces` and `public.memberships` (roles viewer, member, admin, owner), with row level security, and two functions to create a workspace and add a member (`supabase/migrations/`).
- Upload from the browser straight to Supabase Storage, with progress; download through a short-lived URL; share links that expire in 7 days; trash; the record of access for admins and owners.

Who is asking comes from the Supabase session and `public.memberships`, never from the URL, the body or a header. The workspace cookie only says which workspace the user means: without a membership row, there is no access.

Roles are changed only through `public.add_member`. Admins and owners add members. Only an owner gives the owner role, changes an owner's role, or changes another admin's role, and no change leaves a workspace without an owner (`supabase/migrations/20261229000000_member_roles.sql`, tested by `npm run test:db` against `supabase start`).

`add_member` answers "no account with that email" when nobody has signed up with it, so anyone who creates a workspace can learn whether an email has an account. Supabase's own sign-up tells the same while email confirmations are off, as they are locally. If that matters for your app, turn confirmations on and change that answer.

## Run it locally

You need Node 22 or later and Docker.

```sh
git clone https://github.com/filelayer/nextjs-supabase-starter.git
cd nextjs-supabase-starter
npm install
npx supabase start          # Postgres, Auth and Storage in Docker; creates the app-files bucket
cp .env.example .env.local
```

Copy the publishable key and the S3 access keys that `npx supabase status` prints into `.env.local` (or run `npm run env:local`, which writes the whole file from it), then:

```sh
npm run migrate             # Filelayer's tables, in the schema "filelayer"
npm run dev
```

Open http://localhost:3000, create an account, create a workspace and upload a file.

`npm run dev` prints the path of every request it serves, and the path of a share link (`/api/filelayer/l/...`) is the link itself: anyone who reads that output can open the file until the link stops working (revoked, expired, used up). Do not paste it into an issue or a chat. `npm start` does not print requests by default.

## Open in a Codespace

The repository has a [GitHub Codespace](https://codespaces.new/filelayer/nextjs-supabase-starter) configuration (`.devcontainer/devcontainer.json`): Node 24 and Docker, with `npm ci` run when the codespace is created. You need a GitHub account, and the codespace runs on that account's Codespaces hours. Inside it:

```sh
npx supabase start          # the local stack, in Docker inside the codespace
npm run env:local           # writes .env.local from npx supabase status
npm run migrate
npm run dev
```

`npm run env:local` prints the names it writes and never a value, and it does not replace an `.env.local` that is already there. The keys in that file belong to the local stack in the codespace: never use them for a hosted project. Port 3000, the app, is the only one the configuration forwards; the Supabase ports are not forwarded unless you forward one yourself in the Ports tab.

Uploading and downloading files from the browser does not work in a Codespace yet. The browser sends a file straight to Storage and downloads it from there, through URLs signed for the S3_ENDPOINT of `.env.local`, `http://127.0.0.1:54321/storage/v1/s3`: from the browser, that address is your own machine, not the codespace.

## On a hosted Supabase project

Not tried by us yet. What changes: `NEXT_PUBLIC_SUPABASE_URL` and the publishable key of the project; `DATABASE_URL` from its database settings; `S3_ENDPOINT` as `https://<project>.supabase.co/storage/v1/s3`, with `S3_REGION` the project's region and S3 access keys created in its Storage settings; a private bucket named as `S3_BUCKET`; and `npx supabase db push` for the migration. The S3 access keys bypass row level security, so they stay on the server.

## Check it

```sh
npx filelayer check --baseUrl http://localhost:3000
npx filelayer prove_isolation --baseUrl http://localhost:3000
```

`prove_isolation` signs in as two users of two workspaces and tries to reach one's file from the other. It needs the request headers of two real sessions; `node_modules/filelayer/docs/PROVE-ISOLATION.md` explains how to copy them from the browser.

## Deploy

- Run `npm run migrate` before the app starts. Requests never migrate.
- Set `CRON_SECRET` and call `/api/cron/filelayer-jobs` once a day with `Authorization: Bearer <CRON_SECRET>`, to purge the trash and remove abandoned uploads.
- Set `FILELAYER_PUBLIC_URL` to the address people reach the app at.

## Where things are

| | |
|---|---|
| `lib/filelayer.ts` | Who is asking, and where Filelayer keeps records and files |
| `app/api/filelayer/[...path]/route.ts` | Filelayer's handler: every file route |
| `app/files-panel.tsx` | The browser side: upload, list, links, record of access |
| `app/actions.ts` | Sign in, workspaces and members |
| `supabase/migrations/` | Workspaces and memberships, with row level security |
| `proxy.ts` | Refreshes the Supabase session, except on the cleanup route |

## License

Apache-2.0
