"use server";

import { compare, hash } from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { requireUserId } from "@/lib/account";
import { getDb } from "@/lib/db";
import { getLocale } from "@/lib/i18n";
import { allowAttempt } from "@/lib/rate-limit";

export async function savePreferences(form: FormData) {
  const id = await requireUserId();
  const timezone = String(form.get("timezone") ?? "");
  const displayName = String(form.get("displayName") ?? "").trim();
  if (displayName.length > 80 || (timezone !== "UTC" && !Intl.supportedValuesOf("timeZone").includes(timezone))) {
    redirect("/profile?error=invalid");
  }

  await getDb().user.update({
    where: { id },
    data: { displayName: displayName || null, timezone, locale: await getLocale(), emailReminders: form.get("emailReminders") === "on" },
  });
  revalidatePath("/", "layout");
  redirect("/profile?saved=1");
}

export async function changePassword(form: FormData) {
  const id = await requireUserId();
  const current = String(form.get("currentPassword") ?? "");
  const password = String(form.get("password") ?? "");
  if (!current || Buffer.byteLength(current) > 72 || password.length < 12 || Buffer.byteLength(password) > 72 ||
      password !== form.get("confirmPassword") || !await allowAttempt("change-password", id, 10, 15)) {
    redirect("/profile?error=password");
  }

  const { passwordHash } = await getDb().user.findUniqueOrThrow({ where: { id }, select: { passwordHash: true } });
  if (!await compare(current, passwordHash)) redirect("/profile?error=password");

  const result = await getDb().user.updateMany({
    where: { id, passwordHash },
    data: { passwordHash: await hash(password, 12), resetTokenHash: null, resetExpiresAt: null, sessionVersion: { increment: 1 } },
  });
  if (!result.count) redirect("/profile?error=password");
  await signOut({ redirectTo: "/login?reset=1" });
}
