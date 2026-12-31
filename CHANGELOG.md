# Changelog

## Open in a Codespace (unreleased)

The starter can now be opened in a GitHub Codespace. The configuration in `.devcontainer/devcontainer.json` uses a Node 24 image and the Docker feature, both pinned by version and digest, and runs `npm ci` when the codespace is created, which also installs the Supabase CLI at the version in `package-lock.json`. Nothing else runs on its own: you start the Supabase stack yourself with `npx supabase start`.

`npm run env:local` is new, inside a Codespace or not. It reads `npx supabase status -o env` and writes `.env.local` with every name the app reads, a random `CRON_SECRET`, and `FILELAYER_PUBLIC_URL` set to the forwarded address of port 3000 in a Codespace or `http://localhost:3000` elsewhere. It prints names only, writes the file readable by its owner only, and refuses to replace an `.env.local` that is already there.

The configuration forwards only port 3000. The ports of the local Supabase stack, 54321 to 54327, are set not to be forwarded automatically when they start listening; someone can still forward one by hand in the Ports tab.

Uploading and downloading files from the browser does not work in a Codespace in this version: the signed upload and download URLs point at `http://127.0.0.1:54321`, which from the browser is the user's own machine. The README says so.

`npm run env:local` first shipped with a check for being run directly that compared `import.meta.url` with `file://` plus the script path. In a folder with a space in its name, or through a symlink, the two never matched, and the script ended with exit code 0 having done nothing. It now compares with the file URL of the real path, and the checks run it from a folder with a space.

`node scripts/ci-smoke.mjs`, which CI runs, now also checks these: the image and the feature are pinned by digest, the only lifecycle command is `npm ci`, nothing is downloaded and piped into a shell, only port 3000 is forwarded, `.env*` stays out of git, and `env:local` maps every name, builds the right public URL and never overwrites the file.
