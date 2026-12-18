import type { Metadata } from "next";
import { getMessages, locales, localeNames } from "@/lib/i18n";
import { changeLocale } from "@/actions/locale";
import "./style.css";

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
          <form action={changeLocale} className="language-form">
            <label htmlFor="locale">{t.language}</label>
            <select id="locale" name="locale" defaultValue={locale}>
              {locales.map((item) => <option key={item} value={item}>{localeNames[item]}</option>)}
            </select>
            <button type="submit">{t.save}</button>
          </form>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
