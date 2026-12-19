"use client";

import type { ComponentPropsWithoutRef } from "react";
import { useFormStatus } from "react-dom";

export function SubmitButton({ disabled, ...props }: ComponentPropsWithoutRef<"button">) {
  const { pending } = useFormStatus();

  return <button {...props} type="submit" disabled={pending || disabled} aria-busy={pending || undefined} />;
}
