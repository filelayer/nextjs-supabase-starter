# Next.js + Supabase + Filelayer starter

A Next.js app on Supabase where each workspace has its own private files. Members upload and download, share a file with someone outside through a link, take that link back at any time, and admins see which member, or which share link, opened each file.

Sign-in is Supabase Auth. Files are handled by [Filelayer](https://filelayer.dev), an open-source TypeScript library for your users' files, which keeps its records in your Supabase Postgres and the files in Supabase Storage. It is an alpha (`filelayer@1.0.0-alpha.6`): read its [LIMITATIONS.md](https://github.com/filelayer/filelayer/blob/a1-core/packages/a1/LIMITATIONS.md) before you depend on it. Filelayer on Supabase Storage has been tried against a local `supabase start`, not against a hosted Supabase project.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffilelayer%2Fnextjs-supabase-starter&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,DATABASE_URL,S3_ENDPOINT,S3_BUCKET,S3_REGION,S3_ACCESS_KEY_ID,S3_SECRET_ACCESS_KEY,CRON_SECRET&envDescription=The%20URL%2C%20keys%2C%20database%20and%20Storage%20S3%20settings%20of%20a%20hosted%20Supabase%20project%2C%20and%20a%20secret%20for%20the%20daily%20cleanup.&envLink=https%3A%2F%2Fgithub.com%2Ffilelayer%2Fnextjs-supabase-starter%23deploy-on-vercel&project-name=filelayer-supabase-starter&repository-name=filelayer-supabase-starter)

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

Copy the publishable key and the S3 access keys that `npx supabase status` prints into `.env.local`, then:

```sh
npm run migrate             # Filelayer's tables, in the schema "filelayer"
npm run dev
```

Open http://localhost:3000, create an account, create a workspace and upload a file.

## On a hosted Supabase project

Not tried by us yet. What changes: `NEXT_PUBLIC_SUPABASE_URL` and the publishable key of the project; `DATABASE_URL` from its database settings; `S3_ENDPOINT` as `https://<project>.supabase.co/storage/v1/s3`, with `S3_REGION` the project's region and S3 access keys created in its Storage settings; a private bucket named as `S3_BUCKET`; and `npx supabase db push` for the migration. The S3 access keys bypass row level security, so they stay on the server.

## Check it

```sh
npx filelayer check --baseUrl http://localhost:3000
npx filelayer prove_isolation --baseUrl http://localhost:3000
```

`prove_isolation` signs in as two users of two workspaces and tries to reach one's file from the other. It needs the request headers of two real sessions; `node_modules/filelayer/docs/PROVE-ISOLATION.md` explains how to copy them from the browser.

## Deploy

- Run `npm run migrate` before the app starts. Requests never migrate. On Vercel, the `vercel.json` in this repository makes it part of the build.
- Set `CRON_SECRET` and call `/api/cron/filelayer-jobs` once a day with `Authorization: Bearer <CRON_SECRET>`, to purge the trash and remove abandoned uploads. On Vercel, the `vercel.json` in this repository does it, once a day in the 04:00 UTC hour (within that hour on the Hobby plan); Vercel sends the `CRON_SECRET` you set as that header.
- Set `FILELAYER_PUBLIC_URL` to the address people reach the app at. On Vercel it can stay unset: see below.

### Deploy on Vercel

The button above deploys the starter against a hosted Supabase project, which we have not tried yet (see [On a hosted Supabase project](#on-a-hosted-supabase-project)). Before you press it, in that project: run `npx supabase db push` for the workspaces and memberships, create a private bucket, and create S3 access keys in its Storage settings. The button then asks for the values listed there and for a `CRON_SECRET` of your choice. The build runs `npm run migrate` against `DATABASE_URL`; a preview build does not migrate unless `FILELAYER_MIGRATE_PREVIEW=1`.

`FILELAYER_PUBLIC_URL` can stay unset there: the starter then uses the project's production domain, which Vercel gives it as `VERCEL_PROJECT_PRODUCTION_URL`. Uploads and other changes are accepted only from that address, so a preview deployment refuses them until you add its address to `FILELAYER_ALLOWED_ORIGINS` (comma-separated). If people reach the app at another domain, set `FILELAYER_PUBLIC_URL` to it.

## Where things are

| | |
|---|---|
| `lib/filelayer.ts` | Who is asking, and where Filelayer keeps records and files |
| `lib/public-url.ts` | The app's public address: share links, and where changes are accepted from |
| `app/api/filelayer/[...path]/route.ts` | Filelayer's handler: every file route |
| `app/files-panel.tsx` | The browser side: upload, list, links, record of access |
| `app/actions.ts` | Sign in, workspaces and members |
| `supabase/migrations/` | Workspaces and memberships, with row level security |
| `proxy.ts` | Refreshes the Supabase session, except on the cleanup route |

## License

Apache-2.0
