"use client";

import { Modal } from "./modal";

export function SearchLink({ label, hint, close }: { label: string; hint: string; close: string }) {
  return (
    <>
      <a href="/collection#search" onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        const field = document.getElementById("search");
        if (field instanceof HTMLInputElement) {
          event.preventDefault();
          field.focus();
          field.scrollIntoView({ block: "center" });
        } else if (window.matchMedia("(max-width: 750px)").matches) {
          const popup = document.getElementById("quick-search");
          if (!(popup instanceof HTMLDialogElement)) return;

          event.preventDefault();
          popup.showModal();
          popup.querySelector("input")?.focus();
        }
      }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></svg>
        {label}
      </a>
      <Modal id="quick-search" title={label} close={close}>
        <form action="/collection" className="form-grid" role="search">
          <label>{hint}<input name="q" type="search" maxLength={200} /></label>
          <button type="submit" className="primary">{label}</button>
        </form>
      </Modal>
    </>
  );
}
