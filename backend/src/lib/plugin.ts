// Plugin sign-in codes and tokens. See migrations/0006_plugin.sql.

import type { UserRow } from "./db";
import { HttpError, now, randomToken, sha256 } from "./http";

export const DEVICE_TTL = 600;
export const POLL_INTERVAL = 5;
export const TOKEN_IDLE_TTL = 90 * 86400;

const TOKEN_PREFIX = "orbp_";

// No vowels, and nothing that is easy to misread.
const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ";

interface DeviceRow {
  device_hash: string;
  user_code: string;
  status: "pending" | "approved" | "denied";
  discord_id: string | null;
  created_at: number;
  expires_at: number;
  last_polled_at: number | null;
}

export interface TokenRow {
  id: number;
  discord_id: string;
  created_at: number;
  last_used_at: number;
  version: string | null;
}

function generateUserCode(): string {
  let code = "";
  while (code.length < 8) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      // 240 is the largest multiple of 20 in a byte; higher values would skew the letters.
      if (byte < 240 && code.length < 8) code += CODE_LETTERS[byte % CODE_LETTERS.length];
    }
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

// Accepts "bcdf ghjk", "BCDFGHJK", … and returns "BCDF-GHJK", or null.
export function normalizeUserCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const letters = value.toUpperCase().replace(/[^A-Z]/g, "");
  return letters.length === 8 ? `${letters.slice(0, 4)}-${letters.slice(4)}` : null;
}

export async function createDevice(db: D1Database): Promise<{ deviceCode: string; userCode: string }> {
  const ts = now();
  const deviceCode = randomToken(32);
  const userCode = generateUserCode();
  await db.batch([
    db.prepare("DELETE FROM plugin_devices WHERE expires_at < ?1").bind(ts),
    db
      .prepare("INSERT INTO plugin_devices (device_hash, user_code, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)")
      .bind(await sha256(deviceCode), userCode, ts, ts + DEVICE_TTL),
  ]);
  return { deviceCode, userCode };
}

export function findPendingDevice(db: D1Database, userCode: string): Promise<DeviceRow | null> {
  return db
    .prepare("SELECT * FROM plugin_devices WHERE user_code = ?1 AND status = 'pending' AND expires_at > ?2")
    .bind(userCode, now())
    .first<DeviceRow>();
}

// Returns whether there was a pending code to answer.
export async function answerDevice(db: D1Database, userCode: string, discordId: string, approve: boolean): Promise<boolean> {
  const result = await db
    .prepare("UPDATE plugin_devices SET status = ?1, discord_id = ?2 WHERE user_code = ?3 AND status = 'pending' AND expires_at > ?4")
    .bind(approve ? "approved" : "denied", discordId, userCode, now())
    .run();
  return result.meta.changes > 0;
}

export type Redeemed =
  | { token: string; discordId: string }
  | { error: "authorization_pending" | "slow_down" | "access_denied" | "expired_token" };

// One poll from the plugin. An approved code can be swapped for a token once.
export async function redeemDevice(db: D1Database, deviceCode: string, version: string | null): Promise<Redeemed> {
  const ts = now();
  const hash = await sha256(deviceCode);
  const device = await db.prepare("SELECT * FROM plugin_devices WHERE device_hash = ?1").bind(hash).first<DeviceRow>();
  if (device === null || device.expires_at <= ts) return { error: "expired_token" };

  if (device.status === "pending") {
    // A second of slack: the plugin's timer and ours do not tick together.
    const tooSoon = device.last_polled_at !== null && ts - device.last_polled_at < POLL_INTERVAL - 1;
    await db.prepare("UPDATE plugin_devices SET last_polled_at = ?1 WHERE device_hash = ?2").bind(ts, hash).run();
    return { error: tooSoon ? "slow_down" : "authorization_pending" };
  }

  // RETURNING makes this the only request that gets the row.
  const claimed = await db
    .prepare("DELETE FROM plugin_devices WHERE device_hash = ?1 AND status != 'pending' RETURNING status, discord_id")
    .bind(hash)
    .first<Pick<DeviceRow, "status" | "discord_id">>();
  if (claimed === null) return { error: "expired_token" };
  if (claimed.status !== "approved" || claimed.discord_id === null) return { error: "access_denied" };

  const token = TOKEN_PREFIX + randomToken(32);
  await db
    .prepare("INSERT INTO plugin_tokens (token_hash, discord_id, created_at, last_used_at, version) VALUES (?1, ?2, ?3, ?3, ?4)")
    .bind(await sha256(token), claimed.discord_id, ts, version)
    .run();
  return { token, discordId: claimed.discord_id };
}

function readToken(request: Request): string | null {
  const match = /^bearer\s+(orbp_[0-9a-f]{64})$/i.exec(request.headers.get("authorization") ?? "");
  return match === null ? null : match[1];
}

export async function pluginUser(request: Request, env: Env): Promise<UserRow | null> {
  const token = readToken(request);
  if (token === null) return null;
  const ts = now();
  const hash = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT u.*, t.last_used_at AS token_used_at FROM plugin_tokens t JOIN users u ON u.discord_id = t.discord_id
     WHERE t.token_hash = ?1 AND t.last_used_at > ?2`,
  )
    .bind(hash, ts - TOKEN_IDLE_TTL)
    .first<UserRow & { token_used_at: number }>();
  if (row === null) return null;
  const { token_used_at, ...user } = row;
  if (ts - token_used_at > 3600) {
    await env.DB.prepare("UPDATE plugin_tokens SET last_used_at = ?1 WHERE token_hash = ?2").bind(ts, hash).run();
  }
  return user;
}

export async function deleteToken(request: Request, db: D1Database): Promise<void> {
  const token = readToken(request);
  if (token !== null) await db.prepare("DELETE FROM plugin_tokens WHERE token_hash = ?1").bind(await sha256(token)).run();
}

export async function listTokens(db: D1Database, discordId: string): Promise<TokenRow[]> {
  const { results } = await db
    .prepare(
      `SELECT id, discord_id, created_at, last_used_at, version FROM plugin_tokens
       WHERE discord_id = ?1 AND last_used_at > ?2 ORDER BY last_used_at DESC`,
    )
    .bind(discordId, now() - TOKEN_IDLE_TTL)
    .all<TokenRow>();
  return results;
}

export async function revokeToken(db: D1Database, discordId: string, id: number): Promise<void> {
  const result = await db.prepare("DELETE FROM plugin_tokens WHERE id = ?1 AND discord_id = ?2").bind(id, discordId).run();
  if (result.meta.changes === 0) throw new HttpError(404, "no such Studio connection");
}
