import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { resetPassword } from "@/actions/auth";
import { getMessages } from "@/lib/i18n";

export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const { t } = await getMessages();
  const params = await searchParams;

  return (
    <div className="auth-layout">
      <div className="auth-intro"><span className="eyebrow">BONSAIS / JOURNAL</span><h1>{t.tagline}</h1></div>
      <section className="panel auth-panel">
        <h2>{t.resetTitle}</h2>
        {(params.error || !params.token) && <p className="notice error" role="alert">{t.resetError}</p>}
        {params.token && <form action={resetPassword} className="form-grid">
          <input type="hidden" name="token" value={params.token} />
          <label>{t.password}<input name="password" type="password" autoComplete="new-password" minLength={12} required /></label>
          <label>{t.confirmPassword}<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} required /></label>
          <SubmitButton className="primary">{t.save}</SubmitButton>
        </form>}
        <p><Link href="/forgot-password">{t.resetSend}</Link></p>
      </section>
    </div>
  );
}
