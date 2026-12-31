import { useState, useEffect } from "react";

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
    if (!userId) {
      store.addToast(t("Select an account first"));
      return;
    }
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
    if (!(pid > 0)) return;
    store.setJobId(jobId);
    store.setPlaceId(localPlaceId);
    await store.joinServer(userId, { placeId: pid, jobId });
  }

  function handleSelectGame(placeId: number, name?: string, iconUrl?: string | null) {
    setLocalPlaceId(String(placeId));
    if (store.placeId === String(placeId)) setRefreshOnOpenSignal(v => v + 1);
    store.setJobId("");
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
    await store.joinServer(userId, { placeId });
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
    <div className="server-hub surface-page">
      <header className="page-heading">
          <h1>{t("Servers")}</h1>
          <label>{t("Playing as")}
            <select className="theme-input" value={userId ?? ""} onChange={e => store.selectSingle(Number(e.target.value))}>
              <option value="" disabled>{t("Choose account")}</option>
              {store.accounts.map((account, i) => (
                <option value={account.UserID} key={account.UserID}>
                  {store.hideUsernames ? t("Account {{number}}", { number: i + 1 }) : account.Alias || account.Username}
                </option>
              ))}
            </select>
          </label>
      </header>
      <TabBar activeTab={activeTab} onTabChange={setActiveTab} />
      <div className={`server-content tab-${activeTab}`}>
        {activeTab === "servers" && (
          <ServersTab
            key={userId}
            placeId={localPlaceId}
            setPlaceId={setLocalPlaceId}
            onBrowseGames={() => setActiveTab("games")}
            onChooseGame={handleSelectGame}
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
            onJoinGame={handleJoinGame}
            onSelectGame={(placeId) => handleSelectGame(placeId)}
            addToast={store.addToast}
          />
        )}
        {activeTab === "recent" && (
          <RecentTab
            onJoinGame={handleJoinGame}
            onSelectGame={(placeId, name, iconUrl) => handleSelectGame(placeId, name, iconUrl)}
            maxRecent={maxRecent}
            userId={userId}
          />
        )}
      </div>
    </div>
  );
}
