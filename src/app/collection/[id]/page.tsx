import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteBonsai, deleteEntry, saveEntry, updateBonsai } from "@/actions/bonsai";
import { DeleteButton } from "@/components/delete-button";
import { requireUserId } from "@/lib/account";
import { getDb } from "@/lib/db";
import { kinds, origins } from "@/lib/form-data";
import { getMessages } from "@/lib/i18n";
import { Gallery } from "@/components/gallery";
import { agendaMessages } from "@/lib/agenda-messages";
import { calendarDate, pendingDates, isRecurrence, plusDays } from "@/lib/agenda";

export default async function BonsaiDetail({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const userId = await requireUserId();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [{ t, locale }, query, bonsai] = await Promise.all([
    getMessages(), searchParams,
    getDb().bonsai.findFirst({
      where: { id, userId },
      include: {
        user: { select: { timezone: true } },
        entries: { orderBy: [{ performedOn: "desc" }, { createdAt: "desc" }] },
        photos: { orderBy: [{ takenOn: "desc" }, { createdAt: "desc" }] },
        reminders: { include: { completions: { select: { dueOn: true } } } },
      },
    }),
  ]);
  if (!bonsai) notFound();

  const formatDate = (date: Date) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(date);
  const day = calendarDate(bonsai.user.timezone);
  const today = day.toISOString().slice(0, 10);
  const entryPhotos = Map.groupBy(bonsai.photos, photo => photo.entryId);
  const upcoming = bonsai.reminders.flatMap((task) => {
    if (!isRecurrence(task.recurrence)) throw new Error("Invalid recurrence");
    const { dates } = pendingDates(task.startOn, task.recurrence, task.completions.map(c => c.dueOn), plusDays(day, 7), 1);

    return dates.map(date => ({ date, task }));
  }).sort((a, b) => a.date.getTime() - b.date.getTime());

  const entryForm = (entry?: typeof bonsai.entries[number]) => (
    <form action={saveEntry.bind(null, id, entry?.id ?? null)} className="form-grid entry-form">
      <label>{t.kind}<select name="kind" defaultValue={entry?.kind}>{kinds.map(kind => <option key={kind} value={kind}>{t[kind]}</option>)}</select></label>
      <label>{t.performed}<input name="performed" type="date" defaultValue={entry?.performedOn.toISOString().slice(0, 10) ?? today} required /></label>
      <label>{t.notes}<textarea name="notes" defaultValue={entry?.notes ?? ""} maxLength={5000} rows={3} /></label>
      <button className="primary">{t.save}</button>
    </form>
  );

  return (
    <div className="container tree-detail">
      <Link href="/collection">{t.back}</Link>
      <div className="page-heading">
        <div><h1>{bonsai.alias || bonsai.species}</h1>{bonsai.alias && <p><i>{bonsai.species}</i></p>}</div>
        <div className="tree-actions">
          <button className="primary" popoverTarget="new-entry">+ {t.newEntry}</button>
          <button className="secondary" popoverTarget="edit-tree">{t.edit}</button>
          <a href="#photos">{t.photos}</a>
        </div>
      </div>
      {query.error && <p className="notice error" role="alert">{t.formError}</p>}
      <div className="collection-layout">
        <section className="panel">
            <h2>{t.history}</h2>
            {bonsai.entries.length === 0 && <p>{t.noEntries}</p>}
            {bonsai.entries.map((entry) => (
              <article className="event" id={`entry-${entry.id}`} key={entry.id}>
                <time dateTime={entry.performedOn.toISOString().slice(0, 10)}>{formatDate(entry.performedOn)}</time>
                <h3>{t[kinds.find((kind) => kind === entry.kind) ?? "other"]}</h3>
                {entry.notes && <p>{entry.notes}</p>}
                {entryPhotos.get(entry.id)?.map(photo => (
                  <a key={photo.id} href={`/api/photos/${photo.id}`}><img width="120" loading="lazy" src={`/api/photos/${photo.id}`} alt={formatDate(photo.takenOn)} /></a>
                ))}
                <details>
                  <summary>{t.editEntry}</summary>
                  {entryForm(entry)}
                  <form action={deleteEntry.bind(null, id, entry.id)}><DeleteButton label={t.delete} confirmMessage={t.confirmDelete} /></form>
                </details>
              </article>
            ))}
        </section>
        <aside className="panel">
          <h2>{agendaMessages[locale].tree}</h2>
          <p><i>{bonsai.species}</i></p>
          {bonsai.origin && <p>{t.origin}: {t[origins.find(origin => origin === bonsai.origin) ?? "other"]}</p>}
          {bonsai.acquiredOn && <p>{t.acquired}: {formatDate(bonsai.acquiredOn)}</p>}
          {bonsai.price && <p>{t.price}: {bonsai.price.toString()}</p>}
          {bonsai.notes && <p>{bonsai.notes}</p>}
          <h3><Link href={`/agenda?tree=${id}`}>{agendaMessages[locale].agenda}</Link></h3>
          {upcoming.length === 0 && <p>{agendaMessages[locale].noDue}</p>}
          {upcoming.map(({ date, task }) => <p key={task.id}><a href={`/agenda#task-${task.id}`}>{formatDate(date)} · {task.title}</a></p>)}
        </aside>
      </div>
      <div id="photos" className="section-gap">
        <Gallery tree={id} today={today} t={t}
          entries={bonsai.entries.map(entry => ({
            id: entry.id, label: `${formatDate(entry.performedOn)} · ${t[kinds.find(k => k === entry.kind) ?? "other"]} · ${entry.notes?.slice(0, 40) ?? ""}`,
          }))}
          photos={bonsai.photos.map(photo => ({ id: photo.id, cover: photo.cover, label: formatDate(photo.takenOn) }))} />
      </div>
      <section className="panel editor" id="new-entry" popover="auto" role="dialog" aria-label={t.newEntry} key={`entry-${bonsai.entries.length}-${query.error}`}>
        <button className="dismiss" popoverTarget="new-entry" aria-label={t.close}>×</button>
        <h2>{t.newEntry}</h2>
        {entryForm()}
      </section>
      <section className="panel editor" id="edit-tree" popover="auto" role="dialog" aria-label={t.edit} key={`${bonsai.updatedAt.getTime()}-${query.error}`}>
          <button className="dismiss" popoverTarget="edit-tree" aria-label={t.close}>×</button>
          <h2>{t.edit}</h2>
          <form action={updateBonsai.bind(null, id)} className="form-grid">
            <label>{t.species}<input name="species" defaultValue={bonsai.species} maxLength={200} required /></label>
            <label>{t.alias}<input name="alias" defaultValue={bonsai.alias ?? ""} maxLength={200} /></label>
            <label>{t.origin}<select name="origin" defaultValue={bonsai.origin ?? ""}><option value="">{t.unknown}</option>{origins.map((origin) => <option key={origin} value={origin}>{t[origin]}</option>)}</select></label>
            <label>{t.acquired}<input name="acquired" type="date" defaultValue={bonsai.acquiredOn?.toISOString().slice(0, 10) ?? ""} /></label>
            <label>{t.price}<input name="price" type="number" step="0.01" min="0" max="9999999999.99" defaultValue={bonsai.price?.toString() ?? ""} /></label>
            <label>{t.notes}<textarea name="notes" defaultValue={bonsai.notes ?? ""} maxLength={5000} rows={3} /></label>
            <button className="primary">{t.save}</button>
          </form>
          <form className="section-gap" action={deleteBonsai.bind(null, id)}><DeleteButton label={t.delete} confirmMessage={t.confirmDelete} /></form>
      </section>
    </div>
  );
}
