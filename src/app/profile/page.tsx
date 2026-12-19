import { changePassword, savePreferences } from "@/actions/profile";
import { logout } from "@/actions/auth";
import { requireUserId } from "@/lib/account";
import { agendaMessages } from "@/lib/agenda-messages";
import { getDb } from "@/lib/db";
import { getMessages } from "@/lib/i18n";

export default async function Profile({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const id = await requireUserId();
  const [{ t, locale }, params, user] = await Promise.all([
    getMessages(), searchParams,
    getDb().user.findUniqueOrThrow({
      where: { id }, select: { email: true, displayName: true, timezone: true, emailReminders: true },
    }),
  ]);
  const labels = agendaMessages[locale];

  return (
    <div className="container profile">
      <div className="page-heading"><h1>{t.profile}</h1></div>
      {params.saved && <p role="status" className="notice">{t.saved}</p>}
      {params.error && <p role="alert" className="notice error">{params.error === "password" ? t.passwordError : t.formError}</p>}
      <div className="profile-grid">
        <section className="panel">
          <h2>{user.displayName || t.brand}</h2>
          <p><bdi>{user.email}</bdi></p>
          <form action={savePreferences} className="form-grid">
            <label>{t.displayName}<input name="displayName" autoComplete="nickname" maxLength={80} defaultValue={user.displayName ?? ""} /></label>
            <label>{labels.timezone}<select name="timezone" defaultValue={user.timezone}>
              {["UTC", ...Intl.supportedValuesOf("timeZone")].map(zone => <option key={zone}>{zone}</option>)}
            </select></label>
            <label className="check"><input type="checkbox" name="emailReminders" defaultChecked={user.emailReminders} />{labels.enabled}</label>
            <small>{labels.preferenceHint}</small>
            <button className="primary">{t.save}</button>
          </form>
        </section>
        <section className="panel">
          <h2>{t.changePassword}</h2>
          <form className="form-grid" action={changePassword}>
            <label>{t.currentPassword}<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
            <label>{t.newPassword}<input name="password" type="password" autoComplete="new-password" minLength={12} required /></label>
            <label>{t.confirmPassword}<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} required /></label>
            <button className="primary">{t.changePassword}</button>
          </form>
          <form className="section-gap" action={logout}><button className="secondary">{t.signout}</button></form>
        </section>
      </div>
    </div>
  );
}
