-- Sign-in for the Studio plugin (device flow) and the tokens it gets.
--
-- The plugin asks for a code, the user approves that code on /link while
-- signed in, and the plugin swaps its device code for a token. Only hashes of
-- the device code and the token are stored.

CREATE TABLE IF NOT EXISTS plugin_devices (
    device_hash    TEXT    PRIMARY KEY,
    user_code      TEXT    NOT NULL UNIQUE,            -- what the user sees: BCDF-GHJK
    status         TEXT    NOT NULL DEFAULT 'pending', -- pending | approved | denied
    discord_id     TEXT    REFERENCES users (discord_id) ON DELETE CASCADE,  -- who answered
    created_at     INTEGER NOT NULL,
    expires_at     INTEGER NOT NULL,
    last_polled_at INTEGER
);
CREATE INDEX IF NOT EXISTS plugin_devices_expiry ON plugin_devices (expires_at);

CREATE TABLE IF NOT EXISTS plugin_tokens (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash   TEXT    NOT NULL UNIQUE,
    discord_id   TEXT    NOT NULL REFERENCES users (discord_id) ON DELETE CASCADE,
    created_at   INTEGER NOT NULL,
    last_used_at INTEGER NOT NULL,    -- a token unused for 90 days expires
    version      TEXT                 -- plugin version that asked for it
);
CREATE INDEX IF NOT EXISTS plugin_tokens_user ON plugin_tokens (discord_id);
