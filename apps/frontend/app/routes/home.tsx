import { useFlueAgent, type FlueConversationPart } from "@flue/react";
import { createFlueClient } from "@flue/sdk";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CodexConnect } from "../components/codex-connect";
import type { Route } from "./+types/home";
import { cloudflareContext } from "../context";
import { getApiHealth } from "../lib/api.server";

export function meta() {
  return [
    { title: "Cloud Pi" },
    {
      name: "description",
      content: "A live workspace for the Cloud Pi coding agent.",
    },
  ];
}

export async function loader({ context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  return { apiOnline: await getApiHealth(env.API) };
}

function Part({ part }: { part: FlueConversationPart }) {
  if (part.type === "text") {
    return <p className="whitespace-pre-wrap leading-7">{part.text}</p>;
  }

  if (part.type === "reasoning") {
    return (
      <details className="rounded-xl border border-slate-200/80 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        <summary className="cursor-pointer font-medium text-slate-700">
          Reasoning
        </summary>
        <p className="mt-2 whitespace-pre-wrap leading-6">{part.text}</p>
      </details>
    );
  }

  if (part.type === "dynamic-tool") {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-950">
        <span className="grid size-7 place-items-center rounded-lg bg-cyan-900 font-mono text-xs text-white">
          &gt;_
        </span>
        <div className="min-w-0">
          <p className="truncate font-mono font-semibold">{part.toolName}</p>
          <p className="text-xs text-cyan-700">
            {part.state === "input-available"
              ? "Running"
              : part.state === "output-error"
                ? part.errorText
                : "Completed"}
          </p>
        </div>
      </div>
    );
  }

  if (part.type === "file") {
    return part.url ? (
      <a
        className="inline-flex rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-cyan-800 hover:border-cyan-300 hover:bg-cyan-50"
        href={part.url}
        rel="noreferrer"
        target="_blank"
      >
        {part.filename ?? "Download attachment"}
      </a>
    ) : null;
  }

  return (
    <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">
      {JSON.stringify(part.data, null, 2)}
    </pre>
  );
}

const statusCopy = {
  idle: "Ready",
  connecting: "Connecting",
  submitted: "Queued",
  streaming: "Working",
  error: "Connection error",
} as const;

export default function Home({ loaderData }: Route.ComponentProps) {
  const [token, setToken] = useState("");
  const [tokenDraft, setTokenDraft] = useState("");
  const [apiOnline, setApiOnline] = useState(loaderData.apiOnline);
  const [conversationId, setConversationId] = useState("demo");
  const [conversationDraft, setConversationDraft] = useState("demo");
  const [input, setInput] = useState("");
  const [sendError, setSendError] = useState<string>();
  const [codexConnected, setCodexConnected] = useState(false);
  const transcriptEnd = useRef<HTMLDivElement>(null);
  const onCodexConnectedChange = useCallback((connected: boolean) => {
    setCodexConnected(connected);
  }, []);

  useEffect(() => {
    const savedToken = window.sessionStorage.getItem("cloud-pi-api-token");
    const savedConversation = window.localStorage.getItem(
      "cloud-pi-conversation-id",
    );
    if (savedToken) {
      setToken(savedToken);
      setTokenDraft(savedToken);
    }
    if (savedConversation) {
      setConversationId(savedConversation);
      setConversationDraft(savedConversation);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function checkHealth() {
      try {
        const response = await fetch("/api/health");
        const body = (await response.json()) as { ok?: boolean };
        if (active) setApiOnline(response.ok && body.ok === true);
      } catch {
        if (active) setApiOnline(false);
      }
    }

    void checkHealth();
    const interval = window.setInterval(checkHealth, 10_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const client = useMemo(() => {
    if (!token) return undefined;
    return createFlueClient({
      url: `/api/agents/cloud-pi/${encodeURIComponent(conversationId)}`,
      token,
    });
  }, [conversationId, token]);
  const agent = useFlueAgent({ client });
  const messages = agent.messages.filter((message) => message.display === "visible");
  const busy = agent.status === "submitted" || agent.status === "streaming";

  useEffect(() => {
    transcriptEnd.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, agent.status]);

  function connect(event: FormEvent) {
    event.preventDefault();
    const nextToken = tokenDraft.trim();
    if (!nextToken) return;
    window.sessionStorage.setItem("cloud-pi-api-token", nextToken);
    setToken(nextToken);
  }

  function switchConversation(event: FormEvent) {
    event.preventDefault();
    const nextId = conversationDraft.trim();
    if (!nextId) return;
    window.localStorage.setItem("cloud-pi-conversation-id", nextId);
    setConversationId(nextId);
  }

  function newConversation() {
    const nextId = crypto.randomUUID();
    window.localStorage.setItem("cloud-pi-conversation-id", nextId);
    setConversationDraft(nextId);
    setConversationId(nextId);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const message = input.trim();
    if (!message || !token) return;

    setInput("");
    setSendError(undefined);
    try {
      await agent.sendMessage(message);
    } catch (error) {
      setSendError(error instanceof Error ? error.message : "Message failed to send");
    }
  }

  function disconnect() {
    window.sessionStorage.removeItem("cloud-pi-api-token");
    setToken("");
    setTokenDraft("");
    setCodexConnected(false);
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_#cffafe_0,_transparent_28rem),linear-gradient(135deg,_#f8fafc_0%,_#ecfeff_52%,_#f8fafc_100%)] p-3 text-slate-950 sm:p-6">
      <div className="mx-auto flex min-h-[calc(100vh-1.5rem)] max-w-7xl overflow-hidden rounded-[2rem] border border-white/80 bg-white/80 shadow-2xl shadow-cyan-950/10 backdrop-blur sm:min-h-[calc(100vh-3rem)]">
        <aside className="hidden w-72 shrink-0 flex-col border-r border-slate-200/80 bg-slate-950 p-6 text-white lg:flex">
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-2xl bg-cyan-300 font-mono text-lg font-black text-slate-950">
              π
            </div>
            <div>
              <p className="font-semibold tracking-tight">Cloud Pi</p>
              <p className="text-xs text-slate-400">Coding workspace</p>
            </div>
          </div>

          <div className="mt-10">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
              Conversation
            </p>
            <form className="space-y-2" onSubmit={switchConversation}>
              <input
                aria-label="Conversation ID"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 font-mono text-xs text-slate-200 outline-none focus:border-cyan-400"
                onChange={(event) => setConversationDraft(event.target.value)}
                value={conversationDraft}
              />
              <div className="grid grid-cols-2 gap-2">
                <button className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold hover:bg-slate-700" type="submit">
                  Open
                </button>
                <button className="rounded-xl bg-cyan-300 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-200" onClick={newConversation} type="button">
                  New
                </button>
              </div>
            </form>
          </div>

          <div className="mt-auto space-y-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">API</span>
              <span className="flex items-center gap-2 font-medium">
                <span className={`size-2 rounded-full ${apiOnline ? "bg-emerald-400" : "bg-amber-400"}`} />
                {apiOnline ? "Online" : "Unavailable"}
              </span>
            </div>
            {token ? (
              <>
                {codexConnected ? (
                  <CodexConnect
                    onConnectedChange={onCodexConnectedChange}
                    token={token}
                    variant="panel"
                  />
                ) : null}
                <button className="w-full rounded-lg border border-slate-700 py-2 text-xs text-slate-300 hover:bg-slate-800" onClick={disconnect} type="button">
                  Disconnect token
                </button>
              </>
            ) : null}
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-20 shrink-0 items-center justify-between border-b border-slate-200/80 px-5 sm:px-8">
            <div>
              <p className="font-semibold tracking-tight">Cloud Pi agent</p>
              <p className="max-w-[16rem] truncate font-mono text-xs text-slate-500 sm:max-w-md">
                {conversationId}
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
              <span className={`size-2 rounded-full ${agent.status === "error" ? "bg-rose-500" : busy ? "animate-pulse bg-cyan-500" : "bg-emerald-500"}`} />
              {token ? (codexConnected ? statusCopy[agent.status] : "Codex required") : "Token required"}
            </div>
          </header>

          {!token ? (
            <div className="grid flex-1 place-items-center p-6">
              <form className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-900/5" onSubmit={connect}>
                <div className="mb-6 grid size-12 place-items-center rounded-2xl bg-slate-950 text-xl text-cyan-300">
                  ↗
                </div>
                <h1 className="text-2xl font-semibold tracking-tight">Connect to Cloud Pi</h1>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Enter the API bearer token configured in <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">apps/api/.dev.vars</code>. After that, sign in with ChatGPT to use your Codex subscription. The token stays in this browser tab.
                </p>
                <label className="mt-6 block text-sm font-medium text-slate-800" htmlFor="api-token">
                  API token
                </label>
                <input
                  autoComplete="off"
                  className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-mono text-sm outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-100"
                  id="api-token"
                  onChange={(event) => setTokenDraft(event.target.value)}
                  placeholder="Bearer token"
                  type="password"
                  value={tokenDraft}
                />
                <button className="mt-4 w-full rounded-xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50" disabled={!tokenDraft.trim()} type="submit">
                  Connect
                </button>
              </form>
            </div>
          ) : !codexConnected ? (
            <div className="grid flex-1 place-items-center p-6">
              <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-900/5">
                <div className="mb-6 grid size-12 place-items-center rounded-2xl bg-slate-950 text-xl text-cyan-300">
                  π
                </div>
                <CodexConnect
                  onConnectedChange={onCodexConnectedChange}
                  token={token}
                  variant="card"
                />
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto px-5 py-8 sm:px-8">
                <div className="mx-auto max-w-3xl space-y-6">
                  {!agent.historyReady && agent.status === "connecting" ? (
                    <p className="py-16 text-center text-sm text-slate-500">Loading conversation…</p>
                  ) : null}
                  {agent.historyReady && messages.length === 0 ? (
                    <div className="py-16 text-center">
                      <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-cyan-100 text-2xl">⌁</div>
                      <h1 className="mt-5 text-2xl font-semibold tracking-tight">What should we build?</h1>
                      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
                        Ask Cloud Pi to inspect, create, or explain files in its isolated workspace.
                      </p>
                    </div>
                  ) : null}
                  {messages.map((message) => (
                    <article className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`} key={message.id}>
                      <div className={`max-w-[92%] space-y-3 rounded-3xl px-5 py-4 text-sm shadow-sm sm:max-w-[82%] ${message.role === "user" ? "rounded-br-lg bg-slate-950 text-white" : "rounded-bl-lg border border-slate-200 bg-white text-slate-800"}`}>
                        {message.parts.map((part, index) => (
                          <Part key={`${message.id}-${index}`} part={part} />
                        ))}
                      </div>
                    </article>
                  ))}
                  <div ref={transcriptEnd} />
                </div>
              </div>

              <div className="border-t border-slate-200/80 bg-white/90 p-4 sm:p-6">
                <form className="mx-auto max-w-3xl" onSubmit={submit}>
                  {(sendError || agent.error) && (
                    <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {sendError ?? agent.error?.message}
                    </p>
                  )}
                  <div className="flex items-end gap-3 rounded-2xl border border-slate-300 bg-white p-2 shadow-lg shadow-slate-900/5 focus-within:border-cyan-500 focus-within:ring-4 focus-within:ring-cyan-100">
                    <textarea
                      aria-label="Message Cloud Pi"
                      className="max-h-40 min-h-12 flex-1 resize-none bg-transparent px-3 py-3 text-sm leading-6 outline-none placeholder:text-slate-400"
                      onChange={(event) => setInput(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          event.currentTarget.form?.requestSubmit();
                        }
                      }}
                      placeholder="Describe a coding task…"
                      rows={1}
                      value={input}
                    />
                    <button className="grid size-11 shrink-0 place-items-center rounded-xl bg-cyan-400 font-bold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400" disabled={!input.trim() || busy} title="Send message" type="submit">
                      ↑
                    </button>
                  </div>
                  <p className="mt-2 text-center text-[11px] text-slate-400">
                    Enter to send · Shift+Enter for a new line
                  </p>
                </form>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
