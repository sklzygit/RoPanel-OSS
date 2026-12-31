import { useTr } from "../../i18n/text";

export function UserMilestoneDialog({ onContinue }: { onContinue: () => void }) {
  const t = useTr();
  return (
    <div className="milestone-backdrop">
      <section
        className="milestone-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="milestone-title"
      >
        <span className="brand-mark" aria-hidden="true"/>
        <h2 id="milestone-title">{t("1000 RoPanel users!")}</h2>
        <p className="milestone-copy">{t("Thank you for helping RoPanel reach 1,000 users. We’re genuinely glad you’re here.")}</p>
        <button type="button" className="milestone-continue" onClick={onContinue}>{t("Let’s go")}</button>
      </section>
    </div>
  );
}
