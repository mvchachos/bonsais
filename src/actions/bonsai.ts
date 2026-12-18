"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/account";
import { getDb } from "@/lib/db";
import { dateOnly, kinds, origins } from "@/lib/form-data";
import { notFound } from "next/navigation";
import { uuid } from "@/lib/photo";

export async function changePhoto(bonsaiId: string, id: string, action: "cover" | "delete") {
  const userId = await requireUserId();
  if (!uuid.test(bonsaiId) || !uuid.test(id)) notFound();

  const where = { id, bonsaiId, bonsai: { userId } };
  await getDb().$transaction(async (tx) => {
    if (action === "delete") {
      const result = await tx.photo.deleteMany({ where });
      if (!result.count) notFound();
    } else if (action === "cover") {
      await tx.photo.updateMany({ where: { bonsaiId, bonsai: { userId }, cover: true }, data: { cover: false } });
      const result = await tx.photo.updateMany({ where, data: { cover: true } });
      if (!result.count) notFound();
    } else notFound();
  });
  revalidatePath("/collection");
  revalidatePath(`/collection/${bonsaiId}`);
}

export async function createBonsai(form: FormData) {
  const userId = await requireUserId();
  const species = String(form.get("species") ?? "").trim();
  const alias = String(form.get("alias") ?? "").trim();
  const notes = String(form.get("notes") ?? "").trim();
  const dataset = String(form.get("speciesDataset") ?? "");
  const taxonKey = String(form.get("speciesKey") ?? "");
  const date = String(form.get("acquired") ?? "");
  const acquiredOn = date ? dateOnly(date) : null;

  if (!species || species.length > 200 || alias.length > 200 || notes.length > 5000 ||
      (dataset && (dataset !== "7ddf754f-d193-4cc9-b351-99906754a03b" || !/^[A-Za-z0-9]{1,30}$/.test(taxonKey))) ||
      (!dataset && taxonKey) ||
      (date && !acquiredOn)) {
    redirect("/collection?error=invalid");
  }

  await getDb().bonsai.create({
    data: { userId, species, alias: alias || null, notes: notes || null, acquiredOn, speciesDataset: dataset || null, speciesKey: taxonKey || null },
  });
  revalidatePath("/collection");
  redirect("/collection");
}

export async function updateBonsai(id: string, form: FormData) {
  const userId = await requireUserId();
  const species = String(form.get("species") ?? "").trim();
  const alias = String(form.get("alias") ?? "").trim();
  const notes = String(form.get("notes") ?? "").trim();
  const origin = String(form.get("origin") ?? "");
  const price = String(form.get("price") ?? "").trim();
  const acquired = String(form.get("acquired") ?? "");
  const acquiredOn = acquired ? dateOnly(acquired) : null;

  if (!species || species.length > 200 || alias.length > 200 || notes.length > 5000 ||
      (origin && !origins.some((value) => value === origin)) ||
      (price && !/^\d{1,10}(\.\d{1,2})?$/.test(price)) || (acquired && !acquiredOn)) {
    redirect(`/collection/${id}?error=invalid`);
  }
  const existing = await getDb().bonsai.findFirst({ where: { id, userId } });
  if (!existing) notFound();

  const result = await getDb().bonsai.updateMany({
    where: { id, userId },
    data: {
      species, alias: alias || null, notes: notes || null, origin: origin || null,
      price: price || null, acquiredOn,
      speciesDataset: species === existing.species ? existing.speciesDataset : null,
      speciesKey: species === existing.species ? existing.speciesKey : null,
    },
  });
  if (!result.count) notFound();
  revalidatePath(`/collection/${id}`);
  redirect(`/collection/${id}`);
}

export async function deleteBonsai(id: string) {
  const userId = await requireUserId();
  const result = await getDb().bonsai.deleteMany({ where: { id, userId } });
  if (!result.count) notFound();

  revalidatePath("/collection");
  redirect("/collection");
}

export async function saveEntry(bonsaiId: string, entryId: string | null, form: FormData) {
  const userId = await requireUserId();
  const kind = String(form.get("kind") ?? "");
  const notes = String(form.get("notes") ?? "").trim();
  const performed = dateOnly(String(form.get("performed") ?? ""));
  if (!kinds.some((value) => value === kind) || notes.length > 5000 || !performed) {
    redirect(`/collection/${bonsaiId}?error=invalid`);
  }
  if (entryId) {
    const result = await getDb().entry.updateMany({
      where: { id: entryId, bonsaiId, bonsai: { userId } },
      data: { kind, notes: notes || null, performedOn: performed },
    });
    if (!result.count) notFound();
  } else {
    const bonsai = await getDb().bonsai.findFirst({ where: { id: bonsaiId, userId }, select: { id: true } });
    if (!bonsai) notFound();
    await getDb().entry.create({ data: { bonsaiId, kind, notes: notes || null, performedOn: performed } });
  }
  revalidatePath(`/collection/${bonsaiId}`);
  redirect(`/collection/${bonsaiId}`);
}

export async function deleteEntry(bonsaiId: string, entryId: string) {
  const userId = await requireUserId();
  const result = await getDb().entry.deleteMany({ where: { id: entryId, bonsaiId, bonsai: { userId } } });
  if (!result.count) notFound();

  revalidatePath(`/collection/${bonsaiId}`);
  redirect(`/collection/${bonsaiId}`);
}
