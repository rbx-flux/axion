// Where the Studio plugin sends people to approve its sign-in: /link?code=…

import { useState, type FormEvent } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { api, errorMessage } from "../api";
import { useMe } from "../auth";
import { Button, Field, Notice, Spinner, useLoad } from "../ui";

export function LinkStudio() {
  const { me, loading } = useMe();
  const [params, setParams] = useSearchParams();
  const code = params.get("code") ?? "";

  if (loading) return <Spinner />;
  if (!me?.user) {
    const next = code === "" ? "/link" : `/link?code=${encodeURIComponent(code)}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }

  return (
    <div className="narrow">
      <section className="card login">
        <h1>Connect Studio</h1>
        {code === "" ? (
          <EnterCode onSubmit={(value) => setParams({ code: value })} />
        ) : (
          <Approve key={code} code={code} username={me.user.username} onOther={() => setParams({})} />
        )}
      </section>
    </div>
  );
}

function EnterCode({ onSubmit }: { onSubmit: (code: string) => void }) {
  const [value, setValue] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim() !== "") onSubmit(value.trim());
  };
  return (
    <form onSubmit={submit} className="link-form">
      <Field label="Code from the Orbit plugin">
        <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="BCDF-GHJK" autoComplete="off" spellCheck={false} autoFocus />
      </Field>
      <Button variant="primary" type="submit" disabled={value.trim() === ""}>
        Continue
      </Button>
    </form>
  );
}

function Approve({ code, username, onOther }: { code: string; username: string; onOther: () => void }) {
  const device = useLoad(() => api.get<{ code: string }>(`/api/plugin/link?code=${encodeURIComponent(code)}`), [code]);
  const [answer, setAnswer] = useState<"approved" | "denied" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const respond = async (approve: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await api.post("/api/plugin/link", { code, approve });
      setAnswer(approve ? "approved" : "denied");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (answer === "approved") {
    return (
      <>
        <Notice tone="ok">Studio is connected. Go back to it; the plugin continues within a few seconds.</Notice>
        <p className="fineprint">
          You can disconnect it at any time on your <Link to="/account">account page</Link>.
        </p>
      </>
    );
  }
  if (answer === "denied") return <Notice tone="info">Request denied. Nothing was connected.</Notice>;
  if (device.loading) return <Spinner />;
  if (device.data === null) {
    return (
      <>
        <Notice tone="bad">{device.error}. Reopen the plugin in Studio to get a new code.</Notice>
        <Button onClick={onOther}>Enter another code</Button>
      </>
    );
  }

  return (
    <>
      <p className="muted">The Orbit plugin wants to sign in as {username}. It should be showing this code:</p>
      <p className="link-code">{device.data.code}</p>
      <p className="muted small">
        If it shows a different code, or somebody sent you this link, deny it. The plugin will be able to
        download Orbit with your personal key inside.
      </p>
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="actions">
        <Button variant="primary" icon="check" busy={busy} onClick={() => void respond(true)}>
          Connect
        </Button>
        <Button disabled={busy} onClick={() => void respond(false)}>
          Deny
        </Button>
      </div>
    </>
  );
}
