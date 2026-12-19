"use client";

import type { ReactNode } from "react";

export function ModalButton({ target, className, children, label }: {
  target: string; className: string; children: ReactNode; label?: string;
}) {
  return (
    <button type="button" className={className} aria-label={label} title={label} aria-haspopup="dialog" aria-controls={target}
      onClick={() => {
        const dialog = document.getElementById(target);
        if (!(dialog instanceof HTMLDialogElement)) throw new Error(`Missing dialog: ${target}`);
        dialog.showModal();
      }}>
      {children}
    </button>
  );
}

export function Modal({ id, title, close, children, className = "", onClose }: {
  id: string; title: string; close: string; children: ReactNode; className?: string; onClose?: () => void;
}) {
  return (
    <dialog id={id} className={`editor ${className}`} aria-labelledby={`${id}-title`} onClose={onClose}
      onReset={event => event.currentTarget.close()}
      onKeyDown={event => {
        if (event.key !== "Escape" || event.defaultPrevented) return;

        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.close();
      }}>
      <div className="editor-heading">
        <h2 id={`${id}-title`}>{title}</h2>
        <button type="button" className="dismiss" aria-label={close} onClick={event => event.currentTarget.closest("dialog")?.close()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </div>
      <div className="editor-content">{children}</div>
    </dialog>
  );
}
