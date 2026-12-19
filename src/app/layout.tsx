import type { Metadata } from "next";
import { getMessages, locales, localeNames, type Locale } from "@/lib/i18n";
import { changeLocale } from "@/actions/locale";
import "./style.css";

const flags: Record<Locale, string> = {
  en: "🇬🇧", es: "🇪🇸", zh: "🇨🇳", hi: "🇮🇳", ar: "🇸🇦", pt: "🇧🇷",
};

export const metadata: Metadata = {
  title: "Bonsais",
  description: "A private home for your bonsai collection.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { locale, t } = await getMessages();

  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <body>
        <header className="topbar">
          <a className="brand" href="/"><span className="brand-mark">✳</span> {t.brand}</a>
          <button className="language-trigger" popoverTarget="languages" aria-label={`${t.language}: ${localeNames[locale]}`}>
            {flags[locale]}
          </button>
          <form key={locale} id="languages" popover="auto" action={changeLocale} className="language-form">
            {locales.map(item => (
              <button key={item} name="locale" value={item} lang={item} aria-current={item === locale}
                type={item === locale ? "button" : "submit"} popoverTarget={item === locale ? "languages" : undefined}>
                <span aria-hidden="true">{flags[item]}</span> {localeNames[item]}
              </button>
            ))}
          </form>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
