import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useStore } from "../../store";
import { useTr } from "../../i18n/text";

interface MutexDiagnosis {
  holder: "free" | "thisProcess" | "helper" | "roblox" | "legacyRam";
  robloxPids: number[];
  legacyRamPids: number[];
  helperPids: number[];
  thisProcessHolds: boolean;
}

interface RunningInstance {
  pid: number;
  userId: number;
  browserTrackerId: string;
}

export function DiagnosticsTab() {
  const t = useTr();
  const store = useStore();
  const [mutexDiagnosis, setMutexDiagnosis] = useState<MutexDiagnosis | null>(null);
  const [browserReady, setBrowserReady] = useState<boolean | null>(null);
  const [robloxPath, setRobloxPath] = useState<string>("");
  const [runningInstances, setRunningInstances] = useState<RunningInstance[]>([]);
  const [loading, setLoading] = useState(false);
  const mountedRef = useRef(true);
  const initialRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function refresh(includeMutex = true) {
    setLoading(true);
    try {
      const [browser, path, instances] = await Promise.allSettled([
        invoke<boolean>("is_browser_ready"),
        invoke<string>("cmd_get_roblox_path"),
        invoke<RunningInstance[]>("get_running_instances"),
      ]);

      if (!mountedRef.current) return;

      setBrowserReady(browser.status === "fulfilled" ? browser.value : null);
      setRobloxPath(path.status === "fulfilled" ? path.value : "");
      setRunningInstances(instances.status === "fulfilled" ? instances.value : []);

      if (includeMutex) {
        const diagnosis = await invoke<MutexDiagnosis>("diagnose_mutex_holder").catch(() => null);
        if (!mountedRef.current) return;
        setMutexDiagnosis(diagnosis);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    initialRefreshTimerRef.current = setTimeout(() => {
      void refresh(true);
    }, 180);

    return () => {
      mountedRef.current = false;
      if (initialRefreshTimerRef.current) {
        clearTimeout(initialRefreshTimerRef.current);
        initialRefreshTimerRef.current = null;
      }
    };
  }, []);

  const watcherEnabled = store.settings?.Watcher?.Enabled === "true";
  const startupEnabled = store.settings?.General?.StartOnPCStartup === "true";
  const multiRobloxEnabled = store.settings?.General?.EnableMultiRbx !== "false";
  const capabilityWarnings = store.platformCapabilities?.warnings || [];
  const capabilityReasons = store.platformCapabilities?.reasons || [];

  const report = useMemo(
    () =>
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          selectedAccount: store.selectedAccount?.UserID ?? null,
          startupEnabled,
          watcherEnabled,
          multiRobloxEnabled,
          browserReady,
          robloxPath,
          mutexDiagnosis,
          runningInstances,
          platformCapabilities: store.platformCapabilities,
          bottingActive: store.bottingStatus?.active ?? false,
          generatorActive: store.generatorStatus?.active ?? false,
          lastError: store.error,
        },
        null,
        2
      ),
    [
      browserReady,
      mutexDiagnosis,
      multiRobloxEnabled,
      robloxPath,
      runningInstances,
      startupEnabled,
      store.bottingStatus?.active,
      store.error,
      store.generatorStatus?.active,
      store.platformCapabilities,
      store.selectedAccount?.UserID,
      watcherEnabled,
    ]
  );

  async function copyReport() {
    await navigator.clipboard.writeText(report);
    store.addToast(t("Copied diagnostic report"));
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-zinc-800/70 bg-zinc-900/35 px-4 py-3">
        <div>
          <div className="text-sm text-zinc-100">{t("Diagnostics")}</div>
          <div className="mt-1 text-[11px] text-zinc-500">
            {t("Multi-Roblox, browser, startup, watcher, and running client health.")}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void copyReport()}
            className="rounded-lg border border-zinc-700/70 bg-zinc-800 px-3 py-1.5 text-[12px] font-medium text-zinc-200 transition-colors hover:bg-zinc-700"
          >
            {t("Copy Report")}
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            className="rounded-lg border border-zinc-700/70 bg-zinc-800 px-3 py-1.5 text-[12px] font-medium text-zinc-200 transition-colors hover:bg-zinc-700"
          >
            {loading ? t("Refreshing...") : t("Refresh")}
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <DiagnosticCard label={t("Mutex Holder")} value={mutexDiagnosis?.holder || t("unknown")} />
        <DiagnosticCard label={t("Browser Ready")} value={browserReady === null ? t("unknown") : browserReady ? t("yes") : t("no")} />
        <DiagnosticCard label={t("Tracked Clients")} value={String(runningInstances.length)} />
        <DiagnosticCard label={t("Selected Account")} value={store.selectedAccount ? String(store.selectedAccount.UserID) : t("none")} />
        <DiagnosticCard label={t("Startup")} value={startupEnabled ? t("enabled") : t("disabled")} />
        <DiagnosticCard label={t("Watcher")} value={watcherEnabled ? t("enabled") : t("disabled")} />
        <DiagnosticCard label={t("Multi-Roblox")} value={multiRobloxEnabled ? t("enabled") : t("disabled")} />
        <DiagnosticCard label={t("Last Error")} value={store.error ? t("present") : t("clear")} />
      </div>

      <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/35 p-4">
        <div className="text-[12px] font-semibold text-zinc-200">{t("Reliability Checks")}</div>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          <HealthCheck
            label={t("Browser runtime")}
            ok={browserReady === true}
            detail={browserReady ? t("Ready") : t("Needs install or repair")}
          />
          <HealthCheck
            label={t("Roblox path")}
            ok={!!robloxPath}
            detail={robloxPath ? t("Detected") : t("Missing")}
          />
          <HealthCheck
            label={t("Mutex health")}
            ok={mutexDiagnosis?.holder !== "legacyRam"}
            detail={mutexDiagnosis?.holder === "legacyRam" ? t("Legacy manager still running") : t("Clear")}
          />
          <HealthCheck
            label={t("Platform support")}
            ok={capabilityWarnings.length === 0}
            detail={capabilityWarnings[0] || t("No warnings")}
          />
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/35 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="text-[12px] font-semibold text-zinc-200">{t("Repair Actions")}</div>
          <div className="text-[10px] text-zinc-600">{t("Safe maintenance tools")}</div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              void invoke("ensure_browser")
                .then(() => store.addToast(t("Browser repair started")))
                .catch((error) => store.addToast(t("Repair failed: {{error}}", { error: String(error) })));
            }}
            className="rounded-lg border border-zinc-700/70 bg-zinc-800 px-3 py-1.5 text-[12px] font-medium text-zinc-200 transition-colors hover:bg-zinc-700"
          >
            {t("Repair Browser")}
          </button>
          <button
            type="button"
            onClick={() => {
              void invoke<number>("kill_legacy_ram_processes")
                .then((count) => store.addToast(t("Closed {{count}} legacy process(es)", { count })))
                .catch((error) => store.addToast(t("Repair failed: {{error}}", { error: String(error) })));
            }}
            className="rounded-lg border border-zinc-700/70 bg-zinc-800 px-3 py-1.5 text-[12px] font-medium text-zinc-200 transition-colors hover:bg-zinc-700"
          >
            {t("Close Legacy RAM")}
          </button>
          <button
            type="button"
            onClick={() => {
              void store.loadAccounts();
              store.addToast(t("Reloaded accounts"));
            }}
            className="rounded-lg border border-zinc-700/70 bg-zinc-800 px-3 py-1.5 text-[12px] font-medium text-zinc-200 transition-colors hover:bg-zinc-700"
          >
            {t("Reload Accounts")}
          </button>
          <button
            type="button"
            onClick={() => {
              void store.checkForUpdates(true, undefined, { openDialog: true });
            }}
            className="rounded-lg border border-zinc-700/70 bg-zinc-800 px-3 py-1.5 text-[12px] font-medium text-zinc-200 transition-colors hover:bg-zinc-700"
          >
            {t("Check Updates")}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/35 p-4">
        <div className="text-[12px] font-semibold text-zinc-200">{t("Roblox Install Path")}</div>
        <div className="mt-2 break-all rounded-lg bg-zinc-950/40 px-3 py-2 text-[11px] text-zinc-400">
          {robloxPath || t("Unavailable")}
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/35 p-4">
        <div className="text-[12px] font-semibold text-zinc-200">{t("Mutex Detail")}</div>
        <div className="mt-2 space-y-1 text-[11px] text-zinc-400">
          <div>{t("Held by this RoPanel session")}: {mutexDiagnosis?.thisProcessHolds ? t("yes") : t("no")}</div>
          <div>{t("Helper PIDs")}: {mutexDiagnosis?.helperPids?.length ? mutexDiagnosis.helperPids.join(", ") : t("none")}</div>
          <div>{t("Running Roblox PIDs")}: {mutexDiagnosis?.robloxPids?.length ? mutexDiagnosis.robloxPids.join(", ") : t("none")}</div>
          <div>{t("Legacy manager PIDs")}: {mutexDiagnosis?.legacyRamPids?.length ? mutexDiagnosis.legacyRamPids.join(", ") : t("none")}</div>
        </div>
      </div>

      {(capabilityWarnings.length > 0 || capabilityReasons.length > 0) && (
        <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/35 p-4">
          <div className="text-[12px] font-semibold text-zinc-200">{t("Platform Notes")}</div>
          <div className="mt-3 space-y-2 text-[11px] text-zinc-400">
            {capabilityWarnings.map((warning, index) => (
              <div key={`warning-${index}`} className="rounded-lg border border-amber-500/20 bg-amber-500/8 px-3 py-2 text-amber-200/90">
                {warning}
              </div>
            ))}
            {capabilityReasons.map((reason, index) => (
              <div key={`reason-${index}`} className="rounded-lg border border-zinc-800/70 bg-zinc-950/30 px-3 py-2">
                {reason}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/35 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="text-[12px] font-semibold text-zinc-200">{t("Running Instances")}</div>
          <button
            type="button"
            onClick={() => store.killAllRobloxProcesses()}
            className="rounded-lg border border-amber-800/60 bg-amber-900/25 px-3 py-1.5 text-[12px] font-medium text-amber-200 transition-colors hover:bg-amber-900/45"
          >
            {t("Close All Roblox")}
          </button>
        </div>
        <div className="mt-3 space-y-2">
          {runningInstances.length === 0 ? (
            <div className="text-[11px] text-zinc-500">{t("No tracked RoPanel-launched clients.")}</div>
          ) : (
            runningInstances.map((instance) => (
              <div
                key={`${instance.userId}-${instance.pid}`}
                className="rounded-lg border border-zinc-800/70 bg-zinc-950/30 px-3 py-2 text-[11px] text-zinc-300"
              >
                PID {instance.pid} · User {instance.userId} · Tracker {instance.browserTrackerId}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function DiagnosticCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/35 px-4 py-3">
      <div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">{label}</div>
      <div className="mt-2 text-sm font-medium text-zinc-100">{value}</div>
    </div>
  );
}

function HealthCheck({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <div className="rounded-xl border border-zinc-800/70 bg-zinc-950/30 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[11px] uppercase tracking-[0.16em] text-zinc-500">{label}</div>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${ok ? "bg-emerald-500/12 text-emerald-300" : "bg-amber-500/12 text-amber-300"}`}>
          {ok ? "OK" : "Check"}
        </span>
      </div>
      <div className="mt-2 text-[11px] text-zinc-400">{detail}</div>
    </div>
  );
}
