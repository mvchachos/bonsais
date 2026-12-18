"use server";

import { hash } from "bcryptjs";
import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";
import { getDb } from "@/lib/db";
import { allowAttempt } from "@/lib/rate-limit";
import { Prisma } from "@/generated/prisma/client";
import { createHash, randomBytes } from "node:crypto";
import { Resend } from "resend";
import { getMessages } from "@/lib/i18n";

function credentials(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");

  return { email, password };
}

export async function login(form: FormData) {
  const { email, password } = credentials(form);
  try {
    await signIn("credentials", { email, password, redirectTo: "/collection" });
  } catch (error) {
    if (error instanceof AuthError) redirect("/login?error=invalid");
    throw error;
  }
}

export async function register(form: FormData) {
  const { email, password } = credentials(form);
  const headerList = await headers();
  const ip = headerList.get("x-vercel-forwarded-for")?.split(",")[0].trim() ?? "unknown";

  if (!(await allowAttempt("register", ip, 10, 15))) redirect("/signup?error=rate");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      password.length < 12 || Buffer.byteLength(password) > 72 ||
      password !== String(form.get("confirmPassword") ?? "")) {
    redirect("/signup?error=invalid");
  }

  const passwordHash = await hash(password, 12);
  try {
    await getDb().user.create({ data: { email, passwordHash } });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
      throw error;
    }
  }
  redirect("/login?registered=1");
}

export async function logout() {
  await signOut({ redirectTo: "/login" });
}

export async function requestPasswordReset(form: FormData) {
  const { email } = credentials(form);
  const headerList = await headers();
  const ip = headerList.get("x-vercel-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  if (!(await allowAttempt("reset-ip", ip, 10, 15)) ||
      !(await allowAttempt("reset-email", email, 3, 60))) redirect("/forgot-password?sent=1");

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const appUrl = process.env.APP_URL;
  if (!apiKey || !from || !appUrl) {
    console.error("Password reset email is not configured");
    redirect("/forgot-password?error=unavailable");
  }

  const user = email.length <= 254 ? await getDb().user.findUnique({ where: { email } }) : null;
  if (user) {
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await getDb().user.update({
      where: { id: user.id },
      data: { resetTokenHash: tokenHash, resetExpiresAt: new Date(Date.now() + 60 * 60_000) },
    });
    const url = new URL("/reset-password", appUrl);
    url.searchParams.set("token", token);
    const { t } = await getMessages();
    try {
      const { error } = await new Resend(apiKey).emails.send({
        from,
        to: user.email,
        subject: t.resetEmailSubject,
        text: `${t.resetEmailIntro}\n\n${url.toString()}\n\n${t.resetEmailIgnore}`,
      });
      if (error) console.error("Password reset email delivery failed");
    } catch {
      console.error("Password reset email delivery failed");
    }
  }
  redirect("/forgot-password?sent=1");
}

export async function resetPassword(form: FormData) {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  const confirmation = String(form.get("confirmPassword") ?? "");
  if (!/^[A-Za-z0-9_-]{43}$/.test(token) || password.length < 12 ||
      Buffer.byteLength(password) > 72 || password !== confirmation) {
    redirect("/reset-password?error=invalid");
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const passwordHash = await hash(password, 12);
  const result = await getDb().user.updateMany({
    where: { resetTokenHash: tokenHash, resetExpiresAt: { gt: new Date() } },
    data: { passwordHash, resetTokenHash: null, resetExpiresAt: null, sessionVersion: { increment: 1 } },
  });
  if (result.count !== 1) redirect("/reset-password?error=invalid");

  redirect("/login?reset=1");
}
