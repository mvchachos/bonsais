import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteBonsai, deleteEntry, saveEntry, updateBonsai } from "@/actions/bonsai";
import { DeleteButton } from "@/components/delete-button";
import { ActionIcon } from "@/components/action-icon";
import { DateField } from "@/components/date-field";
import { Modal, ModalButton } from "@/components/modal";
import { ReminderForm } from "@/components/reminder-form";
import { SubmitButton } from "@/components/submit-button";
import { requireUserId } from "@/lib/account";
import { getDb } from "@/lib/db";
import { kinds, origins } from "@/lib/form-data";
import { getMessages } from "@/lib/i18n";
import { Gallery, PhotoForm, PhotoLink, PhotoViewer } from "@/components/gallery";
import { agendaMessages } from "@/lib/agenda-messages";
import { calendarDate, pendingDates, isRecurrence } from "@/lib/agenda";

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

  const name = bonsai.alias || bonsai.species;
  const labels = agendaMessages[locale];
  const cover = bonsai.photos.find(photo => photo.cover) ?? bonsai.photos[0];
  const formatDate = (date: Date) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(date);
  const day = calendarDate(bonsai.user.timezone);
  const today = day.toISOString().slice(0, 10);
  const entryPhotos = Map.groupBy(bonsai.photos, photo => photo.entryId);
  const dailyPhotos = Map.groupBy(entryPhotos.get(null) ?? [], photo => photo.takenOn.getTime());
  const gallery = bonsai.photos.map(photo => ({ id: photo.id, cover: photo.cover, label: formatDate(photo.takenOn) }));
  const timeline = [
    ...bonsai.entries.map(entry => ({ date: entry.performedOn, entry, photos: entryPhotos.get(entry.id) ?? [] })),
    ...Array.from(dailyPhotos.values(), photos => ({ date: photos[0].takenOn, entry: null, photos })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime()
    || (b.entry ?? b.photos[0]).createdAt.getTime() - (a.entry ?? a.photos[0]).createdAt.getTime());
  const lastCalendarDay = new Date("9999-12-31");
  const upcoming = bonsai.reminders.flatMap((task) => {
    if (!isRecurrence(task.recurrence)) throw new Error("Invalid recurrence");
    const { dates } = pendingDates(task.startOn, task.recurrence, task.completions.map(c => c.dueOn), lastCalendarDay, 1, day);

    return dates.map(date => ({ date, task }));
  }).sort((a, b) => a.date.getTime() - b.date.getTime());

  const entryFields = (entry?: typeof bonsai.entries[number]) => (
    <>
      <label>{t.kind}<select name="kind" defaultValue={entry?.kind}>{kinds.map(kind => <option key={kind} value={kind}>{t[kind]}</option>)}</select></label>
      <DateField label={t.performed} name="performed" defaultValue={entry?.performedOn.toISOString().slice(0, 10) ?? today} required locale={locale} close={t.close} />
      <label>{t.notes}<textarea name="notes" defaultValue={entry?.notes ?? ""} maxLength={5000} rows={3} /></label>
    </>
  );

  return (
    <PhotoViewer photos={gallery} name={name} t={t} locale={locale}>
      <header className="tree-hero">
        <Link className="tree-back" href="/collection">{t.back}</Link>
        {cover ? (
          <PhotoLink className="tree-portrait" id={cover.id}>
            <img src={`/api/photos/${cover.id}`} alt={`${name} · ${formatDate(cover.takenOn)}`} />
            <span aria-hidden="true"><ActionIcon name="camera" />{formatDate(cover.takenOn)}</span>
          </PhotoLink>
        ) : <div className="tree-illustration" aria-hidden="true" />}
        <div className="tree-overview">
          <h1>{name}</h1>
          {bonsai.alias && <i>{bonsai.species}</i>}
          {(bonsai.origin || bonsai.acquiredOn || bonsai.price) && <dl className="tree-facts">
            {bonsai.origin && <div><dt>{t.origin}</dt><dd>{t[origins.find(origin => origin === bonsai.origin) ?? "other"]}</dd></div>}
            {bonsai.acquiredOn && <div><dt>{t.acquisitionDate}</dt><dd>{formatDate(bonsai.acquiredOn)}</dd></div>}
            {bonsai.price && <div><dt>{t.purchasePrice}</dt><dd>{bonsai.price.toString()}</dd></div>}
          </dl>}
          <div className="tree-actions">
            <ModalButton className="primary" target="new-entry"><ActionIcon name="add" />{t.newEntry}</ModalButton>
            <ModalButton className="secondary icon-button" target="add-photo" label={t.addPhoto}><ActionIcon name="camera" /></ModalButton>
            <ModalButton className="secondary icon-button" target="add-reminder" label={labels.add}><ActionIcon name="calendar" /></ModalButton>
            <ModalButton className="secondary icon-button" target="edit-tree" label={t.edit}><ActionIcon name="edit" /></ModalButton>
            <form action={deleteBonsai.bind(null, id)}>
              <DeleteButton label={t.delete} subject={`${labels.tree} · ${name}`} confirmMessage={t.confirmDelete} close={t.close} />
            </form>
          </div>
        </div>
      </header>
      {bonsai.notes && <p className="tree-notes">{bonsai.notes}</p>}
      {query.error && <p className="notice error" role="alert">{t.formError}</p>}
      <div className="collection-layout">
        {upcoming.length > 0 && <aside className="tree-agenda" aria-label={labels.agenda}>
          <h2><Link href={`/agenda?tree=${id}`}>{labels.agenda}</Link></h2>
          {upcoming.map(({ date, task }) => (
            <a key={task.id} href={`/agenda#task-${task.id}`}>
              <time dateTime={date.toISOString().slice(0, 10)}>{formatDate(date)}</time>
              <span>{task.title}</span>
            </a>
          ))}
        </aside>}
        <section className="panel" id="journal">
            <div className="record-heading">
              <h2>{t.history}</h2>
              {cover && <ModalButton className="secondary" target="photos">{t.photos}</ModalButton>}
            </div>
            {timeline.length === 0 && <p>{t.noEntries}</p>}
            {timeline.map(({ entry, date, photos }) => (
              <article className="event" id={entry ? `entry-${entry.id}` : undefined} key={entry?.id ?? photos[0].id}>
                <time dateTime={date.toISOString().slice(0, 10)}>{formatDate(date)}</time>
                <h3>{entry ? t[kinds.find((kind) => kind === entry.kind) ?? "other"] : t.photos}{photos.length > 1 && ` (${photos.length})`}</h3>
                {entry?.notes && <p>{entry.notes}</p>}
                {photos.length > 0 && <div className="event-photos">
                  {photos.map(photo => (
                    <PhotoLink key={photo.id} id={photo.id}>
                      <img id={`photo-${photo.id}`} loading="lazy" src={`/api/photos/${photo.id}`} alt={`${name} · ${formatDate(photo.takenOn)}`} />
                    </PhotoLink>
                  ))}
                </div>}
                {entry && <div className="record-actions">
                  <ModalButton className="secondary icon-button" label={t.editEntry} target={`edit-${entry.id}`}><ActionIcon name="edit" /></ModalButton>
                  <form action={deleteEntry.bind(null, id, entry.id)}>
                    <DeleteButton label={t.delete} subject={`${t.history} · ${formatDate(date)}`} close={t.close} confirmMessage={t.confirmDelete} />
                  </form>
                </div>}
                {entry && <Modal id={`edit-${entry.id}`} title={t.editEntry} close={t.close}>
                  <form action={saveEntry.bind(null, id, entry.id)} className="form-grid">
                    {entryFields(entry)}
                    <SubmitButton className="primary">{t.save}</SubmitButton>
                  </form>
                </Modal>}
              </article>
            ))}
        </section>
      </div>
      <Gallery tree={id} today={today} t={t} locale={locale}
        entries={bonsai.entries.map(entry => ({
          id: entry.id, label: `${formatDate(entry.performedOn)} · ${t[kinds.find(k => k === entry.kind) ?? "other"]} · ${entry.notes?.slice(0, 40) ?? ""}`,
        }))}
        photos={gallery} />
      <Modal id="add-reminder" title={labels.add} close={t.close} key={`reminder-${bonsai.reminders.length}-${query.error}`}>
        <ReminderForm treeId={id} locale={locale} today={today} close={t.close}>
          <strong>{labels.tree} · {name}</strong>
        </ReminderForm>
      </Modal>
      <Modal id="new-entry" title={t.newEntry} close={t.close} key={`entry-${bonsai.entries.length}-${query.error}`}>
        <PhotoForm tree={id} t={t} action={saveEntry.bind(null, id, null)}>{entryFields()}</PhotoForm>
      </Modal>
      <Modal id="edit-tree" title={t.edit} close={t.close} key={`${bonsai.updatedAt.getTime()}-${query.error}`}>
          <form action={updateBonsai.bind(null, id)} className="form-grid">
            <label>{t.species}<input name="species" defaultValue={bonsai.species} maxLength={200} required /></label>
            <label>{t.alias}<input name="alias" defaultValue={bonsai.alias ?? ""} maxLength={200} /></label>
            <label>{t.origin}<select name="origin" defaultValue={bonsai.origin ?? ""}><option value="">{t.unknown}</option>{origins.map((origin) => <option key={origin} value={origin}>{t[origin]}</option>)}</select></label>
            <DateField name="acquired" label={t.acquired} defaultValue={bonsai.acquiredOn?.toISOString().slice(0, 10)} locale={locale} close={t.close} />
            <label>{t.price}<input name="price" type="number" step="0.01" min="0" max="9999999999.99" defaultValue={bonsai.price?.toString() ?? ""} /></label>
            <label>{t.notes}<textarea name="notes" defaultValue={bonsai.notes ?? ""} maxLength={5000} rows={3} /></label>
            <SubmitButton className="primary">{t.save}</SubmitButton>
          </form>
      </Modal>
    </PhotoViewer>
  );
}
