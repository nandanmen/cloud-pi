import type { Route } from "./+types/api.health";
import { cloudflareContext } from "../context";
import { getApiHealth } from "../lib/api.server";

export async function loader({ context }: Route.LoaderArgs) {
  const { env } = context.get(cloudflareContext);
  return Response.json({ ok: await getApiHealth(env.API) });
}
