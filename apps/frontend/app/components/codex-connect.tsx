import { useEffect, useState, type FormEvent } from "react";

export type CodexSession =
  | { connected: false }
  | { connected: true; accountId: string; expiresAt: number };

type CodexLoginStart = {
  loginId: string;
  userCode: string;
  verificationUri: string;
  intervalSeconds: number;
  expiresInSeconds: number;
};

type CodexLoginPoll =
  | { status: "pending"; intervalSeconds: number }
  | { status: "complete" }
  | { status: "expired" }
  | { status: "error"; message: string };

async function readJson<T>(response: Response): Promise<T> {
  const body: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof body === "object" &&
      body !== null &&
      "error" in body &&
      typeof body.error === "string"
        ? body.error
        : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return body as T;
}

function codexRequest(path: string, token: string, init?: RequestInit) {
  return fetch(`/api/codex${path}`, {
    ...init,
    headers: {
      accept: "application/json",
      authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
}

export async function fetchCodexSession(token: string): Promise<CodexSession> {
  return readJson<CodexSession>(await codexRequest("/session", token));
}

export function CodexConnect({
  token,
  variant,
  onConnectedChange,
}: {
  token: string;
  variant: "panel" | "card";
  onConnectedChange?: (connected: boolean) => void;
}) {
  const [session, setSession] = useState<CodexSession>();
  const [login, setLogin] = useState<CodexLoginStart>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const card = variant === "card";

  useEffect(() => {
    let active = true;
    setSession(undefined);
    setLogin(undefined);
    setError(undefined);

    async function load() {
      try {
        const next = await fetchCodexSession(token);
        if (!active) return;
        setSession(next);
        onConnectedChange?.(next.connected);
      } catch (loadError) {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load Codex status",
        );
        onConnectedChange?.(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [onConnectedChange, token]);

  useEffect(() => {
    if (!login) return;
    const activeLogin = login;
    let active = true;
    let timeout = 0;

    async function poll() {
      try {
        const result = await readJson<CodexLoginPoll>(
          await codexRequest(`/login/${encodeURIComponent(activeLogin.loginId)}`, token),
        );
        if (!active) return;
        switch (result.status) {
          case "pending":
            timeout = window.setTimeout(poll, result.intervalSeconds * 1000);
            return;
          case "complete": {
            const next = await fetchCodexSession(token);
            if (!active) return;
            setLogin(undefined);
            setSession(next);
            onConnectedChange?.(next.connected);
            return;
          }
          case "expired":
            setLogin(undefined);
            setError("The ChatGPT login code expired. Start again.");
            return;
          case "error":
            setLogin(undefined);
            setError(result.message);
            return;
          default: {
            const exhaustive: never = result;
            return exhaustive;
          }
        }
      } catch (pollError) {
        if (!active) return;
        setLogin(undefined);
        setError(
          pollError instanceof Error
            ? pollError.message
            : "Codex login polling failed",
        );
      }
    }

    timeout = window.setTimeout(poll, activeLogin.intervalSeconds * 1000);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [login, onConnectedChange, token]);

  async function startLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const next = await readJson<CodexLoginStart>(
        await codexRequest("/login", token, { method: "POST" }),
      );
      setLogin(next);
      window.open(next.verificationUri, "_blank", "noopener,noreferrer");
    } catch (startError) {
      setError(
        startError instanceof Error
          ? startError.message
          : "Could not start ChatGPT login",
      );
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError(undefined);
    try {
      await readJson<CodexSession>(
        await codexRequest("/session", token, { method: "DELETE" }),
      );
      setLogin(undefined);
      setSession({ connected: false });
      onConnectedChange?.(false);
    } catch (disconnectError) {
      setError(
        disconnectError instanceof Error
          ? disconnectError.message
          : "Could not disconnect Codex",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!session && !error) {
    return (
      <p className={card ? "text-sm text-slate-500" : "text-xs text-slate-400"}>
        Checking Codex…
      </p>
    );
  }

  if (login) {
    return (
      <div className="space-y-3">
        {card ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight">
              Sign in with ChatGPT
            </h1>
            <p className="text-sm leading-6 text-slate-600">
              Enter this code on the ChatGPT device login page to use your Codex
              subscription.
            </p>
          </>
        ) : (
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            ChatGPT login
          </p>
        )}
        <p className={card ? "text-sm text-slate-600" : "text-sm text-slate-300"}>
          Open{" "}
          <a
            className={
              card
                ? "font-medium text-cyan-800 underline decoration-cyan-300 underline-offset-2"
                : "text-cyan-300 underline decoration-cyan-700 underline-offset-2"
            }
            href={login.verificationUri}
            rel="noreferrer"
            target="_blank"
          >
            auth.openai.com/codex/device
          </a>
        </p>
        <p
          className={
            card
              ? "rounded-xl bg-slate-950 px-3 py-3 text-center font-mono text-lg tracking-[0.2em] text-cyan-200"
              : "rounded-xl bg-slate-800 px-3 py-3 text-center font-mono text-lg tracking-[0.2em] text-cyan-200"
          }
        >
          {login.userCode}
        </p>
        <p className={card ? "text-sm text-slate-500" : "text-xs text-slate-500"}>
          Waiting for authorization…
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {card ? (
        <>
          <h1 className="text-2xl font-semibold tracking-tight">
            Connect Codex
          </h1>
          <p className="text-sm leading-6 text-slate-600">
            Cloud Pi uses your ChatGPT Codex subscription. Sign in with ChatGPT
            to continue. Device-code login must be enabled in your ChatGPT
            security settings.
          </p>
        </>
      ) : (
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Codex</span>
          <span className="flex items-center gap-2 font-medium">
            <span
              className={`size-2 rounded-full ${session?.connected ? "bg-emerald-400" : "bg-amber-400"}`}
            />
            {session?.connected ? "Connected" : "Not signed in"}
          </span>
        </div>
      )}
      {session?.connected ? (
        <p
          className={
            card
              ? "truncate font-mono text-xs text-slate-500"
              : "truncate font-mono text-[11px] text-slate-500"
          }
        >
          {session.accountId}
        </p>
      ) : null}
      {error ? (
        <p className={card ? "text-sm text-rose-700" : "text-xs text-rose-300"}>
          {error}
        </p>
      ) : null}
      {session?.connected ? (
        <button
          className={
            card
              ? "w-full rounded-xl border border-slate-300 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              : "w-full rounded-lg border border-slate-700 py-2 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          }
          disabled={busy}
          onClick={() => void disconnect()}
          type="button"
        >
          Disconnect Codex
        </button>
      ) : (
        <form onSubmit={(event) => void startLogin(event)}>
          <button
            className={
              card
                ? "w-full rounded-xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                : "w-full rounded-xl bg-cyan-300 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-200 disabled:opacity-50"
            }
            disabled={busy}
            type="submit"
          >
            Sign in with ChatGPT
          </button>
        </form>
      )}
    </div>
  );
}
