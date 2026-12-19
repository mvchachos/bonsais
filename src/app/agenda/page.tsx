import Link from "next/link";
import { completeReminder, createReminder, deleteReminder, updateReminder } from "@/actions/reminder";
import { DeleteButton } from "@/components/delete-button";
import { ActionIcon } from "@/components/action-icon";
import { DateField } from "@/components/date-field";
import { Modal, ModalButton } from "@/components/modal";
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
    getDb().user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } }),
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
    <div className="container agenda-page">
      <div className="page-heading">
        <h1>{labels.agenda}</h1>
        <div className="tree-actions">
          <Link href="/profile">{labels.preferences}</Link>
          <ModalButton className="primary" target="add-reminder"><ActionIcon name="add" />{labels.add}</ModalButton>
        </div>
      </div>
      {params.error && <p className="notice error" role="alert">{params.error === "completed" ? labels.scheduleLocked : labels.error}</p>}
      <div>
        <section>
          <form action="/agenda" className="form-grid collection-search">
            <DateField label={labels.from} name="from" defaultValue={from ? iso(from) : ""} locale={locale} close={t.close} />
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
              <article id={`task-${reminder.id}`} className="panel section-gap" key={reminder.id}>
                <div className="record-heading">
                  <h2>{reminder.title}</h2>
                  <div className="record-actions">
                    <ModalButton className="secondary icon-button" target={`edit-${reminder.id}`} label={labels.edit}><ActionIcon name="edit" /></ModalButton>
                    <form action={deleteReminder.bind(null, reminder.id)}>
                      <DeleteButton label={labels.remove} subject={reminder.title} close={t.close} confirmMessage={labels.confirm} />
                    </form>
                  </div>
                </div>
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
                <Modal id={`edit-${reminder.id}`} title={labels.edit} close={t.close}>
                  <form action={updateReminder.bind(null, reminder.id)} className="form-grid">
                    <label>{labels.title}<input name="title" defaultValue={reminder.title} maxLength={200} required /></label>
                    <label>{labels.notes}<textarea name="notes" defaultValue={reminder.notes ?? ""} maxLength={5000} /></label>
                    <DateField label={labels.date} name="startOn" defaultValue={iso(reminder.startOn)} readOnly={locked} required locale={locale} close={t.close} />
                    <label>{labels.repeat}<select name="recurrence" defaultValue={reminder.recurrence} disabled={locked}>{recurrences.map((value) => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
                    {locked && <><input type="hidden" name="recurrence" value={reminder.recurrence} /><p>{labels.scheduleLocked}</p></>}
                    <button className="primary">{labels.save}</button>
                  </form>
                </Modal>
              </article>
            );
          })}
        </section>
        <Modal id="add-reminder" title={labels.add} close={t.close} key={`${reminders.length}-${params.error}-${params.tree}`}>
          {bonsais.length > 0 ? (
            <form action={createReminder} className="form-grid">
              <label>{labels.tree}<select name="bonsaiId" defaultValue={params.tree}>{bonsais.map((bonsai) => <option key={bonsai.id} value={bonsai.id}>{bonsai.alias || bonsai.species}</option>)}</select></label>
              <label>{labels.title}<input name="title" maxLength={200} required /></label>
              <DateField label={labels.date} name="startOn" defaultValue={iso(today)} required locale={locale} close={t.close} />
              <label>{labels.repeat}<select name="recurrence">{recurrences.map((value) => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
              <label>{labels.notes}<textarea name="notes" maxLength={5000} /></label>
              <button className="primary">{labels.save}</button>
            </form>
          ) : <><p>{t.empty}</p><Link href="/collection">{t.collection}</Link></>}
        </Modal>
      </div>
    </div>
  );
}
