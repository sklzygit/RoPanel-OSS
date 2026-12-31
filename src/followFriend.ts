import { invoke } from "@tauri-apps/api/core";

// Roblox resolves friend joins by user ID and enforces the player's join settings.
export function followFriend(userId: number, friendId: number) {
  return invoke<void>("launch_roblox", {
    userId,
    placeId: friendId,
    jobId: "",
    launchData: "",
    followUser: true,
    joinVip: false,
    linkCode: "",
    shuffleJob: false,
  });
}
