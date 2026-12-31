# Changelog

## Open in a Codespace (unreleased)

The starter can now be opened in a GitHub Codespace. The configuration in `.devcontainer/devcontainer.json` uses a Node 24 image and the Docker feature, both pinned by version and digest, and runs `npm ci` when the codespace is created, which also installs the Supabase CLI at the version in `package-lock.json`. Nothing else runs on its own: you start the Supabase stack yourself with `npx supabase start`.

`npm run env:local` is new, inside a Codespace or not. It reads `npx supabase status -o env` and writes `.env.local` with every name the app reads, a random `CRON_SECRET`, and `FILELAYER_PUBLIC_URL` set to the forwarded address of port 3000 in a Codespace or `http://localhost:3000` elsewhere. It prints names only, writes the file readable by its owner only, and refuses to replace an `.env.local` that is already there.

Only port 3000 is forwarded. The ports of the local Supabase stack, 54321 to 54327, are set not to be forwarded when they start listening, so the stack is reached only from inside the codespace.

`node scripts/ci-smoke.mjs`, which CI runs, now also checks these: the image and the feature are pinned by digest, the only lifecycle command is `npm ci`, nothing is downloaded and piped into a shell, only port 3000 is forwarded, `.env*` stays out of git, and `env:local` maps every name, builds the right public URL and never overwrites the file.
