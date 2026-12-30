"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient, type AuditEvent, type FileObject, type Share } from "filelayer/client";

// The browser client talks to the handler mounted at /api/filelayer. Every call carries the
// Supabase session cookie; the server decides who is asking (lib/filelayer.ts, resolveActor).
const fl = createClient();

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function FilesPanel({ canReadAudit }: { canReadAudit: boolean }) {
  const [files, setFiles] = useState<FileObject[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [access, setAccess] = useState<"workspace" | "private">("workspace");

  const refresh = useCallback(async () => {
    try {
      setFiles((await fl.files.list({ limit: 50 })).files);
      setError(null);
    } catch (e) {
      setError(message(e));
    }
  }, []);

  // The first list, when the panel opens. After an upload or a change, refresh() lists again.
  useEffect(() => {
    let live = true;
    fl.files.list({ limit: 50 }).then(
      (page) => live && setFiles(page.files),
      (e) => live && setError(message(e)),
    );
    return () => {
      live = false;
    };
  }, []);

  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    try {
      // The bytes go straight to storage; the server only signs the upload.
      await fl.files.upload(file, { access, onProgress: (sent, total) => setProgress(`${Math.round((sent / total) * 100)}%`) });
      input.value = "";
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Files of this workspace</h1>
        <div className="flex flex-wrap items-center gap-3">
          <input type="file" onChange={(e) => void upload(e.currentTarget)} className="text-sm" />
          <label className="text-sm">
            Visible to{" "}
            <select value={access} onChange={(e) => setAccess(e.target.value as "workspace" | "private")} className="rounded border px-1 py-0.5">
              <option value="workspace">everyone in the workspace</option>
              <option value="private">only me</option>
            </select>
          </label>
          {progress && <span className="text-sm">Uploading {progress}</span>}
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </section>

      <ul className="divide-y divide-black/10 rounded border border-black/10 dark:divide-white/15 dark:border-white/15">
        {files.length === 0 && <li className="p-4 text-sm opacity-70">No files yet.</li>}
        {files.map((f) => (
          <FileRow key={f.id} file={f} onChange={refresh} onError={setError} />
        ))}
      </ul>

      {canReadAudit && <AuditPanel />}
    </div>
  );
}

function FileRow({ file, onChange, onError }: { file: FileObject; onChange: () => Promise<void>; onError: (m: string) => void }) {
  const [shares, setShares] = useState<Share[] | null>(null);
  const [newUrl, setNewUrl] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
    } catch (e) {
      onError(message(e));
    }
  }

  const loadShares = () => run(async () => setShares(await fl.files.shares(file.id)));

  return (
    <li className="space-y-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-medium">{file.name}</div>
          <div className="text-xs opacity-70">
            {(file.size / 1024).toFixed(1)} KB · {file.access === "private" ? "only the uploader" : "the workspace"} · {new Date(file.createdAt).toLocaleString()}
          </div>
        </div>
        <div className="flex gap-2 text-sm">
          <button className="rounded border px-2 py-1" onClick={() => run(async () => window.open((await fl.files.downloadUrl(file.id)).url, "_blank"))}>
            Download
          </button>
          <button
            className="rounded border px-2 py-1"
            onClick={() =>
              run(async () => {
                // A link anyone can open, for 7 days, until you revoke it.
                const share = await fl.files.share(file.id, { expiresIn: "7d" });
                setNewUrl(share.url ?? null);
                await loadShares();
              })
            }
          >
            Share link
          </button>
          <button className="rounded border px-2 py-1" onClick={loadShares}>
            Links
          </button>
          <button className="rounded border px-2 py-1" onClick={() => run(async () => { await fl.files.delete(file.id); await onChange(); })}>
            Move to trash
          </button>
        </div>
      </div>
      {newUrl && (
        <p className="break-all text-xs">
          New link, shown only now: <a className="underline" href={newUrl} target="_blank" rel="noreferrer">{newUrl}</a>
        </p>
      )}
      {shares && (
        <ul className="space-y-1 text-xs">
          {shares.length === 0 && <li className="opacity-70">No links.</li>}
          {shares.map((s) => (
            <li key={s.id} className="flex items-center gap-2">
              <span>
                {s.id} · {s.active ? `active until ${s.expiresAt ? new Date(s.expiresAt).toLocaleString() : "revoked"}` : "not active"} · {s.downloadCount} downloads
              </span>
              {s.active && (
                <button className="rounded border px-1" onClick={() => run(async () => { await fl.files.unshare(s.id); await loadShares(); })}>
                  Revoke
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

// Admins and owners read the workspace's record of access: allowed and refused calls, with ids only.
function AuditPanel() {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      setEvents((await fl.audit.list({ limit: 20 })).events);
    } catch (e) {
      setError(message(e));
    }
  }

  return (
    <section className="space-y-2">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-semibold">Record of access</h2>
        <button className="rounded border px-2 py-1 text-sm" onClick={() => void load()}>
          Show the last 20
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {events && (
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              <th>When</th>
              <th>What</th>
              <th>Decision</th>
              <th>Who</th>
              <th>File</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className="border-t border-black/10 dark:border-white/15">
                <td>{new Date(e.at).toLocaleString()}</td>
                <td>{e.action}</td>
                <td>{e.decision}{e.reason ? ` (${e.reason})` : ""}</td>
                <td>{e.external ? "another workspace" : e.actor ?? (e.shareId ? `link ${e.shareId}` : "a link")}</td>
                <td>{e.fileId ?? (e.private ? "a private file" : "")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
