import { createAgentRouter } from '@flue/runtime/routing';
import { Hono } from 'hono';
import { CloudPi } from './agents/cloud-pi';
import { registerCodexProvider } from './codex/provider';
import { codexRoutes } from './codex/routes';

registerCodexProvider();

type Env = { Bindings: { API_AUTH_TOKEN: string } };
const app = new Hono<Env>();

app.get('/health', (c) => c.json({ ok: true }));
app.use('/v1/*', async (c, next) => {
  const expected = c.env.API_AUTH_TOKEN;
  if (!expected || c.req.header('authorization') !== `Bearer ${expected}`) {
    return c.json({ error: 'unauthorized' }, 401);
  }
  await next();
});
app.route('/v1/codex', codexRoutes);
app.route('/v1/agents/cloud-pi', createAgentRouter(CloudPi));

export default app;
