import type { Route } from "./+types/api.codex";
import { cloudflareContext } from "../context";
import { proxyCodexRequest } from "../lib/api.server";

export function loader({ request, context }: Route.LoaderArgs) {
  return proxyCodexRequest(request, context.get(cloudflareContext).env.API);
}

export function action({ request, context }: Route.ActionArgs) {
  return proxyCodexRequest(request, context.get(cloudflareContext).env.API);
}
