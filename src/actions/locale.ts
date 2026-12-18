"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { locales } from "@/lib/i18n";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";

export async function changeLocale(form: FormData) {
  const locale = locales.find((item) => item === form.get("locale"));
  if (!locale) throw new Error("Invalid locale");

  const id = (await auth())?.user?.id;
  if (id) await getDb().user.update({ where: { id }, data: { locale } });

  (await cookies()).set("bonsais-locale", locale, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 31_536_000,
  });
  revalidatePath("/", "layout");
}
