import { createHash, randomBytes } from 'node:crypto';

export function registerGoogleRoutes(app, provider, auth, cookieOptions, sendSession) {
  const name = 'lab_oauth';
  const options = { ...cookieOptions, path: '/auth/google/callback' };

  app.get('/api/auth/options', (request, response) => response.json({ google: Boolean(provider) }));

  app.get('/auth/google', (request, response) => {
    if (!provider) return response.redirect('/login?google=unavailable');
    const state = randomBytes(32).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    response.cookie(name, state + '.' + verifier, { ...options, maxAge: 10 * 60 * 1000 });
    return response.redirect(provider.authorizationUrl({ state, challenge }));
  });

  app.get('/auth/google/callback', async (request, response) => {
    const oauthCookie = request.cookies[name];
    const [state, verifier] = typeof oauthCookie === 'string' ? oauthCookie.split('.') : [];
    response.clearCookie(name, options);
    if (!provider || !state || !verifier || request.query.state !== state
      || typeof request.query.code !== 'string') {
      return response.redirect('/login?google=failed');
    }
    try {
      const identity = await provider.verifyCode(request.query.code, verifier);
      const session = await auth.signInWithGoogle(identity);
      if (!session) return response.redirect('/login?google=failed');
      await sendSession(request, response, session);
      return response.redirect('/labs');
    } catch {
      return response.redirect('/login?google=failed');
    }
  });
}
