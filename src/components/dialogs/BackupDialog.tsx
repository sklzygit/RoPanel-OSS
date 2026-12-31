import { useRef, useState } from "react";
import { useTr } from "../../i18n/text";
import { Download, Upload, X } from "lucide-react";
import { createEncryptedBackup, readEncryptedBackup } from "../../backup";
import { saveSavedServerTargets } from "../../serverTargets";
import { saveFavorites, saveJoinHistory, saveRecentGames } from "../server-list/types";
import { useStore } from "../../store";
import { invoke } from "@tauri-apps/api/core";

export function BackupDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTr();
  const store = useStore(); const fileRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState(""); const [busy, setBusy] = useState(false);
  if (!open) return null;
  const exportBackup = async () => {
    if (password.length < 8) return store.addToast("Use a backup password with at least 8 characters");
    setBusy(true); try {
      const blob = await createEncryptedBackup(store.accounts, password); const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = `RoPanel-backup-${new Date().toISOString().slice(0, 10)}.ropanel-backup`; link.click(); URL.revokeObjectURL(url);
      store.addToast("Encrypted backup exported");
    } catch (e) { store.addToast(`Backup export failed: ${String(e)}`); } finally { setBusy(false); }
  };
  const importBackup = async (file?: File) => {
    if (!file) return; if (!password) return store.addToast("Enter the backup password first");
    setBusy(true); try {
      const backup = await readEncryptedBackup(file, password);
      for (const account of backup.accounts) {
        if (!store.accounts.some((current) => current.UserID === account.UserID)) {
          await invoke("add_account", { securityToken: account.SecurityToken, username: account.Username, userId: account.UserID });
        }
        await store.updateAccount(account);
      }
      saveSavedServerTargets(backup.savedServers || []); saveFavorites(backup.favorites || []); saveRecentGames(backup.recents || []); saveJoinHistory(backup.joinHistory || []);
      localStorage.setItem("ropanel_activity", JSON.stringify(backup.activity || []));
      await store.loadAccounts(); store.addToast(`Backup restored (${backup.accounts.length} accounts)`); onClose();
    } catch (e) { store.addToast(`Backup restore failed: ${String(e)}`); } finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={t("Backup & Restore")}
        className="app-sheet backup-sheet theme-panel" onClick={e=>e.stopPropagation()}
        onKeyDown={e=>{if(e.key==="Escape") onClose();}}>
        <header className="sheet-header">
          <h2>{t("Backup & Restore")}</h2>
          <button aria-label={t("Close")} onClick={onClose}><X size={18}/></button>
        </header>
        <p>{t("Choose a password of at least 8 characters for a new backup, or enter the password for an existing backup.")}</p>
        <label>{t("Backup password")}
          <input autoFocus type="password" value={password} onChange={e=>setPassword(e.target.value)} className="theme-input" />
        </label>
        <footer>
          <button disabled={busy} onClick={()=>fileRef.current?.click()} className="plain-action">
            <Upload size={16}/>{t("Restore backup")}
          </button>
          <button disabled={busy} onClick={exportBackup} className="blue-action">
            <Download size={16}/>{t("Export backup")}
          </button>
        </footer>
        <input ref={fileRef} type="file" accept=".ropanel-backup,application/json" className="hidden"
          onChange={e=>{void importBackup(e.target.files?.[0]);e.currentTarget.value="";}}/>
      </div>
    </div>
  );
}
