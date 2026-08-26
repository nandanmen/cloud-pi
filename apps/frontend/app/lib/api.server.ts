const AGENT_PROXY_PREFIX = "/api/agents/cloud-pi";
const AGENT_API_PREFIX = "/v1/agents/cloud-pi";
const CODEX_PROXY_PREFIX = "/api/codex";
const CODEX_API_PREFIX = "/v1/codex";
// Service bindings route by binding, not hostname; localhost also passes Vite's
// development host validation when both Workers run locally.
const API_ORIGIN = "http://localhost";

function copyRequestHeaders(request: Request) {
  const headers = new Headers();
  const forwardedHeaders = [
    "accept",
    "authorization",
    "content-type",
    "last-event-id",
    "traceparent",
    "tracestate",
  ];

  for (const name of forwardedHeaders) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  return headers;
}

function copyResponseHeaders(response: Response) {
  const headers = new Headers(response.headers);
  headers.delete("content-encoding");
  headers.delete("content-length");
  headers.delete("connection");
  headers.delete("transfer-encoding");
  return headers;
}

export async function getApiHealth(api: Fetcher) {
  try {
    const response = await api.fetch(
      new Request(`${API_ORIGIN}/health`, {
        headers: { accept: "application/json" },
      }),
    );

    if (!response.ok) return false;
    const body: unknown = await response.json();
    return (
      typeof body === "object" &&
      body !== null &&
      "ok" in body &&
      body.ok === true
    );
  } catch {
    return false;
  }
}

export async function proxyAgentRequest(request: Request, api: Fetcher) {
  return proxyApiRequest(request, api, {
    fromPrefix: AGENT_PROXY_PREFIX,
    toPrefix: AGENT_API_PREFIX,
    rewriteAdmission: true,
  });
}

export async function proxyCodexRequest(request: Request, api: Fetcher) {
  return proxyApiRequest(request, api, {
    fromPrefix: CODEX_PROXY_PREFIX,
    toPrefix: CODEX_API_PREFIX,
  });
}

async function proxyApiRequest(
  request: Request,
  api: Fetcher,
  options: {
    fromPrefix: string;
    toPrefix: string;
    rewriteAdmission?: boolean;
  },
) {
  const incomingUrl = new URL(request.url);

  if (!incomingUrl.pathname.startsWith(options.fromPrefix)) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  const suffix = incomingUrl.pathname.slice(options.fromPrefix.length);
  const upstreamUrl = new URL(`${options.toPrefix}${suffix}`, API_ORIGIN);
  upstreamUrl.search = incomingUrl.search;

  try {
    const upstreamRequest = new Request(upstreamUrl, {
      method: request.method,
      headers: copyRequestHeaders(request),
      body:
        request.method === "GET" || request.method === "HEAD"
          ? undefined
          : request.body,
      redirect: "manual",
    });
    const upstreamResponse = await api.fetch(upstreamRequest);
    const headers = copyResponseHeaders(upstreamResponse);

    // Flue derives this URL from the service-binding request. Rewrite it so
    // browser stream reads continue through the same-origin frontend proxy.
    if (
      options.rewriteAdmission &&
      upstreamResponse.status === 202 &&
      upstreamResponse.headers.get("content-type")?.includes("application/json")
    ) {
      const admission: unknown = await upstreamResponse.json();
      if (
        typeof admission !== "object" ||
        admission === null ||
        Array.isArray(admission)
      ) {
        return Response.json(
          { error: "invalid_api_response" },
          { status: 502 },
        );
      }

      const publicUrl = new URL(incomingUrl);
      publicUrl.search = "";
      const rewrittenAdmission = {
        ...admission,
        streamUrl: publicUrl.toString(),
      };
      headers.set("location", publicUrl.toString());
      headers.set("content-type", "application/json");

      return new Response(JSON.stringify(rewrittenAdmission), {
        status: upstreamResponse.status,
        statusText: upstreamResponse.statusText,
        headers,
      });
    }

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers,
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Cloud Pi API service binding failed",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json(
      { error: "api_unavailable", message: "Cloud Pi API is unavailable" },
      { status: 502 },
    );
  }
}
