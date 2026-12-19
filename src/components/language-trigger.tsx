import { localeNames, type Locale } from "@/lib/i18n";
import { ModalButton } from "./modal";

export const flags: Record<Locale, string> = {
  en: "🇬🇧", es: "🇪🇸", zh: "🇨🇳", hi: "🇮🇳", ar: "🇸🇦", pt: "🇧🇷",
};

export function LanguageTrigger({ locale, label }: { locale: Locale; label: string }) {
  return (
    <ModalButton className="language-trigger" target="languages" label={`${label}: ${localeNames[locale]}`}>
      {flags[locale]}
    </ModalButton>
  );
}
