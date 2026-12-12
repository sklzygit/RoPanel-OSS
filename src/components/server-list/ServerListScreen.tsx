import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useStore } from "../../store";
import { usePrompt } from "../../hooks/usePrompt";
import { useJoinOnlineWarning } from "../../hooks/useJoinOnlineWarning";
import { useTr } from "../../i18n/text";
import type { TabId, GameEntry } from "./types";
import { recordRecentGame, loadFavorites, saveFavorites, recordJoinedServer, type ServerData } from "./types";
import { ServersTab } from "./ServersTab";
import { SavedServersTab } from "./SavedServersTab";
import { GamesTab } from "./GamesTab";
import { FavoritesTab } from "./FavoritesTab";
import { RecentTab } from "./RecentTab";
import { TabBar } from "./TabBar";
import { recordActivity } from "../../activity";

export function ServerListScreen() {
  const t = useTr();
  const store = useStore();
  const prompt = usePrompt();
  const confirmJoinOnline = useJoinOnlineWarning();
  const [activeTab, setActiveTab] = useState<TabId>("servers");
  const [localPlaceId, setLocalPlaceId] = useState(store.placeId);
  const [refreshOnOpenSignal, setRefreshOnOpenSignal] = useState(0);

  const maxRecent = parseInt(store.settings?.General?.MaxRecentGames || "8") || 8;
  const userId = store.selectedAccount?.UserID || null;

  useEffect(() => {
    setLocalPlaceId(store.placeId);
    setRefreshOnOpenSignal((v) => v + 1);
  }, [store.placeId]);

  async function handleJoinServer(jobId: string, server?: ServerData) {
    store.setJobId(jobId);
    store.setPlaceId(localPlaceId);
    if (userId) {
      if (!(await confirmJoinOnline([userId]))) return;
      const pid = Number.parseInt(localPlaceId, 10);
      if (pid > 0 && server) {
        recordJoinedServer(pid, jobId, {
          name: server.name,
          playing: server.playing,
          maxPlayers: server.maxPlayers,
        });
        recordActivity({ kind: "join", userId, label: `Joined ${server.name || `server ${jobId.slice(0, 8)}`}`, detail: `Place ${pid} · ${server.playing}/${server.maxPlayers}` });
      }
      store.joinServer(userId);
    }
  }

  function handleSelectGame(placeId: number, name?: string, iconUrl?: string | null) {
    setLocalPlaceId(String(placeId));
    store.setPlaceId(String(placeId));
    setActiveTab("servers");
    recordRecentGame(placeId, userId, maxRecent, { name, iconUrl });
  }

  async function handleJoinGame(placeId: number) {
    if (!userId) {
      store.addToast(t("No account selected"));
      return;
    }
    if (!(await confirmJoinOnline([userId]))) return;
    try {
      await invoke("launch_roblox", {
        userId,
        placeId,
        jobId: "",
        launchData: "",
        followUser: false,
        joinVip: false,
        linkCode: "",
        shuffleJob: false,
      });
      store.addToast(t("Launching game..."));
    } catch (e) {
      store.addToast(t("Failed to join: {{error}}", { error: String(e) }));
    }
  }

  async function handleAddFavorite(game: GameEntry) {
    const existing = loadFavorites();
    if (existing.some((f) => f.placeId === game.placeId)) {
      store.addToast(t("Already in favorites"));
      return;
    }
    const customName = await prompt(t("Favorite name:"), game.name);
    if (!customName?.trim()) return;
    existing.push({
      placeId: game.placeId,
      name: customName.trim(),
      iconUrl: game.iconUrl,
      addedAt: Date.now(),
    });
    saveFavorites(existing);
    store.addToast(t("Added to favorites"));
  }

  return (
    <div className="accounts-list-shell flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="px-5 pt-5 pb-3 shrink-0">
        <div className="toolbar-eyebrow">{t("Servers")}</div>
        <div className="toolbar-title">{t("Server Browser")}</div>
      </div>

      <div className="flex items-center justify-between px-5 pb-3 shrink-0">
        <div className="text-sm theme-muted">
          {userId
            ? (store.selectedAccount?.Alias || store.selectedAccount?.Username)
            : t("No account selected")}
        </div>
      </div>

      <TabBar activeTab={activeTab} onTabChange={setActiveTab} />
      <div className="h-px bg-zinc-800/60 mx-5 mt-2.5 shrink-0" />

      <div className="flex-1 overflow-hidden px-5 py-4 min-h-0">
        {activeTab === "servers" && (
          <ServersTab
            placeId={localPlaceId}
            setPlaceId={setLocalPlaceId}
            onJoinServer={handleJoinServer}
            addToast={store.addToast}
            userId={userId}
            refreshOnOpenSignal={refreshOnOpenSignal}
          />
        )}
        {activeTab === "saved" && (
          <SavedServersTab
            addToast={store.addToast}
          />
        )}
        {activeTab === "games" && (
          <GamesTab
            onSelectGame={handleSelectGame}
            onJoinGame={handleJoinGame}
            addToast={store.addToast}
            onAddFavorite={handleAddFavorite}
          />
        )}
        {activeTab === "favorites" && (
          <FavoritesTab
            onSelectGame={(placeId) => handleSelectGame(placeId)}
            addToast={store.addToast}
          />
        )}
        {activeTab === "recent" && (
          <RecentTab
            onSelectGame={(placeId, name, iconUrl) => handleSelectGame(placeId, name, iconUrl)}
            maxRecent={maxRecent}
            userId={userId}
          />
        )}
      </div>
    </div>
  );
}
