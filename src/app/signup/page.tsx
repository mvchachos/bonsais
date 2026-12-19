import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { register } from "@/actions/auth";
import { getMessages } from "@/lib/i18n";

export default async function Signup({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t } = await getMessages();
  const params = await searchParams;

  return (
    <div className="auth-layout">
      <div className="auth-intro"><span className="eyebrow">BONSAIS / JOURNAL</span><h1>{t.tagline}</h1></div>
      <section className="panel auth-panel">
        <h2>{t.signup}</h2>
        {params.error && <p className="notice error" role="alert">{t.registerError}</p>}
        <form action={register} className="form-grid">
          <label>{t.email}<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <label>{t.password}<input name="password" type="password" autoComplete="new-password" required minLength={12} /></label>
          <label>{t.confirmPassword}<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} /></label>
          <SubmitButton className="primary">{t.signup}</SubmitButton>
        </form>
        <p>{t.haveAccount} <Link href="/login">{t.login}</Link></p>
      </section>
    </div>
  );
}
