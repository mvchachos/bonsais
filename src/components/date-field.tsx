"use client";

import { useId, useRef, useState } from "react";
import { DayPicker } from "react-day-picker";
import { ar, enUS, es, hi, ptBR, zhCN } from "react-day-picker/locale";
import type { Locale } from "@/lib/i18n";
import { Modal } from "./modal";

const calendars = { ar, en: enUS, es, hi, pt: ptBR, zh: zhCN };

export function DateField({ name, label, close, locale, defaultValue, required, readOnly }: {
  name: string; label: string; close: string; locale: Locale;
  defaultValue?: string; required?: boolean; readOnly?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<Date>();
  const [opened, setOpened] = useState(false);

  function open() {
    const dialog = document.getElementById(id);
    if (readOnly || !input.current || !(dialog instanceof HTMLDialogElement)) return;

    const value = input.current.value;
    setSelected(value ? new Date(`${value}T12:00:00`) : undefined);
    setOpened(true);
    dialog.showModal();
  }

  return (
    <div className="date-field">
      <label>{label}
        <input type="date" ref={input} name={name} defaultValue={defaultValue} required={required} readOnly={readOnly}
          onClick={event => { event.preventDefault(); open(); }} />
      </label>
      {!readOnly && <>
        <button type="button" className="calendar-trigger" aria-label={label} aria-haspopup="dialog" onClick={open}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 2v6m10-6v6M3 11h18" /></svg>
        </button>
        <Modal id={id} title={label} close={close} className="calendar" onClose={() => setOpened(false)}>
          {opened && <DayPicker mode="single" required autoFocus locale={calendars[locale]} dir={locale === "ar" ? "rtl" : "ltr"}
            captionLayout="dropdown" selected={selected} defaultMonth={selected}
            startMonth={new Date(Math.min(1900, selected?.getFullYear() ?? 1900), 0)}
            endMonth={new Date(Math.max(new Date().getFullYear() + 100, selected?.getFullYear() ?? 0), 11)}
            onSelect={day => {
              if (!input.current) return;
              input.current.value = new Date(day.getTime() - day.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
              document.getElementById(id)?.closest("dialog")?.close();
            }} />}
        </Modal>
      </>}
    </div>
  );
}
