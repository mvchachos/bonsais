import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteBonsai, deleteEntry, saveEntry, updateBonsai } from "@/actions/bonsai";
import { DeleteButton } from "@/components/delete-button";
import { requireUserId } from "@/lib/account";
import { getDb } from "@/lib/db";
import { kinds, origins } from "@/lib/form-data";
import { getMessages } from "@/lib/i18n";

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
      include: { entries: { orderBy: [{ performedOn: "desc" }, { createdAt: "desc" }] } },
    }),
  ]);
  if (!bonsai) notFound();

  const formatDate = (date: Date) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(date);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="container">
      <Link href="/collection">{t.back}</Link>
      <div className="page-heading"><div><h1>{bonsai.alias || bonsai.species}</h1><p><i>{bonsai.species}</i></p></div></div>
      {query.error && <p className="notice error" role="alert">{t.formError}</p>}
      <div className="collection-layout">
        <section>
          <div className="panel">
            <h2>{t.history}</h2>
            {bonsai.entries.length === 0 && <p>{t.noEntries}</p>}
            {bonsai.entries.map((entry) => (
              <details className="entry" key={entry.id}>
                <summary><strong>{t[kinds.find((kind) => kind === entry.kind) ?? "other"]}</strong> · {formatDate(entry.performedOn)}</summary>
                <form action={saveEntry.bind(null, id, entry.id)} className="form-grid entry-form">
                  <label>{t.kind}<select name="kind" defaultValue={entry.kind}>{kinds.map((kind) => <option key={kind} value={kind}>{t[kind]}</option>)}</select></label>
                  <label>{t.performed}<input name="performed" type="date" defaultValue={entry.performedOn.toISOString().slice(0, 10)} required /></label>
                  <label>{t.notes}<textarea name="notes" defaultValue={entry.notes ?? ""} maxLength={5000} rows={3} /></label>
                  <button className="primary">{t.save}</button>
                </form>
                <form action={deleteEntry.bind(null, id, entry.id)}><DeleteButton label={t.delete} confirmMessage={t.confirmDelete} /></form>
              </details>
            ))}
          </div>
          <section className="panel section-gap">
            <h2>{t.newEntry}</h2>
            <form action={saveEntry.bind(null, id, null)} className="form-grid">
              <label>{t.kind}<select name="kind">{kinds.map((kind) => <option key={kind} value={kind}>{t[kind]}</option>)}</select></label>
              <label>{t.performed}<input name="performed" type="date" defaultValue={today} required /></label>
              <label>{t.notes}<textarea name="notes" maxLength={5000} rows={3} /></label>
              <button className="primary">{t.save}</button>
            </form>
          </section>
        </section>
        <section className="panel">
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
    </div>
  );
}
