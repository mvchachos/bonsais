"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { changePhoto } from "@/actions/bonsai";
import { DeleteButton } from "@/components/delete-button";
import { maxPhotoBytes, photoTypes } from "@/lib/photo";
import type { getMessages } from "@/lib/i18n";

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

export function Gallery({ tree, today, entries, photos, t }: {
  tree: string; today: string; entries: Item[]; photos: (Item & { cover: boolean })[];
  t: Awaited<ReturnType<typeof getMessages>>["t"];
}) {
  const router = useRouter();
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [ids, setIds] = useState<string[]>([]);
  const selected = photos.filter((photo) => ids.includes(photo.id));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const files = data.getAll("photo").filter((item): item is File => item instanceof File);
    if (!files.length || files.length > 8 || files.some((file) => !photoTypes.includes(file.type) || !file.size || file.size > 20_000_000)) {
      setError(t.limits);

      return;
    }
    setError("");
    try {
      for (const [index, file] of files.entries()) {
        setProgress(`${index + 1} / ${files.length}`);
        data.set("photo", await prepare(file), "photo");
        const result = await fetch("/api/photos", { method: "POST", headers: { "x-photo-upload": "1" }, body: data });
        if (result.status !== 201) throw new Error(`Upload failed: ${result.status}`);
      }
      form.reset();
    } catch (cause) {
      console.error("Photo upload failed", cause);
      setError(t.uploadError);
    } finally {
      setProgress("");
      router.refresh();
    }
  }

  return (
    <section className="panel gallery">
      <h2>{t.photos}</h2>
      <form className="form-grid" onSubmit={submit}>
        <input type="hidden" name="bonsaiId" value={tree} />
        <label>{t.limits}<input type="file" name="photo" accept={photoTypes.join(",")} multiple required /></label>
        <label>{t.performed}<input type="date" name="takenOn" defaultValue={today} required /></label>
        <label>{t.history}<select name="entryId"><option value="">{t.unknown}</option>
          {entries.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}
        </select></label>
        <button className="primary" disabled={!!progress}>{t.upload} {progress}</button>
      </form>
      {error && <p role="alert" className="notice error">{error}</p>}
      {photos.length > 1 && <h3>{t.compare}</h3>}
      {selected.length === 2 && <div className="comparison">{selected.map(({ id, label }) => (
        <figure key={id}><img src={`/api/photos/${id}`} alt={label} /><figcaption>{label}</figcaption></figure>
      ))}</div>}
      <div className="card-grid section-gap">{photos.map(({ id, label, cover }) => (
        <div className="photo" key={id}>
          <a href={`/api/photos/${id}`}><img className="cover" loading="lazy" src={`/api/photos/${id}`} alt={label} /></a>
          <label><input type="checkbox" checked={ids.includes(id)} disabled={selected.length === 2 && !ids.includes(id)}
            onChange={(e) => setIds(e.target.checked ? [...ids, id] : ids.filter((key) => key !== id))} /> {label}</label>
          {!cover && <form action={changePhoto.bind(null, tree, id, "cover")}><button className="secondary">{t.cover}</button></form>}
          <form action={changePhoto.bind(null, tree, id, "delete")}><DeleteButton label={t.delete} confirmMessage={t.confirmDelete} /></form>
        </div>
      ))}</div>
    </section>
  );
}
