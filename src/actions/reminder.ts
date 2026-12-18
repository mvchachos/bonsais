"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { requireUserId } from "@/lib/account";
import { calendarDate, isOccurrence, isRecurrence } from "@/lib/agenda";
import { getLocale } from "@/lib/i18n";
import { getDb } from "@/lib/db";
import { dateOnly, kinds } from "@/lib/form-data";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function savePreferences(form: FormData) {
  const id = await requireUserId();
  const timezone = String(form.get("timezone") ?? "");
  if (timezone !== "UTC" && !Intl.supportedValuesOf("timeZone").includes(timezone)) redirect("/agenda?error=invalid");

  await getDb().user.update({
    where: { id }, data: { timezone, locale: await getLocale(), emailReminders: form.get("emailReminders") === "on" },
  });
  revalidatePath("/agenda");
  redirect("/agenda");
}

export async function createReminder(form: FormData) {
  const userId = await requireUserId();
  const bonsaiId = String(form.get("bonsaiId") ?? "");
  const title = String(form.get("title") ?? "").trim();
  const notes = String(form.get("notes") ?? "").trim();
  const startOn = dateOnly(String(form.get("startOn") ?? ""));
  const recurrence = String(form.get("recurrence") ?? "");
  if (!uuid.test(bonsaiId) || !title || title.length > 200 || notes.length > 5000 ||
      !startOn || !isRecurrence(recurrence)) redirect("/agenda?error=invalid");

  const bonsai = await getDb().bonsai.findFirst({ where: { id: bonsaiId, userId }, select: { id: true } });
  if (!bonsai) notFound();

  await getDb().reminder.create({
    data: { userId, bonsaiId, title, notes: notes || null, startOn, recurrence },
  });
  revalidatePath("/agenda");
  redirect("/agenda");
}

export async function updateReminder(id: string, form: FormData) {
  const userId = await requireUserId();
  const title = String(form.get("title") ?? "").trim();
  const notes = String(form.get("notes") ?? "").trim();
  const startOn = dateOnly(String(form.get("startOn") ?? ""));
  const recurrence = String(form.get("recurrence") ?? "");
  if (!uuid.test(id) || !title || title.length > 200 || notes.length > 5000 ||
      !startOn || !isRecurrence(recurrence)) redirect("/agenda?error=invalid");

  const outcome = await getDb().$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Reminder" WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid FOR UPDATE
    `;
    if (!locked.length) return "missing";
    const current = await tx.reminder.findUniqueOrThrow({ where: { id }, include: { _count: { select: { completions: true } } } });
    if (current._count.completions > 0 &&
        (current.startOn.getTime() !== startOn.getTime() || current.recurrence !== recurrence)) return "completed";
    await tx.reminder.update({ where: { id }, data: { title, notes: notes || null, startOn, recurrence } });

    return "saved";
  });
  if (outcome === "missing") notFound();
  if (outcome === "completed") redirect("/agenda?error=completed");
  revalidatePath("/agenda");
  redirect("/agenda");
}

export async function deleteReminder(id: string) {
  const userId = await requireUserId();
  if (!uuid.test(id)) notFound();

  const result = await getDb().reminder.deleteMany({ where: { id, userId } });
  if (!result.count) notFound();
  revalidatePath("/agenda");
  redirect("/agenda");
}

export async function completeReminder(id: string, form: FormData) {
  const userId = await requireUserId();
  const dueOn = dateOnly(String(form.get("dueOn") ?? ""));
  const kind = String(form.get("kind") ?? "");
  const addToJournal = form.get("addToJournal") === "on";
  if (!uuid.test(id) || !dueOn || (addToJournal && !kinds.some((value) => value === kind))) {
    redirect("/agenda?error=invalid");
  }

  const result = await getDb().$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Reminder" WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid FOR UPDATE
    `;
    if (!locked.length) return "missing";
    const reminder = await tx.reminder.findUniqueOrThrow({ where: { id }, include: { user: { select: { timezone: true } } } });
    if (!isRecurrence(reminder.recurrence) || !isOccurrence(reminder.startOn, reminder.recurrence, dueOn)) return "invalid";

    const created = await tx.reminderCompletion.createMany({
      data: { reminderId: id, dueOn }, skipDuplicates: true,
    });
    if (created.count && addToJournal) {
      await tx.entry.create({
        data: { bonsaiId: reminder.bonsaiId, kind, performedOn: calendarDate(reminder.user.timezone),
          notes: [reminder.title, reminder.notes].filter(Boolean).join("\n").slice(0, 5000) },
      });
    }

    return "saved";
  });
  if (result === "missing") notFound();
  if (result === "invalid") redirect("/agenda?error=invalid");
  revalidatePath("/agenda");
  revalidatePath("/collection");
  revalidatePath("/collection/[id]", "page");
  redirect("/agenda");
}
