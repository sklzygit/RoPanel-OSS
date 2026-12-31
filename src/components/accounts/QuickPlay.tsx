import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Gamepad2, Play, Search, Star, Users } from "lucide-react";
import { useStore, extractPlaceIdFromLaunchInput } from "../../store";
import { useTr } from "../../i18n/text";
import { loadFavorites, saveFavorites, loadRecentGames } from "../server-list/types";

type Game = { placeId: number; name: string; iconUrl?: string | null };
type Result = { contentType: string; rootPlaceId?: number; placeId?: number; name: string };

export function QuickPlay({
  busy,
  join,
  follow,
  initialFriend,
}: {
  initialFriend: boolean;
  busy: boolean;
  join: (placeId: number) => Promise<void>;
  follow: (username: string) => Promise<void>;
}) {
  const t = useTr();
  const store = useStore();
  const [friend, setFriend] = useState(initialFriend);
  const [username, setUsername] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Game[]>([]);
  const [message, setMessage] = useState("");
  const term = query.trim();
  const direct = /^\d+$/.test(term) ? Number(term) : extractPlaceIdFromLaunchInput(term);
  const isLink = /[:/?=&]/.test(term) && /(?:https?:|roblox\.com|code=|placeid=)/i.test(term);
  const privateLink = /(?:code=|\/share\?)/i.test(term);
  const token = store.selectedAccount?.SecurityToken;
  const name = username.trim().replace(/^@/, "");

  useEffect(() => {
    if (!term || direct || isLink || privateLink || friend) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const response = await invoke<{ searchResults?: { contents?: Result[] }[] }>("search_games", {
          keyword: term,
          start: 0,
          securityToken: token || null,
        });
        if (cancelled) return;
        const games = new Map<number, Game>();
        for (const group of response.searchResults ?? []) {
          for (const item of group.contents ?? []) {
            const placeId = Number(item.rootPlaceId || item.placeId);
            if (item.contentType === "Game" && Number.isSafeInteger(placeId) && placeId > 0) {
              games.set(placeId, { placeId, name: item.name });
            }
          }
        }
        setResults([...games.values()].slice(0, 6));
        setMessage(games.size ? "" : "No games found");
      } catch {
        if (!cancelled) setMessage("Search unavailable. Try a game link or place ID.");
      }
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [term, direct, isLink, privateLink, friend, token]);

  const [favorites, setFavorites] = useState(loadFavorites);
  const favoriteIds = new Set(favorites.map((f) => f.placeId));
  const games = term
    ? results
    : loadRecentGames()
        .filter((game) => !favoriteIds.has(game.placeId))
        .slice(0, 4);

  function row(game: Game) {
    const starred = favoriteIds.has(game.placeId);
    return (
      <div key={game.placeId} className="quick-row">
        <button
          type="button"
          className="game-result"
          disabled={busy}
          onClick={() => void join(game.placeId)}
          title={t("Join {{name}}", { name: game.name })}
        >
          {game.iconUrl ? <img src={game.iconUrl} alt="" /> : <Gamepad2 size={18} />}
          <span className="truncate">{game.name || game.placeId}</span>
          <Play size={14} fill="currentColor" />
        </button>
        <button
          type="button"
          aria-pressed={starred}
          aria-label={starred ? t("Remove from favorites") : t("Add to favorites")}
          onClick={() => {
            const next = starred
              ? favorites.filter((f) => f.placeId !== game.placeId)
              : [{ ...game, iconUrl: game.iconUrl ?? null, addedAt: Date.now() }, ...favorites];
            try {
              saveFavorites(next);
              setFavorites(next);
            } catch {
              store.setError(t("Could not save favorites."));
            }
          }}
        >
          <Star size={17} fill={starred ? "currentColor" : "none"} />
        </button>
      </div>
    );
  }
  const placeId = direct && Number.isSafeInteger(direct) && !privateLink ? direct : null;
  return (
    <div className="quick-play">
      <div className="play-modes">
        <button aria-pressed={!friend} onClick={() => setFriend(false)}>
          <Gamepad2 size={17} />
          {t("Game")}
        </button>
        <button aria-pressed={friend} onClick={() => setFriend(true)}>
          <Users size={16} />
          {t("Join friend")}
        </button>
      </div>
      {friend ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name && !busy) void follow(name);
          }}
        >
          <label>
            {t("Roblox username")}
            <input
              autoFocus
              className="sidebar-input"
              value={username}
              placeholder="@username"
              autoComplete="off"
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <p>{t("Use their username, not their display name. They need to allow joins.")}</p>
          <button className="sidebar-btn sidebar-primary-btn" disabled={busy || !name}>
            <Users size={17} />
            {busy ? t("Joining...") : t("Join friend")}
          </button>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (placeId && !busy) void join(placeId);
          }}
        >
          <label>
            {t("Find a game")}
            <span className="game-search">
              <Search size={16} />
              <input
                autoFocus
                className="sidebar-input"
                value={query}
                placeholder={t("Game name, link or place ID")}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (term !== e.target.value.trim()) {
                    setResults([]);
                    setMessage("Searching...");
                  }
                }}
              />
            </span>
          </label>
          {privateLink ? (
            <button
              type="button"
              className="sidebar-btn sidebar-secondary-btn"
              onClick={() => {
                store.setPlaceId(String(direct || ""));
                store.setJobId(term);
                store.setLaunchData("");
                store.setShuffleJobId(false);
                setQuery("");
                store.setSidebarOpen(false);
              }}
            >
              {t("Use private link in server controls")}
            </button>
          ) : placeId ? (
            <button className="sidebar-btn sidebar-primary-btn" disabled={busy}>
              <Play size={16} fill="currentColor" />
              {busy ? t("Joining...") : t("Join game")}
            </button>
          ) : isLink ? (
            <p>{t("Paste a Roblox game URL or place ID.")}</p>
          ) : (
            <>
              {!term && favorites.length > 0 && (
                <>
                  <h4>{t("Favorites")}</h4>
                  <div className="quick-favorites">{favorites.map(row)}</div>
                </>
              )}
              {!term && games.length > 0 && <h4>{t("Recent games")}</h4>}
              {term && message && <p role="status">{t(message)}</p>}
              {games.map(row)}
            </>
          )}
        </form>
      )}
    </div>
  );
}
