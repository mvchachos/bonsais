import type { ReactNode } from "react";
import { createReminder } from "@/actions/reminder";
import { recurrences } from "@/lib/agenda";
import { agendaMessages } from "@/lib/agenda-messages";
import type { Locale } from "@/lib/i18n";
import { DateField } from "./date-field";
import { SubmitButton } from "./submit-button";

export function ReminderForm({ treeId = null, locale, today, close, children }: {
  treeId?: string | null; locale: Locale; today: string; close: string; children: ReactNode;
}) {
  const labels = agendaMessages[locale];

  return (
    <form action={createReminder.bind(null, treeId)} className="form-grid">
      {children}
      <label>{labels.title}<input name="title" maxLength={200} required /></label>
      <DateField label={labels.date} name="startOn" defaultValue={today} required locale={locale} close={close} />
      <label>{labels.repeat}<select name="recurrence">{recurrences.map(value => <option key={value} value={value}>{labels[value]}</option>)}</select></label>
      <label>{labels.notes}<textarea name="notes" maxLength={5000} /></label>
      <SubmitButton className="primary">{labels.save}</SubmitButton>
    </form>
  );
}
