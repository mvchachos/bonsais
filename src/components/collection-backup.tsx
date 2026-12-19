"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { backupMessages } from "@/lib/backup-messages";
import { Modal, ModalButton } from "./modal";
import { SubmitButton } from "./submit-button";

type Job = {
  id: string; status: "uploading" | "processing" | "done" | "failed" | "conflict";
  received: number; total: number;
};
type Part = { id: string; size: number; uploaded: boolean };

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

async function upload(file: File, mode: string, progress: (job: Job) => void) {
  const end = await indexOffset(file);
  const form = new FormData();
  form.set("index", file.slice(end, -4));
  form.set("mode", mode);
  form.set("size", String(end));
  const job: Job & { parts: Part[] } = await post(form);
  progress(job);

  let offset = 0;
  const pending = job.parts.map(part => {
    const start = offset;
    offset += part.size;

    return { ...part, start };
  }).filter(part => !part.uploaded).values();

  async function send() {
    for (const part of pending) {
      const body = new FormData();
      body.set("part", file.slice(part.start, part.start + part.size));
      body.set("id", job.id);
      body.set("photoId", part.id);
      const result: Job = await post(body).catch(error => {
        if (error instanceof TypeError || (error instanceof Response && error.status >= 500)) return post(body);
        throw error;
      });
      if (result.received > job.received) {
        job.received = result.received;
        progress(result);
      }
    }
  }

  const results = await Promise.allSettled([send(), send(), send()]);
  const failure = results.find(result => result.status === "rejected");
  if (failure) throw failure.reason;
}

export function CollectionBackup({ labels, close }: { labels: typeof backupMessages.en; close: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [initial, setInitial] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const processing = job?.status === "processing";
  const disabled = busy || processing;

  useEffect(() => {
    if (busy) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      const body = new FormData();
      body.set("status", "1");
      try {
        const current: Job | null = await post(body);
        if (cancelled) return;
        if (current?.status === "done" || current?.status === "processing") setStatus("");
        setJob(current);
        if (current?.status === "done" && processing) router.refresh();
        if (current?.status === "processing") timer = setTimeout(check, 2500);
      } catch {
        if (!cancelled) {
          setStatus(labels.failed);
          timer = setTimeout(check, 10_000);
        }
      }
    }
    void check();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [busy, processing, router, labels.failed]);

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
    if (disabled) return;

    setBusy(true);
    setStatus(labels.busy);
    try {
      if (form) {
        const data = new FormData(form);
        const file = data.get("file");
        if (!(file instanceof File)) throw new Error("Missing file");
        await upload(file, initial ? "keep" : String(data.get("mode")), current => {
          setJob({ ...current });
          setStatus("");
        });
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
          <button type="button" className="secondary" disabled={disabled} onClick={() => run()}>{labels.download}</button>
          <label>{labels.restore}<input type="file" name="file" accept=".bonsais" required disabled={disabled}
            onChange={event => void inspect(event.target.files?.[0])} /></label>
          {initial ? <p>{labels.keep}</p> : <label>{labels.conflicts}
            <select name="mode" disabled={disabled}>
              <option value="keep">{labels.keep}</option>
              <option value="overwrite">{labels.overwrite}</option>
            </select>
          </label>}
          <SubmitButton className="primary" disabled={disabled}>{labels.restore}</SubmitButton>
          <div role="status">
            {status && <p>{status}</p>}
            {job?.status === "uploading" && <p>{busy ? labels.uploading : labels.resume} {job.received} / {job.total}</p>}
            {processing && <p>{labels.processing}</p>}
            {!busy && !status && job?.status === "done" && <p>{labels.done}</p>}
            {job?.status === "failed" && <p>{labels.failed}</p>}
            {job?.status === "conflict" && <p>{labels.conflict}</p>}
          </div>
        </form>
      </Modal>
    </>
  );
}
