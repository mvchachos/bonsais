export function dateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000-")) return null;
  const date = new Date(`${value}T00:00:00.000Z`);

  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export const kinds = ["note", "pruning", "repotting", "fertilizing", "treatment", "other"] as const;
export const origins = ["bought", "collected", "cutting", "airLayer", "other"] as const;

export function journalData(form: FormData) {
  const kind = String(form.get("kind") ?? "");
  const notes = String(form.get("notes") ?? "").trim();
  const performedOn = dateOnly(String(form.get("performed") ?? ""));
  if (!kinds.some(value => value === kind) || notes.length > 5000 || !performedOn) return null;

  return { kind, notes: notes || null, performedOn };
}
