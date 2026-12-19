import Link from "next/link";
import { login } from "@/actions/auth";
import { LanguageTrigger } from "@/components/language-trigger";
import { getMessages } from "@/lib/i18n";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; registered?: string; reset?: string }> }) {
  const { t, locale } = await getMessages();
  const params = await searchParams;

  return (
    <div className="auth-layout splash">
      <div className="splash-art">
        <h1>{t.brand}</h1>
        <div className="splash-tree" aria-hidden="true"><i /><i /><i /></div>
        <p>{t.tagline}</p>
      </div>
      <section className="panel auth-panel">
        <div className="splash-heading">
          <h2>{t.login}</h2>
          <LanguageTrigger locale={locale} label={t.language} />
        </div>
        {params.error && <p className="notice error" role="alert">{t.loginError}</p>}
        {params.registered && <p className="notice" role="status">{t.registered}</p>}
        {params.reset && <p className="notice" role="status">{t.resetDone}</p>}
        <form action={login} className="form-grid">
          <label>{t.email}<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <label>{t.password}<input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="primary" type="submit">{t.login}</button>
        </form>
        <p><Link href="/forgot-password">{t.forgot}</Link></p>
        <p>{t.noAccount} <Link href="/signup">{t.signup}</Link></p>
      </section>
    </div>
  );
}
