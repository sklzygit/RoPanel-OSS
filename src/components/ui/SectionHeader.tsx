import { trNode, useTr } from "../../i18n/text";

export function SectionHeader({ children }: { children: React.ReactNode }) {
  const t = useTr();
  return (
    <div className="utility-heading">
      {trNode(children, t)}
    </div>
  );
}
