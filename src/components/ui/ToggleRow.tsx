import { useTr } from "../../i18n/text";

export function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const t = useTr();
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-xs text-[var(--panel-fg)]">{t(label)}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label={t(label)}
        className="panel-switch" onClick={() => onChange(!checked)} />
    </div>
  );
}
