import { trNode, useTr } from "../../i18n/text";

export function UtilButton({
  children,
  onClick,
  disabled,
  variant = "default",
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: "default" | "danger" | "success";
}) {
  const t = useTr();
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="utility-action" data-variant={variant}
    >
      {trNode(children, t)}
    </button>
  );
}
