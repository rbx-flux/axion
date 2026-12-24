import { useState } from "react";
import { Link } from "react-router-dom";
import { DISCORD_URL, DOCS_URL, LICENSE_AGREEMENT_URL } from "../App";
import { loginUrl, useMe } from "../auth";
import { Icon } from "../ui";

// Captured in Studio with sample data (1100 x 660). `top` is where the page's
// button sits in the pictured sidebar, in percent of the height.
const PAGES = [
  { id: "dashboard", label: "Dashboard", top: 28.3, text: "Who is here, how long the server has been up and whether it is healthy." },
  { id: "players", label: "Players", top: 35.9, text: "Everyone in the server. Open a player to warn, kick, ban or spectate them." },
  { id: "server", label: "Server", top: 43.4, text: "Announce something, limit who can join, or shut the server down." },
  { id: "network", label: "Network", top: 50.9, text: "Every running server of your game, with a button to join it." },
  { id: "cases", label: "Cases", top: 64.6, text: "Each ban, kick and warning opens a case your staff can discuss, resolve or void." },
  { id: "staff-chat", label: "Staff Chat", top: 72, text: "One conversation for your staff, whichever server they are in." },
] as const;

export function Home() {
  const { me } = useMe();
  const user = me?.user ?? null;
  const licensed = Boolean(me?.license);

  return (
    <div className="home">
      <section className="hero">
        <h1>Run every server from one panel</h1>
        <p className="lede">
          Orbit is an admin panel for Roblox games. Your staff moderate players, work through cases and
          talk to each other without leaving the game.
        </p>
        <div className="hero-actions">
          {user ? (
            <Link to="/account" className="btn btn-primary btn-lg">
              <Icon name={licensed ? "download" : "user"} />
              <span>{licensed ? "Go to downloads" : "Go to your account"}</span>
            </Link>
          ) : (
            <a href={loginUrl()} className="btn btn-primary btn-lg">
              <Icon name="discord" />
              <span>Sign in with Discord</span>
            </a>
          )}
          <a href={DOCS_URL} className="btn btn-ghost btn-lg" target="_blank" rel="noreferrer">
            <Icon name="book" />
            <span>Read the docs</span>
          </a>
        </div>
        <Tour />
      </section>

      <section className="split" aria-labelledby="cmd-h">
        <div>
          <h2 id="cmd-h">Or skip the panel and type</h2>
          <p>
            Press <kbd>;</kbd> anywhere in the game to open the command bar. It suggests commands and
            players as you type, and follows the same permissions as the panel.
          </p>
        </div>
        <img src="/shots/command-bar.webp" width={640} height={220} loading="lazy" alt="The command bar with “ban” typed in, suggesting the ban and unban commands and their arguments." />
      </section>

      <section className="points" aria-labelledby="team-h">
        <h2 id="team-h">Made for a team, not one admin</h2>
        <dl>
          <div>
            <dt>Roles decide who can do what</dt>
            <dd>Give each role its own permissions, from staff chat to bans. Assign them to people or to ranks in your Roblox group.</dd>
          </div>
          <div>
            <dt>Actions leave a record</dt>
            <dd>A ban, kick or warning becomes a numbered case with its reason, who issued it and the discussion that followed.</dd>
          </div>
          <div>
            <dt>Add your own pages and commands</dt>
            <dd>Moderation and networking are extensions themselves. Yours can add to the same panel and command bar.</dd>
          </div>
        </dl>
      </section>

      <section className="get" aria-label="Get Orbit">
        <div>
          <h2>Get Orbit</h2>
          <p className="price">
            199 <small>Robux</small>
          </p>
          <p>
            Purchasing is paused while we move off Parcel. If you already bought Orbit there, sign in and
            claim your licence. You won't pay twice.
          </p>
          <button className="btn btn-primary" disabled>
            <Icon name="cart" />
            <span>Purchasing paused</span>
          </button>
          <p className="fineprint">
            Use is governed by the{" "}
            <a href={LICENSE_AGREEMENT_URL} target="_blank" rel="noreferrer">
              License Agreement
            </a>
            .
          </p>
        </div>
        <div>
          <h2>How you get your copy</h2>
          <ol className="steps">
            <li>
              <span>
                <strong>Sign in with Discord</strong>
                We find your Roblox account through Bloxlink. Not verified yet?{" "}
                <a href={DISCORD_URL} target="_blank" rel="noreferrer">
                  Join our Discord
                </a>{" "}
                first.
              </span>
            </li>
            <li>
              <span>
                <strong>Get your licence</strong>
                Claim your Parcel purchase from your account page. Each licence belongs to one Roblox account.
              </span>
            </li>
            <li>
              <span>
                <strong>Download your build</strong>
                It is built for you with your own key inside, so keep the file to yourself.
              </span>
            </li>
          </ol>
        </div>
      </section>
    </div>
  );
}

function Tour() {
  const [active, setActive] = useState<(typeof PAGES)[number]>(PAGES[0]);
  return (
    <div className="tour">
      <div className="tour-planet" aria-hidden="true">
        <i />
      </div>
      <div className="tour-tabs" role="group" aria-label="Pages of the Orbit panel">
        {PAGES.map((p) => (
          <button key={p.id} aria-pressed={p === active} onClick={() => setActive(p)}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="tour-frame">
        {PAGES.map((p) => (
          <img
            key={p.id}
            src={`/shots/${p.id}.webp`}
            width={1100}
            height={660}
            className={p === active ? "active" : ""}
            alt={p === active ? `The ${p.label} page of the Orbit panel` : ""}
            aria-hidden={p !== active}
          />
        ))}
        {PAGES.map((p) => (
          <button key={p.id} className="tour-spot" style={{ top: `${p.top}%` }} aria-label={`Show ${p.label}`} aria-pressed={p === active} onClick={() => setActive(p)} />
        ))}
      </div>
      <div className="tour-caption">
        <p aria-live="polite">
          <strong>{active.label}.</strong> {active.text}
        </p>
        <p className="tour-note">Real screenshots, sample data</p>
      </div>
    </div>
  );
}
