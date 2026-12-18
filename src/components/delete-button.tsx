"use client";

export function DeleteButton({ label, confirmMessage }: { label: string; confirmMessage: string }) {
  return <button className="danger" type="submit" onClick={(event) => {
    if (!window.confirm(confirmMessage)) event.preventDefault();
  }}>{label}</button>;
}
