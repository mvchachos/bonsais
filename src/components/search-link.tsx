"use client";

import Form from "next/form";
import { SubmitButton } from "./submit-button";

export function QuickSearch({ label, hint }: { label: string; hint: string }) {
  return (
    <Form action="/collection" className="form-grid" role="search"
      onSubmit={event => event.currentTarget.closest("dialog")?.close()}>
      <label>{hint}<input name="q" type="search" maxLength={200} /></label>
      <SubmitButton className="primary">{label}</SubmitButton>
    </Form>
  );
}

export function SearchLink({ label, mobile = false }: { label: string; mobile?: boolean }) {
  return (
    <a href="/collection#search" className={mobile ? "mobile-search" : "account-link desktop-search"}
      aria-label={label} title={label} aria-haspopup={mobile ? undefined : "dialog"} aria-controls="quick-search"
      onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        const field = mobile && document.getElementById("search");
        if (field instanceof HTMLInputElement) {
          event.preventDefault();
          field.focus();
          field.scrollIntoView({ block: "center" });

          return;
        }

        const popup = document.getElementById("quick-search");
        if (!(popup instanceof HTMLDialogElement)) return;

        event.preventDefault();
        popup.showModal();
        popup.querySelector("input")?.focus();
      }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></svg>
      {mobile && label}
    </a>
  );
}
