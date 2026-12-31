import { useState, useCallback, useRef, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { ServerData, ServersResponse, PlaceDetails, ServerRegion, JoinBestMode, JoinedServerHistoryEntry } from "./types";
import { ServerContextMenu } from "./ServerContextMenu";
import { useTr } from "../../i18n/text";
import { loadJoinHistory, loadRecentGames } from "./types";
import { Select } from "../ui/Select";
import { extractPlaceIdFromLaunchInput } from "../../store";
import { Ellipsis, Gamepad2, Search, SlidersHorizontal, WandSparkles } from "lucide-react";

export interface ServersTabProps {
  placeId: string;
  setPlaceId: (id: string) => void;
  onBrowseGames?: () => void;
  onChooseGame?: (placeId: number, name?: string, iconUrl?: string | null) => void;
  onJoinServer: (jobId: string, server?: ServerData) => void;
  addToast: (msg: string) => void;
  userId: number | null;
  refreshOnOpenSignal: number;
}

export function ServersTab({
  placeId,
  setPlaceId,
  onJoinServer, onBrowseGames, onChooseGame,
  addToast,
  userId,
  refreshOnOpenSignal,
}: ServersTabProps) {
  const t = useTr();
  const [servers, setServers] = useState<ServerData[]>([]);
  const [loading, setLoading] = useState(false);
  const [placeName, setPlaceName] = useState("");
  const [regions, setRegions] = useState<Map<string, ServerRegion>>(new Map());
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; server: ServerData } | null>(null);
  const [findUsername, setFindUsername] = useState("");
  const [finding, setFinding] = useState(false);
  const [findProgress, setFindProgress] = useState(0);
  const [teleportPlaceId, setTeleportPlaceId] = useState("");
  const [joinBestMode, setJoinBestMode] = useState<JoinBestMode>("balanced");
  const [avoidRecent, setAvoidRecent] = useState(true);
  const [minFreeSlots, setMinFreeSlots] = useState(1);
  const [maxPing, setMaxPing] = useState(0);
  const [joinHistory, setJoinHistory] = useState<JoinedServerHistoryEntry[]>(() => loadJoinHistory());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [loadedPlace, setLoadedPlace] = useState("");
  const recent = !loadedPlace ? loadRecentGames().slice(0, 5) : [];
  const busyRef = useRef(false);
  const autoRefreshSeenRef = useRef<number>(0);

  useEffect(() => {
    const sync = () => setJoinHistory(loadJoinHistory());
    window.addEventListener("focus", sync);
    return () => window.removeEventListener("focus", sync);
  }, []);

  const loadServers = useCallback(async () => {
    const pid = Number(placeId);
    if (!Number.isSafeInteger(pid) || pid <= 0) {
      addToast(t("Enter a valid Place ID"));
      return;
    }

    if (loading) {
      busyRef.current = false;
      return;
    }

    setLoadedPlace(placeId);
    setPlaceName("");
    setLoading(true);
    setServers([]);
    setRegions(new Map());
    busyRef.current = true;

    try {
      const details = await invoke<PlaceDetails[]>("get_place_details", {
        placeIds: [pid],
        userId: userId,
      });
      if (details.length > 0) setPlaceName(details[0].name);
    } catch {}

    let cursor: string | null = null;
    const allServers: ServerData[] = [];

    try {
      while (busyRef.current) {
        const page: ServersResponse = await invoke("get_servers", {
          placeId: pid,
          serverType: "Public",
          cursor,
          userId,
        });

        allServers.push(...page.data);
        setServers([...allServers]);

        if (!page.nextPageCursor || !busyRef.current) break;
        cursor = page.nextPageCursor;
      }
    } catch (e) {
      addToast(t("Failed to load servers: {{error}}", { error: String(e) }));
    }

    busyRef.current = false;
    setLoading(false);
  }, [placeId, loading, userId, addToast]);

  const loadRegion = useCallback(async (server: ServerData) => {
    const pid = parseInt(placeId);
    if (!pid || !userId) {
      addToast(t("Select an account to load regions"));
      return;
    }

    setRegions((prev) => {
      const next = new Map(prev);
      next.set(server.id, { region: "Loading...", loading: true });
      return next;
    });

    try {
      const response = await invoke<Record<string, unknown>>("join_game_instance", {
        userId,
        placeId: parseInt(teleportPlaceId) || pid,
        gameId: server.id,
        isTeleport: !!teleportPlaceId,
      });

      const joinScript = response?.joinScript as Record<string, unknown> | undefined;
      const ip = (joinScript?.MachineAddress as string) || "";

      if (ip) {
        try {
          const geoResponse = await fetch(`https://ipapi.co/${ip}/json/`);
          const geo = await geoResponse.json();
          const region = `${geo.city || "Unknown"}, ${geo.country_code || "??"}`;
          setRegions((prev) => {
            const next = new Map(prev);
            next.set(server.id, { region, loading: false });
            return next;
          });
        } catch {
          setRegions((prev) => {
            const next = new Map(prev);
            next.set(server.id, { region: ip, loading: false });
            return next;
          });
        }
      } else {
        const status = response?.status as number;
        const message = response?.message as string;
        setRegions((prev) => {
          const next = new Map(prev);
          next.set(server.id, { region: message || `Error ${status}`, loading: false });
          return next;
        });
      }
    } catch (e) {
      setRegions((prev) => {
        const next = new Map(prev);
        next.set(server.id, { region: String(e).slice(0, 40), loading: false });
        return next;
      });
    }
  }, [placeId, teleportPlaceId, userId, addToast]);

  const findPlayer = useCallback(async () => {
    if (!findUsername.trim()) return;
    const pid = parseInt(placeId);
    if (!pid) {
      addToast(t("Enter a Place ID first"));
      return;
    }

    setLoadedPlace(placeId);
    setFinding(true);
    setFindProgress(0);

    try {
      const user = await invoke<{ id: number; name: string }>("lookup_user", {
        username: findUsername.trim(),
      });

      const headshots = await invoke<{ target_id: number; image_url: string | null }[]>("get_avatar_headshots", {
        userIds: [user.id],
        size: "48x48",
      });
      const targetUrl = headshots?.[0]?.image_url;
      if (!targetUrl) {
        addToast(t("Could not get avatar for player"));
        setFinding(false);
        return;
      }

      let cursor: string | null = null;
      let pagesScanned = 0;
      let found = false;

      while (!found) {
        const pageResult: ServersResponse = await invoke("get_servers", {
          placeId: pid,
          serverType: "Public",
          cursor,
          userId,
        });

        pagesScanned++;
        setFindProgress(pagesScanned);

        for (const server of pageResult.data) {
          if (server.playerTokens.length === 0) continue;

          const batchRequests = server.playerTokens.map((token: string, i: number) => ({
            requestId: `${i}:undefined:AvatarHeadShot:48x48:png:regular`,
            type: "AvatarHeadShot",
            targetId: 0,
            token,
            size: "48x48",
            format: "png",
          }));

          try {
            const thumbResult = await invoke<{ target_id: number; image_url: string | null }[]>("batch_thumbnails", {
              requests: batchRequests,
            });

            const thumbs = Array.isArray(thumbResult) ? thumbResult : [];
            const match = thumbs.some((t) => t.image_url === targetUrl);
            if (match) {
              setServers([server]);
              setFinding(false);
              addToast(t("Found {{name}} in server!", { name: user.name }));
              found = true;
              break;
            }
          } catch {}
        }

        if (!pageResult.nextPageCursor || found) break;
        cursor = pageResult.nextPageCursor;
      }

      if (!found) {
        addToast(t("{{name}} not found in any server", { name: user.name }));
      }
    } catch (e) {
      addToast(t("Player search failed: {{error}}", { error: String(e) }));
    }

    setFinding(false);
  }, [findUsername, placeId, userId, addToast]);

  // Auto-refresh once whenever the dialog opens, if Place ID already has a value.
  // This mirrors the legacy "open and load immediately" workflow.
  useEffect(() => {
    if (refreshOnOpenSignal <= 0) return;
    if (autoRefreshSeenRef.current === refreshOnOpenSignal) return;

    autoRefreshSeenRef.current = refreshOnOpenSignal;
    const pid = parseInt(placeId, 10);
    if (!(pid > 0)) return;
    loadServers();
  }, [refreshOnOpenSignal, placeId, loadServers]);

  useEffect(() => () => { busyRef.current = false; }, []);

  function scoreServer(server: ServerData) {
    const fillPct = server.maxPlayers > 0 ? server.playing / server.maxPlayers : 0;
    const pingValue = server.ping ?? 9999;

    switch (joinBestMode) {
      case "lowPing":
        return -pingValue;
      case "highPop":
        return fillPct * 1000 - pingValue * 0.01;
      case "lowPop":
        return (1 - fillPct) * 1000 - pingValue * 0.01;
      case "fresh":
        return (1 - fillPct) * 800 + (server.fps > 0 ? server.fps : 60) * 0.2;
      default:
        return (1 - Math.abs(fillPct - 0.55)) * 1000 - pingValue * 0.04 + (server.fps > 0 ? server.fps : 60) * 0.1;
    }
  }

  function filterServers() {
    const recentKeys = new Set(
      joinHistory
        .filter((entry) => entry.placeId === Number.parseInt(placeId, 10))
        .slice(0, 8)
        .map((entry) => entry.key)
    );

    const criteriaMatches = servers.filter((server) => {
      const freeSlots = Math.max(0, server.maxPlayers - server.playing);
      return freeSlots >= minFreeSlots && (maxPing <= 0 || (server.ping !== null && server.ping <= maxPing));
    });
    const eligible = avoidRecent
      ? criteriaMatches.filter((server) => !recentKeys.has(`${Number.parseInt(placeId, 10)}:${server.accessCode ? `VIP:${server.accessCode}` : server.id}`))
      : criteriaMatches;

    return eligible;
  }

  const matchingServers = filterServers();
  function handleJoinBest() {
    const best = matchingServers.filter(server => server.playing < server.maxPlayers).reduce<ServerData | undefined>((current, server) =>
      !current || scoreServer(server) > scoreServer(current) ? server : current, undefined);

    if (!best) {
      addToast(t("No suitable server found"));
      return;
    }

    onJoinServer(best.accessCode ? `VIP:${best.accessCode}` : best.id, best);
  }

  return (
    <div className="public-servers flex flex-col h-full">
      <div className="server-lookup">
        <label>
          <Search size={19}/>
          <input value={placeId} disabled={loading || finding}
            onChange={e => {
              const value = e.target.value.trim();
              const id = extractPlaceIdFromLaunchInput(value);
              setPlaceId(id ? String(id) : /^\d*$/.test(value) ? value : "");
              setLoadedPlace("");
              setServers([]);
              setPlaceName("");
            }}
            placeholder={t("Paste a Roblox game link or place ID")}
            onKeyDown={e => e.key === "Enter" && loadServers()} />
        </label>
        <button className="plain-action" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
          <SlidersHorizontal size={17}/>{t("Filters")}
        </button>
        <button className="ink-action" onClick={loadServers} disabled={finding || !placeId}>
          {loading ? t("Stop") : loadedPlace ? t("Refresh") : t("Find servers")}
        </button>
        <button className="blue-action" onClick={handleJoinBest} disabled={!userId || !matchingServers.some(server => server.playing < server.maxPlayers)}>
          <WandSparkles size={17}/>{t("Join best")}
        </button>
      </div>
      {filtersOpen && <div className="server-filters">
        <div className="w-[210px]">
          <Select
            value={joinBestMode}
            onChange={(value) => setJoinBestMode(value as JoinBestMode)}
            options={[
              { value: "balanced", label: t("Balanced") },
              { value: "lowPing", label: t("Lowest ping") },
              { value: "highPop", label: t("Most populated") },
              { value: "lowPop", label: t("Least populated") },
              { value: "fresh", label: t("Freshest server") },
            ]}
            className="w-full"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-[11px] text-zinc-500">
          <input
            type="checkbox"
            checked={avoidRecent}
            onChange={(e) => setAvoidRecent(e.target.checked)}
          />
          <span>{t("Avoid recent joins")}</span>
        </label>
        <label className="inline-flex items-center gap-1 text-[11px] text-zinc-500">{t("Free slots")}
          <input type="number" min="0" max="100" value={minFreeSlots} onChange={(e) => setMinFreeSlots(Math.max(0, Number(e.target.value) || 0))} className="sidebar-input w-12 py-1 text-center" />
        </label>
        <label className="inline-flex items-center gap-1 text-[11px] text-zinc-500">{t("Max ping")}
          <input type="number" min="0" max="2000" value={maxPing || ""} placeholder="Any" onChange={(e) => setMaxPing(Math.max(0, Number(e.target.value) || 0))} className="sidebar-input w-20 py-1 text-center" />
        </label>
        {joinHistory.length > 0 && (
          <span className="text-[10px] text-zinc-600">
            {t("Recent tracked")}: {joinHistory.length}
          </span>
        )}
      </div>}
      {!loadedPlace && !servers.length && onBrowseGames ? (
        <div className="server-start">
          <div className="server-intro">
            <h2>{recent.length ? t("Recently played") : t("Choose a game")}</h2>
            <button className="plain-action" onClick={onBrowseGames}><Gamepad2 size={18}/>{t("Browse games")}</button>
          </div>
          {recent.length === 0 && <p>{t("Browse games by name or paste a game link above to see available servers.")}</p>}
          {recent.map(game => (
            <button className="recent-server" key={game.placeId} onClick={() => onChooseGame?.(game.placeId, game.name, game.iconUrl)}>
              {game.iconUrl ? <img src={game.iconUrl} alt="" /> : <Gamepad2/>}
              <strong className="truncate">{game.name}</strong>
              <span>{t("View servers")}</span>
            </button>
          ))}
        </div>
      ) : <>
      <div className="server-results-heading">
        <h2>{placeName || t("Public servers")}</h2>
        <span>{t("{{count}} servers", { count: matchingServers.length })}</span>
      </div>
      <div className="server-results flex-1 min-h-0 overflow-y-auto">
        <table className="w-full text-left">
          <thead className="sticky top-0 bg-zinc-900/95 backdrop-blur-sm z-10">
            <tr className="text-[10px] uppercase tracking-wider text-zinc-600 border-b border-zinc-800/60">
              <th className="py-2 px-3 font-medium w-10">#</th>
              <th className="py-2 px-3 font-medium">{t("Players")}</th>
              <th className="py-2 px-3 font-medium w-16">{t("Ping")}</th>
              <th className="py-2 px-3 font-medium w-16">{t("FPS")}</th>
              <th>{t("Region")}</th><th aria-label={t("Actions")}/>
            </tr>
          </thead>
          <tbody>
            {matchingServers.length === 0 && !loading && (
              <tr>
                <td colSpan={6} className="py-12 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <span>{servers.length ? t("No servers match these filters.") : loadedPlace ? t("No servers found. Try another game or refresh.") : t("Enter a place ID to get started.")}</span>
                    {servers.length > 0 && <button className="plain-action" onClick={() => {
                      setMinFreeSlots(0);
                      setMaxPing(0);
                      setAvoidRecent(false);
                    }}>{t("Show all servers")}</button>}
                  </div>
                </td>
              </tr>
            )}
            {matchingServers.map((server, idx) => {
              const regionData = regions.get(server.id);
              const fillPct = server.maxPlayers > 0 ? (server.playing / server.maxPlayers) * 100 : 0;
              const fillColor = fillPct > 90 ? "text-red-400" : fillPct > 70 ? "text-amber-400" : "text-emerald-400";

              return (
                <tr
                  key={server.id}
                  className="border-b border-zinc-800/30 hover:bg-zinc-800/30 transition-colors cursor-pointer group"
                  onDoubleClick={() => onJoinServer(server.accessCode ? `VIP:${server.accessCode}` : server.id, server)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({ x: e.clientX, y: e.clientY, server });
                  }}
                >
                  <td className="py-1.5 px-3 text-[11px] text-zinc-600 font-mono">{idx + 1}</td>
                  <td className="py-1.5 px-3">
                    <div className="flex items-center gap-2">
                      <span className={`text-[12px] font-mono ${fillColor}`}>
                        {server.playing}
                      </span>
                      <span className="text-[11px] text-zinc-600">/</span>
                      <span className="text-[11px] text-zinc-500 font-mono">{server.maxPlayers}</span>
                      <div className="flex-1 h-1 bg-zinc-800 rounded-full overflow-hidden max-w-[60px]">
                        <div
                          className={`h-full rounded-full transition-all ${
                            fillPct > 90 ? "bg-red-500/60" : fillPct > 70 ? "bg-amber-500/60" : "bg-emerald-500/60"
                          }`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="py-1.5 px-3 text-[11px] text-zinc-400 font-mono">
                    {server.ping != null ? `${server.ping}ms` : "\u2014"}
                  </td>
                  <td className="py-1.5 px-3 text-[11px] text-zinc-400 font-mono">
                    {server.fps > 0 ? server.fps.toFixed(0) : "\u2014"}
                  </td>
                  <td className="py-1.5 px-3 text-[11px] text-zinc-500">
                    {regionData ? (
                      <span className={regionData.loading ? "animate-pulse" : ""}>
                        {regionData.region}
                      </span>
                    ) : (
                      <button className="region-link" onClick={() => loadRegion(server)} disabled={!userId}>{t("Load region")}</button>
                    )}
                  </td>
                  <td>
                    <div className="server-actions" onDoubleClick={e => e.stopPropagation()}>
                      <button className="plain-action" disabled={!userId} onClick={() => onJoinServer(server.accessCode ? `VIP:${server.accessCode}` : server.id, server)}>{t("Join")}</button>
                      <button title={t("More actions")} onClick={e => setContextMenu({ x: e.clientX, y: e.clientY, server })}><Ellipsis size={21}/></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {loading && (
          <div className="flex items-center justify-center py-4 gap-2">
            <div className="w-3 h-3 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-[11px] text-zinc-500">
              {t("Loading servers... ({{count}} found)", { count: servers.length })}
            </span>
          </div>
        )}
      </div>

      </>}
      {placeId && <div className="server-player-tools">
        <div className="flex items-center gap-2 flex-1">
          <label className="text-[10px] text-zinc-600 shrink-0 uppercase tracking-wider">{t("Teleport")}</label>
          <input
            value={teleportPlaceId}
            onChange={(e) => setTeleportPlaceId(e.target.value.replace(/\D/g, ""))}
            placeholder={t("Teleport Place ID")}
            className="flex-1 sidebar-input font-mono text-xs"
          />
        </div>
        <div className="w-px h-6 bg-zinc-800" />
        <div className="flex items-center gap-2 flex-1">
          <input
            value={findUsername}
            onChange={(e) => setFindUsername(e.target.value)}
            placeholder={t("Find player...")}
            className="flex-1 sidebar-input text-xs"
            onKeyDown={(e) => e.key === "Enter" && !finding && findPlayer()}
          />
          <button
            onClick={findPlayer}
            disabled={finding || loading || !findUsername.trim() || !placeId}
            className="px-3 py-[6px] bg-zinc-800 hover:bg-zinc-700 border border-zinc-700/60 rounded-lg text-[12px] text-zinc-300 font-medium transition-colors disabled:opacity-50 shrink-0"
          >
            {finding ? (
              <span className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 border-[1.5px] border-zinc-400 border-t-transparent rounded-full animate-spin" />
                {t("Page {{page}}", { page: findProgress })}
              </span>
            ) : (
              t("Find")
            )}
          </button>
        </div>
      </div>}

      {contextMenu && (
        <ServerContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          server={contextMenu.server}
          onClose={() => setContextMenu(null)}
          onJoin={() => onJoinServer(contextMenu.server.accessCode ? `VIP:${contextMenu.server.accessCode}` : contextMenu.server.id, contextMenu.server)}
          onCopyJobId={() => {
            navigator.clipboard.writeText(contextMenu.server.id);
            addToast(t("Copied Job ID"));
          }}
          onLoadRegion={() => loadRegion(contextMenu.server)}
        />
      )}
    </div>
  );
}
