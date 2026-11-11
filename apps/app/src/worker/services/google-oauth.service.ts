const GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
export const OAUTH_TRANSACTION_COOKIE = "__Host-umkm_oauth";
const OAUTH_TRANSACTION_TTL_SECONDS = 5 * 60;

type OAuthTransaction = { state: string; verifier: string; issuedAt: number };

export type GoogleIdentity = {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
};

export function validateAuthConfig(env: {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  SESSION_SECRET?: string;
}) {
  const {
    GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI,
    SESSION_SECRET,
  } = env;
  if (
    !GOOGLE_CLIENT_ID ||
    !GOOGLE_CLIENT_SECRET ||
    !GOOGLE_REDIRECT_URI ||
    !SESSION_SECRET
  ) {
    throw new Error("Konfigurasi login Google belum lengkap.");
  }
  if (new TextEncoder().encode(SESSION_SECRET).byteLength < 32) {
    throw new Error("SESSION_SECRET harus berisi setidaknya 32 byte.");
  }

  let redirect: URL;
  try {
    redirect = new URL(GOOGLE_REDIRECT_URI);
  } catch {
    throw new Error("GOOGLE_REDIRECT_URI tidak valid.");
  }
  const localHttp =
    redirect.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(redirect.hostname);
  if (
    (redirect.protocol !== "https:" && !localHttp) ||
    redirect.username ||
    redirect.password ||
    redirect.search ||
    redirect.hash ||
    redirect.pathname !== "/api/auth/google/callback"
  ) {
    throw new Error(
      "GOOGLE_REDIRECT_URI harus HTTPS dan mengarah tepat ke /api/auth/google/callback (HTTP hanya di localhost).",
    );
  }

  return {
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    redirectUri: redirect.toString(),
    sessionSecret: SESSION_SECRET,
  };
}

export async function createAuthorizationRequest(
  config: { clientId: string; redirectUri: string; sessionSecret: string },
  now = Math.floor(Date.now() / 1000),
) {
  const state = randomBase64Url(32);
  const verifier = randomBase64Url(32);
  const challenge = await sha256Base64Url(verifier);
  const transaction: OAuthTransaction = { state, verifier, issuedAt: now };
  const signedTransaction = await signTransaction(
    transaction,
    config.sessionSecret,
  );

  return {
    signedTransaction,
    authorizationUrl: authorizationUrl(
      state,
      challenge,
      config.clientId,
      config.redirectUri,
    ),
    maxAge: OAUTH_TRANSACTION_TTL_SECONDS,
  };
}

export async function readOAuthTransaction(
  signedValue: string | undefined,
  returnedState: string | undefined,
  sessionSecret: string,
  now = Math.floor(Date.now() / 1000),
): Promise<OAuthTransaction | null> {
  if (!signedValue || !returnedState) return null;
  const [payload, signature, extra] = signedValue.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  let validSignature = false;
  try {
    const key = await hmacKey(sessionSecret);
    validSignature = await crypto.subtle.verify(
      "HMAC",
      key,
      fromBase64Url(signature).buffer as ArrayBuffer,
      new TextEncoder().encode(payload),
    );
  } catch {
    return null;
  }
  if (!validSignature) return null;

  try {
    const transaction = JSON.parse(
      new TextDecoder().decode(fromBase64Url(payload)),
    ) as OAuthTransaction;
    const age = now - transaction.issuedAt;
    if (
      age < 0 ||
      age > OAUTH_TRANSACTION_TTL_SECONDS ||
      !transaction.state ||
      !transaction.verifier
    )
      return null;
    if (!constantTimeEqual(transaction.state, returnedState)) return null;
    return transaction;
  } catch {
    return null;
  }
}

export async function exchangeCodeForIdentity(
  code: string,
  verifier: string,
  config: { clientId: string; clientSecret: string; redirectUri: string },
): Promise<GoogleIdentity> {
  const tokenResponse = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
  });
  if (!tokenResponse.ok)
    throw new Error("Google menolak pertukaran authorization code.");
  const tokenBody: unknown = await tokenResponse.json();
  if (
    !isRecord(tokenBody) ||
    typeof tokenBody.access_token !== "string" ||
    !tokenBody.access_token
  ) {
    throw new Error("Respons token Google tidak valid.");
  }

  const userInfoResponse = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${tokenBody.access_token}` },
  });
  if (!userInfoResponse.ok)
    throw new Error("Google tidak dapat memverifikasi identitas akun.");
  const userInfo: unknown = await userInfoResponse.json();
  if (
    !isRecord(userInfo) ||
    typeof userInfo.sub !== "string" ||
    !userInfo.sub ||
    userInfo.sub.length > 255 ||
    typeof userInfo.email !== "string" ||
    !isValidEmail(userInfo.email) ||
    userInfo.email_verified !== true
  ) {
    throw new Error(
      "Identitas Google tidak valid atau email belum terverifikasi.",
    );
  }

  const name =
    typeof userInfo.name === "string" && userInfo.name.trim()
      ? userInfo.name.trim()
      : userInfo.email.slice(0, userInfo.email.lastIndexOf("@"));
  const picture =
    typeof userInfo.picture === "string" && isHttpsUrl(userInfo.picture)
      ? userInfo.picture
      : null;
  return { sub: userInfo.sub, email: userInfo.email, name, picture };
}

export async function signTransaction(
  transaction: OAuthTransaction,
  secret: string,
): Promise<string> {
  const payload = toBase64Url(
    new TextEncoder().encode(JSON.stringify(transaction)),
  );
  const key = await hmacKey(secret);
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)),
  );
  return `${payload}.${toBase64Url(signature)}`;
}

function authorizationUrl(
  state: string,
  challenge: string,
  clientId: string,
  redirectUri: string,
): string {
  const url = new URL(GOOGLE_AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

function randomBase64Url(length: number): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(length)));
}

async function sha256Base64Url(value: string): Promise<string> {
  return toBase64Url(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array {
  const base64 =
    value.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (value.length % 4)) % 4);
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++)
    difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}
