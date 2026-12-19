"use client";

import { useRef } from "react";

export function SearchLink({ label, hint }: { label: string; hint: string }) {
  const popup = useRef<HTMLFormElement>(null);

  return (
    <>
      <a href="/collection#search" onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        const field = document.getElementById("search");
        if (field instanceof HTMLInputElement) {
          event.preventDefault();
          field.focus();
          field.scrollIntoView({ block: "center" });
        } else if (window.matchMedia("(max-width: 750px)").matches && popup.current?.showPopover) {
          event.preventDefault();
          popup.current.showPopover();
          popup.current.querySelector("input")?.focus();
        }
      }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></svg>
        {label}
      </a>
      <form ref={popup} popover="auto" action="/collection" className="panel editor form-grid quick-search" role="search">
        <label>{hint}<input name="q" type="search" maxLength={200} /></label>
        <button type="submit" className="primary">{label}</button>
      </form>
    </>
  );
}
