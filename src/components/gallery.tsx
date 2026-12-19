"use client";

import { createContext, useContext, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { changePhoto } from "@/actions/bonsai";
import { DeleteButton } from "@/components/delete-button";
import { maxPhotoBytes, photoTypes } from "@/lib/photo";
import type { getMessages, Locale } from "@/lib/i18n";
import { DateField } from "./date-field";
import { Modal } from "./modal";
import { SubmitButton } from "./submit-button";

async function prepare(file: File): Promise<Blob> {
  if (file.size <= maxPhotoBytes) return file;

  const image = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image conversion unavailable");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  return new Promise((resolve, reject) => canvas.toBlob(
    (blob) => blob && blob.size <= maxPhotoBytes ? resolve(blob) : reject(new Error("Image conversion failed")),
    "image/jpeg", 0.85,
  ));
}

type Item = { id: string; label: string };
type Messages = Awaited<ReturnType<typeof getMessages>>["t"];

const OpenPhoto = createContext<((id: string) => void) | null>(null);

export function PhotoLink({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const open = useContext(OpenPhoto);

  return (
    <a className={className} href={`/api/photos/${id}`} aria-haspopup="dialog" onClick={event => {
      if (!open || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;

      event.preventDefault();
      open(id);
    }}>{children}</a>
  );
}

export function PhotoViewer({ photos, name, t, locale, children }: {
  photos: Item[]; name: string; t: Messages; locale: Locale; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState(-1);
  const photo = photos[index];
  const direction = locale === "ar" ? -1 : 1;

  function move(step: number) {
    if (photos.length > 1) setIndex(current => (current + step + photos.length) % photos.length);
  }

  function open(id: string) {
    setIndex(photos.findIndex(item => item.id === id));
    dialog.current?.showModal();
  }

  return (
    <div className="tree-detail">
      <OpenPhoto.Provider value={open}>{children}</OpenPhoto.Provider>
      <dialog ref={dialog} className="photo-viewer" aria-label={`${name} · ${t.photos}`}
        onClose={() => setIndex(-1)}
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
        onKeyDown={event => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.close();

            return;
          }
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;

          event.preventDefault();
          move(event.key === "ArrowRight" ? direction : -direction);
        }}>
        <div className="viewer-bar">
          <span aria-live="polite">{photo?.label} · <bdi dir="ltr">{index + 1} / {photos.length}</bdi></span>
          <button className="dismiss" type="button" aria-label={t.close} onClick={() => dialog.current?.close()}>×</button>
        </div>
        {photo && <img key={photo.id} src={`/api/photos/${photo.id}`} alt={`${name} · ${photo.label}`} draggable={false}
          onPointerDown={event => {
            start.current = event.isPrimary ? { x: event.clientX, y: event.clientY } : null;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerCancel={() => { start.current = null; }}
          onPointerUp={event => {
            if (!start.current) return;
            const dx = event.clientX - start.current.x;
            const dy = event.clientY - start.current.y;
            start.current = null;
            if (Math.abs(dx) > Math.max(45, Math.abs(dy))) move(dx < 0 ? direction : -direction);
          }} />}
        {photos.length > 1 && <>
          <button type="button" className="viewer-prev" aria-label={t.previousPhoto} onClick={() => move(-1)}>‹</button>
          <button type="button" className="viewer-next" aria-label={t.nextPhoto} onClick={() => move(1)}>›</button>
        </>}
      </dialog>
    </div>
  );
}

export function PhotoForm({ tree, t, action, children }: {
  tree: string; t: Messages; action?: (data: FormData) => Promise<void>; children: ReactNode;
}) {
  const router = useRouter();
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const data = new FormData(form);
    const files = data.getAll("photo").filter((item): item is File => item instanceof File && !!item.name);
    if (action && !files.length) return;

    event.preventDefault();
    if (progress) return;
    if (!files.length || files.length > 8 || files.some((file) => !photoTypes.includes(file.type) || !file.size || file.size > 20_000_000)) {
      setError(t.limits);

      return;
    }
    setError("");
    let uploaded = 0;
    try {
      for (const [index, file] of files.entries()) {
        setProgress(`${index + 1} / ${files.length}`);
        data.set("photo", await prepare(file), "photo");
        const result = await fetch("/api/photos", { method: "POST", headers: { "x-photo-upload": "1" }, body: data });
        if (result.status !== 201) throw new Error(`Upload failed: ${result.status}`);
        uploaded++;
        if (data.has("kind")) {
          const { entryId } = await result.json();
          if (!entryId) throw new Error("Missing journal entry ID");
          data.set("entryId", entryId);
          data.set("takenOn", String(data.get("performed")));
          data.delete("kind");
          data.delete("notes");
          data.delete("performed");
        }
      }
    } catch (cause) {
      console.error("Photo upload failed", cause);
      if (uploaded) window.alert(t.uploadError);
      else setError(t.uploadError);
    } finally {
      setProgress("");
      if (uploaded) {
        form.reset();
        form.closest("dialog")?.close();
        router.refresh();
      }
    }
  }

  return (
    <form action={action} className="form-grid" onSubmit={submit}>
      <input type="hidden" name="bonsaiId" value={tree} />
      {children}
      <label>{t.photos}<input type="file" name="photo" accept={photoTypes.join(",")} multiple required={!action} />
        <small>{t.limits}</small>
      </label>
      <SubmitButton className="primary" disabled={!!progress}>{action ? t.save : t.upload} {progress}</SubmitButton>
      {error && <p role="alert" className="notice error">{error}</p>}
    </form>
  );
}

export function Gallery({ tree, today, entries, photos, t, locale }: {
  tree: string; today: string; entries: Item[]; photos: (Item & { cover: boolean })[]; t: Messages; locale: Locale;
}) {
  const [ids, setIds] = useState<string[]>([]);
  const selected = photos.filter((photo) => ids.includes(photo.id));

  return (
    <>
      <Modal id="add-photo" title={t.addPhoto} close={t.close}>
        <PhotoForm tree={tree} t={t}>
          <DateField label={t.performed} name="takenOn" defaultValue={today} required locale={locale} close={t.close} />
          {entries.length > 0 && <label>{t.history}<select name="entryId"><option value="">{t.unknown}</option>
            {entries.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
          </select></label>}
        </PhotoForm>
      </Modal>
      <Modal id="photos" title={t.photos} close={t.close}>
        {photos.length > 1 && <h3>{t.compare}</h3>}
        {selected.length === 2 && <div className="comparison">{selected.map(({ id, label }) => (
          <figure key={id}><img src={`/api/photos/${id}`} alt={label} /><figcaption>{label}</figcaption></figure>
        ))}</div>}
        <div className="card-grid">{photos.map(({ id, label, cover }) => (
          <div className="photo" key={id}>
            <PhotoLink id={id}><img className="cover" loading="lazy" src={`/api/photos/${id}`} alt={label} /></PhotoLink>
            <label><input type="checkbox" checked={ids.includes(id)} disabled={selected.length === 2 && !ids.includes(id)}
              onChange={(e) => setIds(e.target.checked ? [...ids, id] : ids.filter((key) => key !== id))} /> {label}</label>
            <div className="record-actions">
              {!cover && <form action={changePhoto.bind(null, tree, id, "cover")}><SubmitButton className="secondary">{t.cover}</SubmitButton></form>}
              <form action={changePhoto.bind(null, tree, id, "delete")}>
                <DeleteButton label={t.delete} subject={`${t.photos} · ${label}`} close={t.close} confirmMessage={t.confirmDelete} />
              </form>
            </div>
          </div>
        ))}</div>
      </Modal>
    </>
  );
}
