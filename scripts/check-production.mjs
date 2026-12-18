if (process.env.VERCEL_ENV === "production") {
  const required = ["DATABASE_URL", "AUTH_SECRET"];
  const optional = ["BLOB_READ_WRITE_TOKEN", "RESEND_API_KEY", "RESEND_FROM_EMAIL", "APP_URL", "CRON_SECRET"];
  const missing = (name) => !process.env[name]?.trim();

  if (optional.some(missing)) console.warn("Check integration configuration:", optional.filter(missing).join(", "));
  if (required.some(missing)) throw new Error(`Missing production variables: ${required.filter(missing).join(", ")}`);
}
