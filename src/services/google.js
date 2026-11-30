import { OAuth2Client } from 'google-auth-library';

export function createGoogleProvider({ clientId, clientSecret, baseUrl }) {
  if (!clientId || !clientSecret || !baseUrl) return null;
  const redirect = new URL('/auth/google/callback', baseUrl).href;
  const client = new OAuth2Client(clientId, clientSecret, redirect);
  return {
    authorizationUrl({ state, challenge }) {
      return client.generateAuthUrl({
        scope: ['openid', 'email'],
        state,
        code_challenge: challenge,
        code_challenge_method: 'S256'
      });
    },
    async verifyCode(code, verifier) {
      const { tokens } = await client.getToken({ code, codeVerifier: verifier });
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
      return ticket.getPayload();
    }
  };
}
