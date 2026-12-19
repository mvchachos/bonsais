import { changePassword, savePreferences } from "@/actions/profile";
import { logout } from "@/actions/auth";
import { Modal, ModalButton } from "@/components/modal";
import { ActionIcon } from "@/components/action-icon";
import { CollectionBackup } from "@/components/collection-backup";
import { SubmitButton } from "@/components/submit-button";
import { requireUserId } from "@/lib/account";
import { agendaMessages } from "@/lib/agenda-messages";
import { backupMessages } from "@/lib/backup-messages";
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
      <section className="panel">
        <div className="record-heading">
          <h2>{user.displayName || t.brand}</h2>
          <ModalButton className="secondary" target="edit-profile"><ActionIcon name="edit" />{t.editProfile}</ModalButton>
        </div>
        <p><bdi>{user.email}</bdi></p>
        <p>{labels.timezone} · <bdi>{user.timezone}</bdi></p>
        <label className="check"><input type="checkbox" checked={user.emailReminders} disabled /> {labels.enabled}</label>
        <div className="tree-actions section-gap">
          <CollectionBackup labels={backupMessages[locale]} close={t.close} />
          <ModalButton className="secondary" target="change-password">{t.changePassword}</ModalButton>
          <form action={logout}><SubmitButton className="secondary">{t.signout}</SubmitButton></form>
        </div>
        <Modal id="edit-profile" title={t.editProfile} close={t.close}>
          <form action={savePreferences} className="form-grid">
            <label>{t.displayName}<input name="displayName" autoComplete="nickname" maxLength={80} defaultValue={user.displayName ?? ""} /></label>
            <label>{labels.timezone}<select name="timezone" defaultValue={user.timezone}>
              {["UTC", ...Intl.supportedValuesOf("timeZone")].map(zone => <option key={zone}>{zone}</option>)}
            </select></label>
            <label className="check"><input type="checkbox" name="emailReminders" defaultChecked={user.emailReminders} />{labels.enabled}</label>
            <small>{labels.preferenceHint}</small>
            <SubmitButton className="primary">{t.save}</SubmitButton>
          </form>
        </Modal>
        <Modal id="change-password" title={t.changePassword} close={t.close}>
          <form className="form-grid" action={changePassword}>
            <label>{t.currentPassword}<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
            <label>{t.newPassword}<input name="password" type="password" autoComplete="new-password" minLength={12} required /></label>
            <label>{t.confirmPassword}<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} required /></label>
            <SubmitButton className="primary">{t.changePassword}</SubmitButton>
          </form>
        </Modal>
      </section>
    </div>
  );
}
