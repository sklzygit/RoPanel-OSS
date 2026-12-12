import type { Account } from "./types";
import { loadSavedServerTargets } from "./serverTargets";
import { loadActivity } from "./activity";
import { loadFavorites, loadJoinHistory, loadRecentGames } from "./components/server-list/types";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface BackupPayload {
  version: 1;
  createdAt: string;
  accounts: Account[];
  savedServers: ReturnType<typeof loadSavedServerTargets>;
  favorites: ReturnType<typeof loadFavorites>;
  recents: ReturnType<typeof loadRecentGames>;
  joinHistory: ReturnType<typeof loadJoinHistory>;
  activity: ReturnType<typeof loadActivity>;
}

interface EncryptedBackup { format: "RoPanel Backup"; version: 1; salt: string; iv: string; data: string; }
const bytesToBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const base64ToBytes = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

async function keyFor(password: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt.buffer as ArrayBuffer, iterations: 250000, hash: "SHA-256" }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function createEncryptedBackup(accounts: Account[], password: string): Promise<Blob> {
  const payload: BackupPayload = { version: 1, createdAt: new Date().toISOString(), accounts, savedServers: loadSavedServerTargets(), favorites: loadFavorites(), recents: loadRecentGames(), joinHistory: loadJoinHistory(), activity: loadActivity() };
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFor(password, salt);
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(JSON.stringify(payload)));
  const envelope: EncryptedBackup = { format: "RoPanel Backup", version: 1, salt: bytesToBase64(salt), iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(encrypted)) };
  return new Blob([JSON.stringify(envelope)], { type: "application/json" });
}

export async function readEncryptedBackup(file: File, password: string): Promise<BackupPayload> {
  const envelope = JSON.parse(await file.text()) as EncryptedBackup;
  if (envelope.format !== "RoPanel Backup" || envelope.version !== 1) throw new Error("This is not a RoPanel backup");
  const key = await keyFor(password, base64ToBytes(envelope.salt));
  const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(envelope.iv) }, key, base64ToBytes(envelope.data));
  return JSON.parse(decoder.decode(data)) as BackupPayload;
}
