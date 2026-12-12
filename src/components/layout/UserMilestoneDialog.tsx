import { useTr } from "../../i18n/text";

export function UserMilestoneDialog({ onContinue }: { onContinue: () => void }) {
  const t = useTr();
  const fireworks = Array.from({ length: 3 }, (_, firework) =>
    Array.from({ length: 12 }, (_, particle) => (
      <span
        key={particle}
        className="milestone-firework-particle"
        style={{ "--particle": particle, "--firework": firework } as React.CSSProperties}
      />
    ))
  );

  return (
    <div className="milestone-backdrop">
      <section
        className="milestone-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="milestone-title"
      >
        <div className="milestone-fireworks" aria-hidden="true">
          {fireworks.map((particles, index) => <div className={`milestone-firework milestone-firework-${index}`} key={index}>{particles}</div>)}
        </div>
        <h2 id="milestone-title">{t("1000 RoPanel users!")}</h2>
        <p className="milestone-copy">{t("Thank you for helping RoPanel reach 1,000 users. We’re genuinely glad you’re here.")}</p>
        <button type="button" className="milestone-continue" onClick={onContinue}>{t("Let’s go")}</button>
      </section>
    </div>
  );
}
