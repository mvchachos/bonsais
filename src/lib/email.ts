export function emailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim() || "Bonsais <onboarding@resend.dev>";
  const origin = process.env.APP_URL?.trim() || process.env.AUTH_URL?.trim() ||
    (process.env.VERCEL_ENV === "production" ? "https://bonsais.mvcha.com" : undefined);

  return { apiKey, from, origin };
}
