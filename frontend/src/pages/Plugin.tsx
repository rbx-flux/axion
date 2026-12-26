// The Studio plugin: what it does, the download, and how to install it.
// Both files are built from the orbit repo by plugin/build.sh.

import { Link } from "react-router-dom";
import { api } from "../api";
import { Icon, Mono, useLoad } from "../ui";

export const PLUGIN_URL = "/plugin/OrbitPlugin.rbxm";

export function Plugin() {
  const { data } = useLoad(() => api.get<{ version: string }>("/plugin/version.json"));
  return (
    <div className="narrow plugin-page">
      <header>
        <h1>Orbit for Studio</h1>
        <p className="muted">
          Install, update and remove Orbit without leaving Roblox Studio. Updates keep your settings and
          your own extensions.
        </p>
        <div className="actions">
          <a href={PLUGIN_URL} className="btn btn-primary btn-lg" download>
            <Icon name="download" />
            <span>Download the plugin</span>
          </a>
        </div>
        <p className="fineprint">
          {data && (
            <>
              Version <Mono>{data.version}</Mono>.{" "}
            </>
          )}
          The plugin is free, but installing Orbit needs a licence on your <Link to="/account">account</Link>.
        </p>
      </header>
      <section aria-labelledby="install-h">
        <h2 id="install-h">Install it</h2>
        <ol className="steps">
          <li>
            <span>
              <strong>Open your plugins folder</strong>
              In Studio, open the Plugins tab and click Plugins Folder.
            </span>
          </li>
          <li>
            <span>
              <strong>Move the file in</strong>
              Put <Mono>OrbitPlugin.rbxm</Mono> in that folder and restart Studio. To update later, replace the file.
            </span>
          </li>
          <li>
            <span>
              <strong>Open Orbit from the Plugins tab</strong>
              Studio asks whether the plugin may contact orbitroblox.xyz and insert scripts. It needs both.
            </span>
          </li>
          <li>
            <span>
              <strong>Connect your account</strong>
              Open the link the plugin shows, check that the code matches, and press Connect.
            </span>
          </li>
        </ol>
      </section>
    </div>
  );
}
