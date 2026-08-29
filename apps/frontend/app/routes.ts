import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("api/health", "routes/api.health.ts"),
  route("api/codex/*", "routes/api.codex.ts"),
  route("api/agents/cloud-pi/:conversationId/*", "routes/api.cloud-pi.ts"),
] satisfies RouteConfig;
