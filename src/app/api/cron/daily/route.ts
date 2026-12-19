import { cleanupPhotos } from "@/lib/photo-cleanup";
import { processRestore } from "@/lib/restore";
import { Resend } from "resend";
import { emailConfig } from "@/lib/email";
import { getDb } from "@/lib/db";
import { calendarDate, isRecurrence, pendingDates, plusDays } from "@/lib/agenda";
import { agendaMessages } from "@/lib/agenda-messages";
import { locales } from "@/lib/i18n";

export const dynamic = "force-dynamic";

async function digest(userId: string) {
  const db = getDb();
  const user = await db.user.findFirst({
    where: { id: userId, emailReminders: true },
    select: {
      timezone: true, locale: true, email: true,
      reminders: {
        orderBy: { id: "asc" },
        include: { bonsai: { select: { alias: true, species: true } }, completions: { select: { dueOn: true } } },
      },
    },
  });
  if (!user) return;

  const locale = locales.find(value => value === user.locale) ?? "en";
  const labels = agendaMessages[locale];
  const today = calendarDate(user.timezone);
  const through = plusDays(today, 7);
  const format = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const lines: string[] = [];
  for (const task of user.reminders) {
    if (!isRecurrence(task.recurrence)) throw new Error("Invalid recurrence");
    const { dates, hasMore } = pendingDates(task.startOn, task.recurrence, task.completions.map(c => c.dueOn), through, 100);
    if (!dates.length) continue;
    const due = dates.map(day => `${day < today ? `${labels.overdue}: ` : ""}${format.format(day)}`);
    if (hasMore) due.push(labels.more);
    lines.push(`${task.bonsai.alias || task.bonsai.species} · ${task.title}\n${due.join(", ")}`);
  }
  if (!lines.length) return;

  const { apiKey, from, origin } = emailConfig();
  if (!apiKey || !origin) throw new Error("Digest delivery is not configured");
  const id = `agenda/${userId}/${today.toISOString().slice(0, 10)}`;
  const claimedAt = new Date();
  const claimed = await db.$executeRaw`
    INSERT INTO "EmailDelivery" (id, status, "claimedAt") VALUES (${id}, 'sending', ${claimedAt})
    ON CONFLICT (id) DO UPDATE SET status = 'sending', "claimedAt" = EXCLUDED."claimedAt", error = NULL
    WHERE "EmailDelivery".status = 'failed' OR
      ("EmailDelivery".status = 'sending' AND "EmailDelivery"."claimedAt" < EXCLUDED."claimedAt" - INTERVAL '15 minutes')
  `;
  if (!claimed) return;

  const where = { id, claimedAt, status: "sending" };
  try {
    const result = await new Resend(apiKey).emails.send({
      from, to: user.email, subject: `Bonsais · ${labels.agenda} · ${format.format(today)}`,
      text: [...lines, new URL("/agenda", origin).href].join("\n\n"),
    }, { idempotencyKey: id });
    if (result.error || !result.data?.id) throw new Error("Digest not accepted");
  } catch (cause) {
    await db.emailDelivery.updateMany({ where, data: { status: "failed", error: "Delivery failed" } });
    throw cause;
  }
  await db.emailDelivery.updateMany({ where, data: { status: "sent", sentAt: new Date() } });
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }

  let failures = 0;
  const db = getDb();
  const now = new Date();
  await db.collectionRestore.deleteMany({ where: { expiresAt: { lte: now } } });
  const interrupted = await db.collectionRestore.findMany({
    where: { status: "processing", retryAt: { lte: now } }, select: { id: true },
  });
  for (const { id } of interrupted) await processRestore(db, id);

  try {
    await cleanupPhotos();
  } catch {
    console.error("Private photo cleanup failed; queued for retry");
    failures++;
  }
  const users = await getDb().user.findMany({ where: { emailReminders: true }, select: { id: true } });
  for (const { id } of users) {
    try {
      await digest(id);
    } catch {
      console.error("Daily digest failed", { userId: id });
      failures++;
    }
  }

  return Response.json({ failures }, { status: failures ? 500 : 200 });
}
