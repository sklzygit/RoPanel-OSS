import { useRef, useState } from "react";
import { Download, Upload, X } from "lucide-react";
import { createEncryptedBackup, readEncryptedBackup } from "../../backup";
import { saveSavedServerTargets } from "../../serverTargets";
import { saveFavorites, saveJoinHistory, saveRecentGames } from "../server-list/types";
import { useStore } from "../../store";
import { invoke } from "@tauri-apps/api/core";

export function BackupDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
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
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}><div className="theme-panel w-[430px] rounded-2xl border theme-border p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
    <div className="flex items-center justify-between"><div><div className="text-sm font-semibold">Encrypted Backups</div><div className="mt-1 text-xs theme-muted">Accounts, server data, activity, and watchlists are protected with your password.</div></div><button onClick={onClose}><X size={17}/></button></div>
    <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Backup password" className="theme-input mt-5 w-full rounded-xl px-3 py-2.5 text-sm" />
    <div className="mt-4 grid grid-cols-2 gap-2"><button disabled={busy} onClick={exportBackup} className="sidebar-btn sidebar-primary-btn"><Download size={14}/> Export backup</button><button disabled={busy} onClick={() => fileRef.current?.click()} className="sidebar-btn sidebar-secondary-btn"><Upload size={14}/> Restore backup</button></div>
    <input ref={fileRef} type="file" accept=".ropanel-backup,application/json" className="hidden" onChange={e => { void importBackup(e.target.files?.[0]); e.currentTarget.value = ""; }} />
  </div></div>;
}
