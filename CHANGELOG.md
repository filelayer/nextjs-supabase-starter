# Changelog

## No Codespace configuration for now (unreleased)

The Codespace configuration added in the entry below is gone, with its checks and the README section that invited you to open one. When a codespace was created from it on 31 December 2026, it did not start: GitHub opened it in recovery mode, because the image and the Docker feature were named by a tag and a digest together. With the names fixed by hand inside that codespace it started, but the starter still could not be used there. The Codespaces port forwarding hands the app an Origin of `http://localhost:3000`, so Next.js refused the sign-up form and Filelayer refused the upload as a change from another site. And an upload cannot reach Storage there: the browser is sent to `http://127.0.0.1:54321`, which is its own machine, and when port 54321 is forwarded as a private port instead, the app's own server gets a 401 from it. Making uploads work there needs the server to reach Storage at one address and sign URLs for the browser at another, which this starter does not do. Until it does, run it on your machine as the README says.

`npm run env:local` stays: it writes `.env.local` from the local stack on any machine, and its checks now run from `scripts/local-env-check.mjs`.

## Open in a Codespace (unreleased)

The starter can now be opened in a GitHub Codespace. The configuration in `.devcontainer/devcontainer.json` uses a Node 24 image and the Docker feature, both pinned by version and digest, and runs `npm ci` when the codespace is created, which also installs the Supabase CLI at the version in `package-lock.json`. Nothing else runs on its own: you start the Supabase stack yourself with `npx supabase start`.

`npm run env:local` is new, inside a Codespace or not. It reads `npx supabase status -o env` and writes `.env.local` with every name the app reads, a random `CRON_SECRET`, and `FILELAYER_PUBLIC_URL` set to the forwarded address of port 3000 in a Codespace or `http://localhost:3000` elsewhere. It prints names only, writes the file readable by its owner only, and refuses to replace an `.env.local` that is already there.

The configuration forwards only port 3000. The ports of the local Supabase stack, 54321 to 54327, are set not to be forwarded automatically when they start listening; someone can still forward one by hand in the Ports tab.

Uploading and downloading files from the browser does not work in a Codespace in this version: the signed upload and download URLs point at `http://127.0.0.1:54321`, which from the browser is the user's own machine. The README says so.

`npm run env:local` first shipped with a check for being run directly that compared `import.meta.url` with `file://` plus the script path. In a folder with a space in its name, or through a symlink, the two never matched, and the script ended with exit code 0 having done nothing. It now compares with the file URL of the real path, and the checks run it from a folder with a space.

`node scripts/ci-smoke.mjs`, which CI runs, now also checks these: the image and the feature are pinned by digest, the only lifecycle command is `npm ci`, nothing is downloaded and piped into a shell, only port 3000 is forwarded, `.env*` stays out of git, and `env:local` maps every name, builds the right public URL and never overwrites the file.
