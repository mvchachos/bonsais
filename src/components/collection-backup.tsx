"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { backupMessages } from "@/lib/backup-messages";
import { Modal, ModalButton } from "./modal";

type Photo = { id: string; bonsaiId: string; type: string; size: number; digest: string; ticket: string | null };

async function indexOffset(file: Blob) {
  const length = new DataView(await file.slice(-4).arrayBuffer()).getUint32(0);
  const offset = file.size - length - 4;
  if (offset < 0 || length <= 32 || length > 4_000_000) throw new Error("Invalid backup index");

  return offset;
}

async function post(body: FormData) {
  const response = await fetch("/api/backup", { method: "POST", headers: { "x-backup": "1" }, body });
  if (!response.ok) throw response;

  return response.json();
}

async function download() {
  const response = await fetch("/api/backup");
  if (!response.ok) throw response;

  const file = await response.blob();
  await indexOffset(file);

  const link = document.createElement("a");
  link.download = `collection-${new Date().toISOString().slice(0, 10)}.bonsais`;
  link.href = URL.createObjectURL(file);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

async function restore(file: File, mode: string, progress: (text: string) => void) {
  const end = await indexOffset(file);
  const form = new FormData();
  form.set("index", file.slice(end, -4));
  form.set("mode", mode);
  const photos: Photo[] = await post(form);
  if (photos.reduce((total, photo) => total + photo.size, 0) !== end) throw new Error("Incomplete backup");

  const uploads: Record<string, unknown> = {};
  let offset = 0;
  for (const [i, photo] of photos.entries()) {
    progress(`${i + 1} / ${photos.length}`);
    const image = file.slice(offset, offset + photo.size, photo.type);
    offset += photo.size;
    if (!photo.ticket) {
      const hash = await crypto.subtle.digest("SHA-256", await image.arrayBuffer());
      const digest = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
      if (digest !== photo.digest) throw new Error("Corrupted photo");
      continue;
    }

    const body = new FormData();
    body.set("photo", image);
    body.set("id", photo.id);
    body.set("bonsaiId", photo.bonsaiId);
    body.set("ticket", photo.ticket);
    uploads[photo.id] = await post(body);
  }

  form.set("uploads", JSON.stringify(uploads));
  await post(form);
}

export function CollectionBackup({ labels, close }: { labels: typeof backupMessages.en; close: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [initial, setInitial] = useState(false);

  async function inspect(file?: File) {
    setInitial(false);
    setStatus("");
    if (!file) return;

    try {
      const start = await indexOffset(file);
      setInitial(await file.slice(start, start + 8).text() === "INITIAL1");
    } catch {
      setStatus(labels.failed);
    }
  }

  async function run(form?: HTMLFormElement) {
    setBusy(true);
    setStatus(labels.busy);
    try {
      if (form) {
        const data = new FormData(form);
        const file = data.get("file");
        if (!(file instanceof File)) throw new Error("Missing file");
        await restore(file, initial ? "keep" : String(data.get("mode")), setStatus);
        router.refresh();
        setStatus(labels.done);
      } else {
        await download();
        setStatus("");
      }
    } catch (error) {
      setStatus(error instanceof Response && error.status === 409 ? labels.conflict : labels.failed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ModalButton target="collection-backup" className="secondary">{labels.title}</ModalButton>
      <Modal id="collection-backup" title={labels.title} close={close}>
        <form className="form-grid" onSubmit={event => { event.preventDefault(); void run(event.currentTarget); }}>
          <p>{labels.info}</p>
          <button type="button" className="secondary" disabled={busy} onClick={() => run()}>{labels.download}</button>
          <label>{labels.restore}<input type="file" name="file" accept=".bonsais" required disabled={busy}
            onChange={event => void inspect(event.target.files?.[0])} /></label>
          {initial ? <p>{labels.keep}</p> : <label>{labels.conflicts}
            <select name="mode" disabled={busy}>
              <option value="keep">{labels.keep}</option>
              <option value="overwrite">{labels.overwrite}</option>
            </select>
          </label>}
          <button type="submit" className="primary" disabled={busy}>{labels.restore}</button>
          <span role="status">{status}</span>
        </form>
      </Modal>
    </>
  );
}
