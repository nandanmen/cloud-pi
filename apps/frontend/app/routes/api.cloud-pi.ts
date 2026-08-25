import type { Route } from "./+types/api.cloud-pi";
import { cloudflareContext } from "../context";
import { proxyAgentRequest } from "../lib/api.server";

export function loader({ request, context }: Route.LoaderArgs) {
  return proxyAgentRequest(request, context.get(cloudflareContext).env.API);
}

export function action({ request, context }: Route.ActionArgs) {
  return proxyAgentRequest(request, context.get(cloudflareContext).env.API);
}
