"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { changePhoto } from "@/actions/bonsai";
import { DeleteButton } from "@/components/delete-button";
import { ActionIcon } from "./action-icon";
import { maxPhotoBytes, photoTypes } from "@/lib/photo";
import type { getMessages, Locale } from "@/lib/i18n";
import { DateField } from "./date-field";
import { Modal, ModalButton } from "./modal";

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
      <button className="primary" disabled={!!progress}>{action ? t.save : t.upload} {progress}</button>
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
    <section className="panel gallery">
      <div className="record-heading">
        <h2>{t.photos}</h2>
        <ModalButton className="secondary" target="add-photo"><ActionIcon name="camera" />{t.addPhoto}</ModalButton>
      </div>
      <Modal id="add-photo" title={t.addPhoto} close={t.close}>
        <PhotoForm tree={tree} t={t}>
          <DateField label={t.performed} name="takenOn" defaultValue={today} required locale={locale} close={t.close} />
          {entries.length > 0 && <label>{t.history}<select name="entryId"><option value="">{t.unknown}</option>
            {entries.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
          </select></label>}
        </PhotoForm>
      </Modal>
      {photos.length > 1 && <h3>{t.compare}</h3>}
      {selected.length === 2 && <div className="comparison">{selected.map(({ id, label }) => (
        <figure key={id}><img src={`/api/photos/${id}`} alt={label} /><figcaption>{label}</figcaption></figure>
      ))}</div>}
      <div className="card-grid section-gap">{photos.map(({ id, label, cover }) => (
        <div className="photo" key={id}>
          <a href={`/api/photos/${id}`}><img className="cover" loading="lazy" src={`/api/photos/${id}`} alt={label} /></a>
          <label><input type="checkbox" checked={ids.includes(id)} disabled={selected.length === 2 && !ids.includes(id)}
            onChange={(e) => setIds(e.target.checked ? [...ids, id] : ids.filter((key) => key !== id))} /> {label}</label>
          <div className="record-actions">
            {!cover && <form action={changePhoto.bind(null, tree, id, "cover")}><button className="secondary">{t.cover}</button></form>}
            <form action={changePhoto.bind(null, tree, id, "delete")}>
              <DeleteButton label={t.delete} subject={`${t.photos} · ${label}`} close={t.close} confirmMessage={t.confirmDelete} />
            </form>
          </div>
        </div>
      ))}</div>
    </section>
  );
}
