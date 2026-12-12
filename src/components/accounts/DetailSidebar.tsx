import { useStore } from "../../store";
import { MultiSelectSidebar } from "./MultiSelectSidebar";
import { SingleSelectSidebar } from "./SingleSelectSidebar";

export function DetailSidebar() {
  const store = useStore();

  if (store.selectedAccounts.length > 1) {
    return <MultiSelectSidebar />;
  }

  if (!store.selectedAccount) {
    return null;
  }

  return <SingleSelectSidebar />;
}
