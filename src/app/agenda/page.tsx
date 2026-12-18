import Link from "next/link";
import { completeReminder, createReminder, deleteReminder, updateReminder, savePreferences } from "@/actions/reminder";
import { DeleteButton } from "@/components/delete-button";
import { requireUserId } from "@/lib/account";
import { calendarDate, isRecurrence, pendingDates, plusDays, recurrences } from "@/lib/agenda";
import { agendaMessages } from "@/lib/agenda-messages";
import { getDb } from "@/lib/db";
import { dateOnly, kinds } from "@/lib/form-data";
import { getMessages } from "@/lib/i18n";

export default async function Agenda({ searchParams }: {
  searchParams: Promise<{ error?: string; from?: string; tree?: string }>;
}) {
  const userId = await requireUserId();
  const [{ locale, t }, params, user, bonsais, reminders] = await Promise.all([
    getMessages(),
    searchParams,
    getDb().user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true, emailReminders: true } }),
    getDb().bonsai.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
    getDb().reminder.findMany({
      where: { userId },
      include: { bonsai: true, completions: { orderBy: { dueOn: "desc" } } },
      orderBy: { startOn: "asc" },
    }),
  ]);
  const labels = agendaMessages[locale];
  const today = calendarDate(user.timezone);
  const through = plusDays(today, 7);
  const from = typeof params.from === "string" ? dateOnly(params.from) : null;
  const formatDate = (date: Date) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(date);
  const iso = (date: Date) => date.toISOString().slice(0, 10);

  return (
    <div className="container">
      <Link href="/collection">{labels.back}</Link>
      <div className="page-heading"><h1>{labels.agenda}</h1></div>
      {params.error && <p className="notice error" role="alert">{params.error === "completed" ? labels.scheduleLocked : labels.error}</p>}
      <div className="collection-layout">
        <section>
          <form action="/agenda" className="form-grid collection-search">
            <label>{labels.from}<input type="date" name="from" defaultValue={from ? iso(from) : ""} /></label>
            <button type="submit" className="secondary">{labels.show}</button>
          </form>
          {reminders.length === 0 && <p className="panel empty">{labels.noTasks}</p>}
          {reminders.map((reminder) => {
            if (!isRecurrence(reminder.recurrence)) throw new Error(`Invalid recurrence for reminder ${reminder.id}`);
            const pending = pendingDates(
              reminder.startOn, reminder.recurrence, reminder.completions.map((item) => item.dueOn), through, 100,
              from ?? reminder.startOn,
            );
            const locked = reminder.completions.length > 0;

            return (
              <article className="panel section-gap" key={reminder.id}>
                <h2>{reminder.title}</h2>
                <p><Link href={`/collection/${reminder.bonsaiId}`}>{reminder.bonsai.alias || reminder.bonsai.species}</Link></p>
                {reminder.notes && <p>{reminder.notes}</p>}
                {pending.dates.length === 0 && <p>{labels.noDue}</p>}
                {pending.dates.map((date) => (
                  <form action={completeReminder.bind(null, reminder.id)} className="entry form-grid" key={iso(date)}>
                    <strong className={date < today ? "overdue" : ""}>{date < today && `${labels.overdue} · `}{formatDate(date)}</strong>
                    <input type="hidden" name="dueOn" value={iso(date)} />
                    <label><input type="checkbox" name="addToJournal" /> {labels.journal}</label>
                    <label>{labels.kind}<select name="kind">{kinds.map((kind) => <option key={kind} value={kind}>{t[kind]}</option>)}</select></label>
                    <button className="secondary">{labels.complete}</button>
                  </form>
                ))}
                {pending.hasMore && <Link href={`/agenda?from=${iso(plusDays(pending.dates[pending.dates.length - 1], 1))}`}>{labels.more}</Link>}
                {locked && <p>{labels.completed}: {reminder.completions.length}</p>}
                <details>
                  <summary>{labels.edit}</summary>
                  <form action={updateReminder.bind(null, reminder.id)} className="form-grid entry-form">
                    <label>{labels.title}<input name="title" defaultValue={reminder.title} maxLength={200} required /></label>
                    <label>{labels.notes}<textarea name="notes" defaultValue={reminder.notes ?? ""} maxLength={5000} /></label>
                    <label>{labels.date}<input name="startOn" type="date" defaultValue={iso(reminder.startOn)} readOnly={locked} required /></label>
                    <label>{labels.repeat}<select name="recurrence" defaultValue={reminder.recurrence} disabled={locked}>{recurrences.map((value) => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
                    {locked && <><input type="hidden" name="recurrence" value={reminder.recurrence} /><p>{labels.scheduleLocked}</p></>}
                    <button className="primary">{labels.save}</button>
                  </form>
                  <form action={deleteReminder.bind(null, reminder.id)}><DeleteButton label={labels.remove} confirmMessage={labels.confirm} /></form>
                </details>
              </article>
            );
          })}
        </section>
        <section className="panel">
          <h2>{labels.add}</h2>
          {bonsais.length > 0 ? (
            <form action={createReminder} className="form-grid">
              <label>{labels.tree}<select name="bonsaiId" defaultValue={params.tree}>{bonsais.map((bonsai) => <option key={bonsai.id} value={bonsai.id}>{bonsai.alias || bonsai.species}</option>)}</select></label>
              <label>{labels.title}<input name="title" maxLength={200} required /></label>
              <label>{labels.date}<input name="startOn" type="date" defaultValue={iso(today)} required /></label>
              <label>{labels.repeat}<select name="recurrence">{recurrences.map((value) => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
              <label>{labels.notes}<textarea name="notes" maxLength={5000} /></label>
              <button className="primary">{labels.save}</button>
            </form>
          ) : <p>{t.empty}</p>}
          <h2>{labels.preferences}</h2>
          <form action={savePreferences} className="form-grid">
            <label>{labels.timezone}<select name="timezone" defaultValue={user.timezone}>
              {["UTC", ...Intl.supportedValuesOf("timeZone")].map(zone => <option key={zone}>{zone}</option>)}
            </select></label>
            <label><input type="checkbox" name="emailReminders" defaultChecked={user.emailReminders} />{labels.enabled}</label>
            <small>{labels.preferenceHint}</small>
            <button className="primary">{labels.save}</button>
          </form>
        </section>
      </div>
    </div>
  );
}
