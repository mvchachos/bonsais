import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { requestPasswordReset } from "@/actions/auth";
import { getMessages } from "@/lib/i18n";

export default async function ForgotPassword({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const { t } = await getMessages();
  const params = await searchParams;

  return (
    <div className="auth-layout">
      <div className="auth-intro"><span className="eyebrow">BONSAIS / JOURNAL</span><h1>{t.tagline}</h1></div>
      <section className="panel auth-panel">
        <h2>{t.resetTitle}</h2>
        {params.sent && <p className="notice" role="status">{t.resetSent}</p>}
        {params.error && <p className="notice error" role="alert">{t.resetError}</p>}
        <form action={requestPasswordReset} className="form-grid">
          <label>{t.email}<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <SubmitButton className="primary">{t.resetSend}</SubmitButton>
        </form>
        <p><Link href="/login">{t.login}</Link></p>
      </section>
    </div>
  );
}
