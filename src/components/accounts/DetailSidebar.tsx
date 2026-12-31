import { useStore } from "../../store";
import { MultiSelectSidebar } from "./MultiSelectSidebar";
import { SingleSelectSidebar } from "./SingleSelectSidebar";

export function DetailSidebar({ friend }: { friend: boolean }) {
  const store = useStore();

  if (store.selectedAccounts.length > 1) {
    return <MultiSelectSidebar />;
  }

  if (!store.selectedAccount) {
    return null;
  }

  return <SingleSelectSidebar friend={friend} key={store.selectedAccount.UserID} />;
}
