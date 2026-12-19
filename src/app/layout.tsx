import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@/auth";
import { logout } from "@/actions/auth";
import { SearchLink } from "@/components/search-link";
import { Modal } from "@/components/modal";
import "react-day-picker/style.css";
import { agendaMessages } from "@/lib/agenda-messages";
import { getMessages, locales, localeNames } from "@/lib/i18n";
import { flags, LanguageTrigger } from "@/components/language-trigger";
import { changeLocale } from "@/actions/locale";
import "./style.css";

export const metadata: Metadata = {
  title: "Bonsais",
  description: "A private home for your bonsai collection.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [{ locale, t }, session] = await Promise.all([getMessages(), auth()]);
  const signedIn = !!session?.user?.id;

  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <body>
        <header className="topbar">
          <Link className="brand" href="/">
            <svg viewBox="0 0 40 40" aria-hidden="true">
              <circle cx="20" cy="20" r="20" fill="var(--blue)" />
              <path fill="currentColor" d="M8 26h24l-4 6H12zm9-1 3-5-7-2H6q1-7 9-6 3-8 12-4l5 5H21l-3 3 5 2q7-6 12 3H24l-1 4z" />
            </svg>
            {t.brand}
          </Link>
          {signedIn && <nav className="main-nav">
            <Link href="/collection">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" /></svg>
              {t.collection}
            </Link>
            <SearchLink label={t.search} mobile />
            <Link href="/agenda">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 2v6m10-6v6M3 11h18" /></svg>
              {agendaMessages[locale].agenda}
            </Link>
          </nav>}
          <LanguageTrigger locale={locale} label={t.language} />
          {signedIn && <>
            <SearchLink label={t.search} />
            <Link className="account-link" href="/profile" aria-label={t.profile} title={t.profile}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="7" r="4" /><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" />
              </svg>
            </Link>
            <form action={logout}>
              <button className="logout" title={t.signout} aria-label={t.signout}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M10 3H4v18h6M9 12h12m-5-5 5 5-5 5" />
                </svg>
                <span>{t.signout}</span>
              </button>
            </form>
          </>}
        </header>
        {signedIn && <Modal id="quick-search" title={t.search} close={t.close}>
          <form action="/collection" className="form-grid" role="search">
            <label>{t.searchCollection}<input name="q" type="search" maxLength={200} /></label>
            <button type="submit" className="primary">{t.search}</button>
          </form>
        </Modal>}
        <Modal key={locale} id="languages" title={t.language} close={t.close}>
          <form action={changeLocale} className="language-form">
            {locales.map(item => (
              <button key={item} name="locale" value={item} lang={item} aria-current={item === locale}
                type="submit" disabled={item === locale}>
                <span aria-hidden="true">{flags[item]}</span> {localeNames[item]}
              </button>
            ))}
          </form>
        </Modal>
        <main>{children}</main>
      </body>
    </html>
  );
}
