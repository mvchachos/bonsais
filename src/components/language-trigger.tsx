import { localeNames, type Locale } from "@/lib/i18n";

export const flags: Record<Locale, string> = {
  en: "🇬🇧", es: "🇪🇸", zh: "🇨🇳", hi: "🇮🇳", ar: "🇸🇦", pt: "🇧🇷",
};

export function LanguageTrigger({ locale, label }: { locale: Locale; label: string }) {
  return (
    <button className="language-trigger" popoverTarget="languages" aria-label={`${label}: ${localeNames[locale]}`}>
      {flags[locale]}
    </button>
  );
}
