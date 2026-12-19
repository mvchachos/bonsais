import Link from "next/link";
import { login } from "@/actions/auth";
import { LanguageTrigger } from "@/components/language-trigger";
import { getMessages } from "@/lib/i18n";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; registered?: string; reset?: string }> }) {
  const { t, locale } = await getMessages();
  const params = await searchParams;

  return (
    <div className="auth-layout splash">
      <div className="splash-art">
        <h1>{t.brand}</h1>
        <input className="pause-scene" type="checkbox" aria-label={t.pauseScene} title={t.pauseScene} />
        <svg className="splash-tree" viewBox="0 0 480 320" aria-hidden="true">
          <defs>
            <clipPath id="horizon"><circle cx="240" cy="151" r="144" /></clipPath>
            <g id="flower">
              <path fill="white" d="M0-5C-9-16-17-2-7 1C-18 9-4 17 0 7C5 17 17 8 7 1C18-4 8-16 0-5Z" />
              <circle r="4" fill="var(--yellow)" />
            </g>
          </defs>
          <g className="sun rays" fill="white">
            <path d="M156 91l2400-820v570zM156 91l2400 180v520zM156 91l1600 2100h-750zM156 91l-480 2100h-520zM156 91l-2400 880v-640zM156 91l-2400-950v-720zM156 91l-590-2200h650zM156 91l1550-2200h830z" />
          </g>
          <g clipPath="url(#horizon)">
            <rect className="sky" width="480" height="320" />
            <g className="stars" fill="white">
              <path d="M170 48l3 11 10 3-10 3-3 11-3-11-10-3 10-3zm125 28 2 8 8 2-8 2-2 8-2-8-8-2 8-2z"/>
              <circle cx="228" cy="35" r="3" /><circle cx="342" cy="125" r="4" /><circle cx="135" cy="139" r="3" />
            </g>
            <path className="moon" fill="#e4f7ff" d="M275 24a29 29 0 1 0 30 41 28 28 0 0 1-30-41Z" />
            <circle className="sun" cx="156" cy="91" r="42" fill="var(--yellow)" />
            <path className="ridge" fill="#258dd9" d="M90 210 172 150 265 211 322 157 390 189V300H90Z" />
            <path fill="#12619e" d="M90 193Q165 195 239 232Q334 188 390 201V300H90Z" />
          </g>
          <path className="wind" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round"
            d="M68 96h67m-38-12h28m204-15h82m-56-12h26M60 213h108m-54 12h41m157-16h107" />
          <ellipse cx="240" cy="295" rx="187" ry="6" />
          <g className="sapling">
            <use href="/bonsai.svg#trunk" />
            {["lower", "left", "right", "crown"].map(part => <use key={part} className={`branch ${part}`} href={`/bonsai.svg#${part}`} />)}
            <use className="needles" href="/bonsai.svg#needles" />
            {[[394, 163], [330, 174], [108, 144], [164, 122], [190, 141], [357, 107], [300, 116], [202, 72], [255, 43], [306, 59]].map(([x, y], i) => (
              <g key={x} transform={`translate(${x} ${y}) scale(${i % 2 ? .62 : .9})`}>
                <use className="blossom" href="#flower" style={{ animationDelay: `${5 + i * .2}s` }} />
              </g>
            ))}
          </g>
          <use href="/bonsai.svg#pot" />
          {[0, 1, 2].map(i => <path key={i} className="petal" d="M0 0Q4-15 19-10Q15 3 0 0" />)}
        </svg>
        <p>{t.intro}</p>
      </div>
      <section className="panel auth-panel">
        <div className="splash-heading">
          <h2>{t.login}</h2>
          <LanguageTrigger locale={locale} label={t.language} />
        </div>
        {params.error && <p className="notice error" role="alert">{t.loginError}</p>}
        {params.registered && <p className="notice" role="status">{t.registered}</p>}
        {params.reset && <p className="notice" role="status">{t.resetDone}</p>}
        <form action={login} className="form-grid">
          <label>{t.email}<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <label>{t.password}<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="primary" type="submit">{t.login}</button>
        </form>
        <p><Link href="/forgot-password">{t.forgot}</Link></p>
        <p>{t.noAccount} <Link href="/signup">{t.signup}</Link></p>
      </section>
    </div>
  );
}
