// The Studio plugin's API, and the pages that approve and manage its sign-ins.

import { findLicense, listPublishedFiles, log, type UserRow } from "../lib/db";
import { HttpError, now, optionalString, origin, parseBool, parseIdOrThrow, parseString, reply } from "../lib/http";
import {
  answerDevice,
  createDevice,
  deleteToken,
  DEVICE_TTL,
  findPendingDevice,
  listTokens,
  normalizeUserCode,
  POLL_INTERVAL,
  redeemDevice,
  revokeToken,
} from "../lib/plugin";
import type { Router } from "../router";
import { presentFile, serveDownload } from "./account";

async function limit(request: Request, env: Env, limiter: "RL_IP" | "RL_KEY"): Promise<void> {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const { success } = await env[limiter].limit({ key: `plugin:${ip}` });
  if (!success) throw new HttpError(429, "too many requests; slow down");
}

function requireUserCode(value: unknown): string {
  const code = normalizeUserCode(value);
  if (code === null) throw new HttpError(400, "that is not a valid code");
  return code;
}

export function registerPlugin(router: Router): void {
  // SIGN-IN ------------------------------------------------------------------

  router.post("/api/plugin/device", "none", async ({ request, env }) => {
    await limit(request, env, "RL_KEY");
    const { deviceCode, userCode } = await createDevice(env.DB);
    return reply(201, {
      ok: true,
      deviceCode,
      userCode,
      verificationUrl: `${origin(request)}/link?code=${userCode}`,
      interval: POLL_INTERVAL,
      expiresIn: DEVICE_TTL,
    });
  });

  // 200 { token }, or 400 with error authorization_pending | slow_down |
  // access_denied | expired_token.
  router.post("/api/plugin/token", "none", async ({ request, env, input }) => {
    await limit(request, env, "RL_IP");
    const result = await redeemDevice(env.DB, parseString(input.deviceCode, "deviceCode"), optionalString(input.version, 20));
    if ("error" in result) return reply(400, { ok: false, error: result.error });
    await log(env.DB, "info", "plugin.login", result.discordId, "signed in to the Studio plugin");
    return reply(200, { ok: true, token: result.token });
  });

  router.get("/api/plugin/link", "session", async ({ env, input }) => {
    const device = await findPendingDevice(env.DB, requireUserCode(input.code));
    if (device === null) throw new HttpError(404, "this code has expired or was already used");
    return reply(200, { ok: true, code: device.user_code, createdAt: device.created_at, expiresAt: device.expires_at });
  });

  router.post("/api/plugin/link", "session", async ({ env, input, user }) => {
    const u = user as UserRow;
    const approve = parseBool(input.approve);
    if (!(await answerDevice(env.DB, requireUserCode(input.code), u.discord_id, approve))) {
      throw new HttpError(404, "this code has expired or was already used");
    }
    return reply(200, { ok: true, approved: approve });
  });

  // THE PLUGIN ---------------------------------------------------------------

  router.get("/api/plugin/me", "plugin", async ({ env, user }) => {
    const u = user as UserRow;
    const license = u.roblox_id === null ? null : await findLicense(env.DB, u.roblox_id);
    const files = license === null ? [] : await listPublishedFiles(env.DB, license.tester === 1);
    return reply(200, {
      ok: true,
      user: { username: u.discord_username, robloxId: u.roblox_id, robloxUsername: u.roblox_username },
      licensed: license !== null,
      tester: license?.tester === 1,
      releases: files.map(presentFile).map(({ id, name, version, notes, size, channel, uploadedAt }) => ({
        id,
        name,
        version,
        notes,
        size,
        channel,
        uploadedAt,
      })),
      timestamp: now(),
    });
  });

  router.get("/api/plugin/download/:fileId", "plugin", ({ env, ctx, params, user }) =>
    serveDownload(env, ctx, user as UserRow, params.fileId, "the Studio plugin"),
  );

  router.post("/api/plugin/logout", "plugin", async ({ request, env }) => {
    await deleteToken(request, env.DB);
    return reply(200, { ok: true });
  });

  // THE ACCOUNT PAGE ---------------------------------------------------------

  router.get("/api/me/studios", "session", async ({ env, user }) => {
    const tokens = await listTokens(env.DB, (user as UserRow).discord_id);
    return reply(200, {
      ok: true,
      studios: tokens.map((t) => ({ id: t.id, createdAt: t.created_at, lastUsedAt: t.last_used_at, version: t.version })),
    });
  });

  router.delete("/api/me/studios/:id", "session", async ({ env, params, user }) => {
    const u = user as UserRow;
    await revokeToken(env.DB, u.discord_id, parseIdOrThrow(params.id, "id"));
    await log(env.DB, "info", "plugin.revoke", u.discord_id, "signed a Studio out");
    return reply(200, { ok: true });
  });
}
