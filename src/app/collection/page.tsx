import { createBonsai } from "@/actions/bonsai";
import { logout } from "@/actions/auth";
import { requireUserId } from "@/lib/account";
import { getDb } from "@/lib/db";
import { getMessages } from "@/lib/i18n";
import { agendaMessages } from "@/lib/agenda-messages";
import { SpeciesInput } from "@/components/species-input";
import Link from "next/link";

export default async function Collection({ searchParams }: { searchParams: Promise<{ error?: string; q?: string | string[] }> }) {
  const userId = await requireUserId();
  const [{ t, locale }, params] = await Promise.all([getMessages(), searchParams]);
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const search = query.replace(/[\\%_]/g, "\\$&");
  const bonsais = await getDb().bonsai.findMany({
    where: {
      userId,
      ...(search && {
        OR: [
          { species: { contains: search, mode: "insensitive" } },
          { alias: { contains: search, mode: "insensitive" } },
        ],
      }),
    },
    orderBy: { createdAt: "desc" },
    include: { photos: {
      select: { id: true }, take: 1,
      orderBy: [{ cover: "desc" }, { takenOn: "desc" }, { createdAt: "desc" }],
    } },
  });

  return (
    <div className="container">
      <div className="page-heading">
        <div><span className="eyebrow">BONSAIS / JOURNAL</span><h1>{t.collection}</h1><p>{t.collectionIntro}</p></div>
        <div className="heading-actions">
          <Link href="/agenda">{agendaMessages[locale].agenda}</Link>
          <form action={logout}><button type="submit" className="secondary">{t.signout}</button></form>
        </div>
      </div>
      <div className="collection-layout">
        <section>
          <form action="/collection" className="form-grid collection-search" role="search">
            <label>{t.searchCollection}<input name="q" type="search" defaultValue={query} maxLength={200} /></label>
            <button type="submit" className="secondary">{t.search}</button>
          </form>
          {bonsais.length === 0 ? <p className="panel empty">{query ? t.noSearchResults : t.empty}</p> : (
            <div className="card-grid">
              {bonsais.map((bonsai) => (
                <article className="panel tree-card" key={bonsai.id}>
                  {bonsai.photos[0] ? <img className="cover" loading="lazy" src={`/api/photos/${bonsai.photos[0].id}`} alt="" />
                    : <div className="tree-illustration" aria-hidden="true">✳</div>}
                  <h2>{bonsai.alias || bonsai.species}</h2>
                  {bonsai.alias && <p><i>{bonsai.species}</i></p>}
                  {bonsai.notes && <p>{bonsai.notes}</p>}
                  <Link href={`/collection/${bonsai.id}`}>{t.details}</Link>
                </article>
              ))}
            </div>
          )}
        </section>
        <section className="panel create-panel">
          <h2>{t.add}</h2>
          {params.error && <p className="notice error" role="alert">{t.invalid}</p>}
          <form action={createBonsai} className="form-grid">
            <SpeciesInput labels={{ species: t.species, hint: t.speciesHint, loading: t.speciesLoading, unavailable: t.speciesUnavailable, credit: t.speciesCredit }} />
            <label>{t.alias}<input name="alias" maxLength={200} /></label>
            <label>{t.acquired}<input name="acquired" type="date" /></label>
            <label>{t.notes}<textarea name="notes" maxLength={5000} rows={3} /></label>
            <button className="primary" type="submit">{t.save}</button>
          </form>
        </section>
      </div>
    </div>
  );
}
