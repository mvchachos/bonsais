import { createBonsai } from "@/actions/bonsai";
import { requireUserId } from "@/lib/account";
import { getDb } from "@/lib/db";
import { getMessages } from "@/lib/i18n";
import { SpeciesInput } from "@/components/species-input";
import { ActionIcon } from "@/components/action-icon";
import { DateField } from "@/components/date-field";
import { Modal, ModalButton } from "@/components/modal";
import Link from "next/link";
import { kinds, origins } from "@/lib/form-data";
import { agendaMessages } from "@/lib/agenda-messages";
import { backupMessages } from "@/lib/backup-messages";
import { CollectionBackup } from "@/components/collection-backup";

export default async function Collection({ searchParams }: { searchParams: Promise<{ error?: string; q?: string | string[] }> }) {
  const userId = await requireUserId();
  const [{ t, locale }, params] = await Promise.all([getMessages(), searchParams]);
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const search = query.replace(/[\\%_]/g, "\\$&");
  const contains = { contains: search, mode: "insensitive" as const };
  const matches = (label: string) => label.toLocaleLowerCase(locale).includes(query.toLocaleLowerCase(locale));
  const entryFilter = { OR: [{ notes: contains }, { kind: { in: kinds.filter(kind => matches(t[kind])) } }] };
  const taskFilter = { userId, OR: [{ title: contains }, { notes: contains }] };
  const bonsais = await getDb().bonsai.findMany({
    where: {
      userId,
      ...(search && {
        OR: [
          { species: contains }, { alias: contains }, { notes: contains },
          { origin: { in: origins.filter(origin => matches(t[origin])) } },
          { entries: { some: entryFilter } }, { reminders: { some: taskFilter } },
        ],
      }),
    },
    orderBy: { createdAt: "desc" },
    include: {
      entries: search ? { where: entryFilter, select: { id: true, performedOn: true, kind: true }, orderBy: { performedOn: "desc" } } : false,
      reminders: search ? { where: taskFilter, select: { id: true, title: true }, orderBy: { startOn: "asc" } } : false,
      photos: {
        select: { id: true }, take: 1,
        orderBy: [{ cover: "desc" }, { takenOn: "desc" }, { createdAt: "desc" }],
      },
    },
  });

  return (
    <div className="container">
      <div className="page-heading collection-hero">
        <div><span className="eyebrow">{t.brand} / {t.history}</span><h1>{t.collection}</h1><p>{t.collectionIntro}</p></div>
        <div className="tree-actions">
          <CollectionBackup labels={backupMessages[locale]} close={t.close} />
          <ModalButton className="primary" target="add-tree"><ActionIcon name="add" />{t.add}</ModalButton>
        </div>
      </div>
      {params.error && <p className="notice error" role="alert">{t.invalid}</p>}
      <div className={query ? "search-results" : undefined}>
        <section>
          <form action="/collection" className="form-grid collection-search" role="search">
            <label>{t.searchCollection}<input id="search" name="q" type="search" defaultValue={query} maxLength={200} /></label>
            <button type="submit" className="secondary">{t.search}</button>
          </form>
          {bonsais.length === 0 ? <p className="panel empty">{query ? t.noSearchResults : t.empty}</p> : (
            <div className="card-grid">
              {bonsais.map((bonsai) => (
                <article className="panel tree-card" key={bonsai.id}>
                  {bonsai.photos[0] ? <img className="cover" loading="lazy" src={`/api/photos/${bonsai.photos[0].id}`} alt="" />
                    : <div className="tree-illustration" aria-hidden="true" />}
                  <h2>{bonsai.alias || bonsai.species}</h2>
                  {bonsai.alias && <p><i>{bonsai.species}</i></p>}
                  {bonsai.notes && <p>{bonsai.notes}</p>}
                  {bonsai.entries?.map(entry => (
                    <a className="match" key={entry.id} href={`/collection/${bonsai.id}#entry-${entry.id}`}>
                      {t.history} · {t[kinds.find(kind => kind === entry.kind) ?? "other"]} · {entry.performedOn.toLocaleDateString(locale, { timeZone: "UTC" })}
                    </a>
                  ))}
                  {bonsai.reminders?.map(task => (
                    <a className="match" key={task.id} href={`/agenda#task-${task.id}`}>{agendaMessages[locale].agenda} · {task.title}</a>
                  ))}
                  <Link href={`/collection/${bonsai.id}`}>{t.details}</Link>
                </article>
              ))}
            </div>
          )}
        </section>
        <Modal id="add-tree" title={t.add} close={t.close} key={`${bonsais[0]?.id}-${params.error}`}>
          <form action={createBonsai} className="form-grid">
            <SpeciesInput labels={{ species: t.species, hint: t.speciesHint, loading: t.speciesLoading, unavailable: t.speciesUnavailable, credit: t.speciesCredit }} />
            <label>{t.alias}<input name="alias" maxLength={200} /></label>
            <DateField name="acquired" label={t.acquired} locale={locale} close={t.close} />
            <label>{t.notes}<textarea name="notes" maxLength={5000} rows={3} /></label>
            <button className="primary" type="submit">{t.save}</button>
          </form>
        </Modal>
      </div>
    </div>
  );
}
