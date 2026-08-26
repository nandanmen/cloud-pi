import { Hono } from 'hono';
import { CodexOAuthError } from './oauth';
import { getCodexAuthStub } from './stub';

type Env = { Bindings: { API_AUTH_TOKEN: string } };

export const codexRoutes = new Hono<Env>();

codexRoutes.get('/session', async (c) => {
  return c.json(await getCodexAuthStub().status());
});

codexRoutes.delete('/session', async (c) => {
  await getCodexAuthStub().logout();
  return c.json({ connected: false });
});

codexRoutes.post('/login', async (c) => {
  try {
    return c.json(await getCodexAuthStub().startLogin());
  } catch (error) {
    return oauthErrorResponse(c, error);
  }
});

codexRoutes.get('/login/:loginId', async (c) => {
  try {
    return c.json(await getCodexAuthStub().pollLogin(c.req.param('loginId')));
  } catch (error) {
    return oauthErrorResponse(c, error);
  }
});

function oauthErrorResponse(
  c: { json: (body: { error: string }, status: 502) => Response },
  error: unknown,
) {
  const message =
    error instanceof CodexOAuthError
      ? error.message
      : error instanceof Error
        ? error.message
        : 'Codex OAuth request failed';
  return c.json({ error: message }, 502);
}
