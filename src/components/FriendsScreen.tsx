import { followFriend } from "../followFriend";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Play, RefreshCw, Search, User } from "lucide-react";
import { useTr } from "../i18n/text";
import { useStore } from "../store";
import { useJoinOnlineWarning } from "../hooks/useJoinOnlineWarning";

type Friend = { id: number; name: string; displayName: string };
type Presence = { userId: number; userPresenceType: number; lastLocation?: string; placeId?: number };
type Avatar = { targetId: number; imageUrl: string };

export function FriendsScreen() {
  const store = useStore();
  const t = useTr();
  const account = store.selectedAccount ?? (store.accounts.length === 1 ? store.accounts[0] : null);
  return (
    <section className="surface-page friends">
      <header className="page-heading">
        <h1>{t("Friends")}</h1>
        <label>
          {t("Playing as")}
          <select
            className="theme-input"
            value={account?.UserID ?? ""}
            onChange={(e) => store.selectSingle(Number(e.target.value))}
          >
            <option disabled value="">
              {t("Choose account")}
            </option>
            {store.accounts.map((a, i) => (
              <option key={a.UserID} value={a.UserID}>
                {store.hideUsernames ? t("Account {{number}}", { number: i + 1 }) : a.Alias || a.Username}
              </option>
            ))}
          </select>
        </label>
      </header>
      {!account ? (
        <p className="friend-empty">
          {store.accounts.length
            ? t("Choose an account to see its friends.")
            : t("Add an account to see friends.")}
        </p>
      ) : store.hideUsernames ? (
        <p className="friend-empty">{t("Friends are hidden while usernames are hidden.")}</p>
      ) : (
        <FriendList key={account.UserID} userId={account.UserID} />
      )}
    </section>
  );
}

function FriendList({ userId }: { userId: number }) {
  const store = useStore();
  const t = useTr();
  const confirmOnline = useJoinOnlineWarning();
  const [friends, setFriends] = useState<Friend[]>([]);
  const [presence, setPresence] = useState(new Map<number, Presence>());
  const [avatars, setAvatars] = useState(new Map<number, string>());
  const [query, setQuery] = useState("");
  const [online, setOnline] = useState(false);
  const [joining, setJoining] = useState<number>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(50);

  useEffect(() => {
    let closed = false;
    let timer: number;
    let list: Friend[] = [];
    async function update(initial: boolean) {
      try {
        if (initial) list = await invoke<Friend[]>("list_friends", { userId });
        if (closed) return;
        if (initial) setFriends(list);
        if (!list.length || (!initial && document.hidden)) return;
        const rows = await invoke<Presence[]>("friend_presence", {
          userId,
          friendIds: list.map((f) => f.id),
        });
        if (!closed) {
          setPresence(new Map(rows.map((row) => [row.userId, row])));
          setError(rows.length ? "" : "Friend activity is unavailable.");
        }
      } catch {
        if (!closed) {
          setPresence(new Map());
          setError(
            list.length
              ? "Friend activity is unavailable."
              : "Could not load friends. Check your connection and sign-in.",
          );
        }
      } finally {
        if (!closed) {
          setLoading(false);
          if (list.length) timer = window.setTimeout(() => void update(false), 60000);
        }
      }
    }
    setLoading(true);
    setError("");
    setFriends([]);
    setPresence(new Map());
    void update(true);
    return () => {
      closed = true;
      window.clearTimeout(timer);
    };
  }, [userId, refresh]);

  const status = (id: number) => presence.get(id)?.userPresenceType ?? -1;
  const rank = (id: number) => (status(id) === 2 ? 0 : status(id) > 0 ? 1 : status(id) === 0 ? 2 : 3);
  const term = query.trim().toLowerCase().replace(/^@/, "");
  const filtered = friends
    .filter(
      (f) => (!online || status(f.id) > 0) && (f.name + " " + f.displayName).toLowerCase().includes(term),
    )
    .sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
  const shown = filtered.slice(0, limit);
  const ids = shown.map((f) => f.id).join(",");
  useEffect(() => {
    if (!ids || store.settings?.General?.DisableImages === "true") return;
    let stale = false;
    const timer = window.setTimeout(async () => {
      const rows = await invoke<Avatar[]>("batched_get_avatar_headshots", {
        userIds: ids.split(",").map(Number),
        size: "48x48",
      }).catch(() => []);
      if (!stale) setAvatars(new Map(rows.map((a) => [a.targetId, a.imageUrl])));
    }, 200);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [ids, store.settings?.General?.DisableImages]);

  async function join(friend: Friend) {
    if (joining) return;
    setJoining(friend.id);
    try {
      if (!(await confirmOnline([userId]))) return;
      await followFriend(userId, friend.id);
      store.addToast(t("Following {{name}}...", { name: friend.name }));
    } catch (e) {
      store.setError(t("Follow failed: {{error}}", { error: String(e) }));
    } finally {
      setJoining(undefined);
    }
  }

  return (
    <>
      <div className="friend-tools">
        <label>
          <Search size={17} />
          <input
            className="theme-input"
            type="search"
            placeholder={t("Search friends")}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(50);
            }}
          />
        </label>
        <button className="plain-action" aria-pressed={online} onClick={() => setOnline(!online)}>
          {t("Online")} ({friends.filter((f) => status(f.id) > 0).length})
        </button>
        <button className="plain-action" disabled={loading} onClick={() => setRefresh((v) => v + 1)}>
          <RefreshCw size={16} />
          {t("Refresh")}
        </button>
      </div>
      {error && (
        <p role="status" className="friend-empty">
          {t(error)}
        </p>
      )}
      {loading ? (
        <p className="friend-empty" role="status">
          {t("Loading friends...")}
        </p>
      ) : !filtered.length && !error ? (
        <p className="friend-empty">
          {t(!friends.length ? "No friends on this account." : "No matching friends.")}
        </p>
      ) : (
        <div className="friend-list">
          {shown.map((f) => {
            const activity = presence.get(f.id);
            const playing = status(f.id) === 2;
            return (
              <div key={f.id} className="friend-row">
                {avatars.get(f.id) ? <img src={avatars.get(f.id)} alt="" /> : <User size={24} />}
                <div>
                  <strong>{f.displayName || f.name}</strong>
                  <small>@{f.name}</small>
                </div>
                <span className="friend-status" data-online={status(f.id) > 0}>
                  {t(["Offline", "Online", "In game", "In Studio"][status(f.id)] ?? "Unknown")}
                </span>
                <span className="truncate">{playing && activity?.placeId ? activity.lastLocation : ""}</span>
                {playing && !activity?.placeId && <small>{t("Joins unavailable")}</small>}
                {playing && !!activity?.placeId && (
                  <button
                    className="blue-action"
                    disabled={!!joining || !!store.joiningAccounts.size}
                    onClick={() => void join(f)}
                  >
                    <Play size={14} fill="currentColor" />
                    {joining === f.id ? t("Joining...") : t("Join")}
                  </button>
                )}
              </div>
            );
          })}
          {shown.length < filtered.length && (
            <button className="plain-action" onClick={() => setLimit((n) => n + 50)}>
              {t("Show more")}
            </button>
          )}
        </div>
      )}
    </>
  );
}
