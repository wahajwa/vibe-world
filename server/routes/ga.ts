import type { Request, Response } from "express";
import { SignJWT, importPKCS8 } from "jose";

// Session types
interface ServiceAccountSession {
  type: 'service_account';
  propertyId: string;
  clientEmail: string;
  privateKey: string;
}

interface OAuthSession {
  type: 'oauth';
  propertyId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

type GASession = ServiceAccountSession | OAuthSession;

// Simple in-memory store keyed by session id (sid cookie)
const sessions = new Map<string, GASession>();

function getOrSetSid(req: Request, res: Response) {
  const cookie = req.headers.cookie || "";
  const match = cookie.match(/(?:^|; )sid=([^;]+)/);
  if (match) return decodeURIComponent(match[1]);
  const sid = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  res.setHeader(
    "Set-Cookie",
    `sid=${encodeURIComponent(sid)}; HttpOnly; Path=/; SameSite=None; Secure; Max-Age=2592000`,
  );
  return sid;
}

// Service Account JWT token generation
async function getServiceAccountToken(clientEmail: string, privateKey: string) {
  const now = Math.floor(Date.now() / 1000);
  const key = await importPKCS8(privateKey, "RS256");
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/analytics.readonly" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(clientEmail)
    .setSubject(clientEmail)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(key);

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    const text = await tokenRes.text();
    throw new Error(`Failed to get token: ${tokenRes.status} ${text}`);
  }
  const json = (await tokenRes.json()) as { access_token: string; expires_in: number };
  return json.access_token;
}

// OAuth token refresh
async function refreshOAuthToken(refreshToken: string): Promise<{ accessToken: string; expiresAt: number }> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth credentials not configured");
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });

  if (!tokenRes.ok) {
    const text = await tokenRes.text();
    throw new Error(`Failed to refresh token: ${tokenRes.status} ${text}`);
  }

  const json = (await tokenRes.json()) as { access_token: string; expires_in: number };
  const expiresAt = Date.now() + (json.expires_in * 1000);

  return {
    accessToken: json.access_token,
    expiresAt,
  };
}

// Get access token for any session type
async function getAccessToken(session: GASession): Promise<string> {
  if (session.type === 'service_account') {
    return getServiceAccountToken(session.clientEmail, session.privateKey);
  } else {
    // OAuth session
    if (Date.now() >= session.expiresAt - 60000) { // Refresh if expires in < 1 minute
      const refreshed = await refreshOAuthToken(session.refreshToken);
      session.accessToken = refreshed.accessToken;
      session.expiresAt = refreshed.expiresAt;
    }
    return session.accessToken;
  }
}

const LLM_PATTERNS: { label: string; hosts: string[] }[] = [
  { label: "ChatGPT", hosts: ["chat.openai.com", "chatgpt.com"] },
  { label: "Perplexity", hosts: ["perplexity.ai"] },
  { label: "Claude", hosts: ["claude.ai"] },
  { label: "Gemini", hosts: ["gemini.google.com", "bard.google.com"] },
  { label: "Llama", hosts: ["llama", "meta.ai"] },
  { label: "DeepSeek", hosts: ["deepseek.com", "deepseek.ai"] },
  { label: "Copilot", hosts: ["copilot.microsoft.com"] },
  { label: "You.com", hosts: ["you.com"] },
  { label: "Phind", hosts: ["phind.com"] },
  { label: "Grok", hosts: ["grok.com"] },
  { label: "Pi", hosts: ["pi.ai"] },
  { label: "Qwen", hosts: ["qwen"] },
];

function mapHostToVendor(ref: string) {
  const host = ref.toLowerCase();
  for (const p of LLM_PATTERNS) {
    if (p.hosts.some((h) => host.includes(h))) return p.label;
  }
  return "Other LLM";
}

// OAuth flow initiation
export const initiateOAuth = (req: Request, res: Response) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const baseUrl = process.env.NODE_ENV === 'production'
    ? process.env.PRODUCTION_URL || 'https://yourdomain.com'
    : 'http://localhost:8080';

  if (!clientId) {
    return void res.status(500).json({ error: "Google OAuth not configured" });
  }

  const sid = getOrSetSid(req, res);
  const propertyId = req.query.propertyId as string;

  if (!propertyId) {
    return void res.status(400).json({ error: "propertyId is required" });
  }

  // Store propertyId temporarily for the callback
  sessions.set(`temp_${sid}`, { propertyId } as any);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${baseUrl}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/analytics.readonly',
    access_type: 'offline',
    prompt: 'consent',
    state: sid, // Pass session ID as state
  });

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  res.json({ authUrl });
};

// OAuth callback handler
export const handleOAuthCallback: (req: Request, res: Response) => Promise<void> = async (req, res) => {
  try {
    const { code, state, error } = req.query;

    if (error) {
      return res.redirect(`/?error=${encodeURIComponent(error as string)}`);
    }

    if (!code || !state) {
      return res.redirect('/?error=Missing authorization code or state');
    }

    const sid = state as string;
    const tempSession = sessions.get(`temp_${sid}`);

    if (!tempSession) {
      return res.redirect('/?error=Invalid session state');
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const baseUrl = process.env.NODE_ENV === 'production'
      ? process.env.PRODUCTION_URL || 'https://yourdomain.com'
      : 'http://localhost:8080';

    if (!clientId || !clientSecret) {
      return res.redirect('/?error=OAuth not configured');
    }

    // Exchange code for tokens
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: code as string,
        redirect_uri: `${baseUrl}/api/auth/google/callback`,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });

    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      return res.redirect(`/?error=${encodeURIComponent(`Token exchange failed: ${text}`)}`);
    }

    const tokens = (await tokenRes.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    };

    // Test the token by making a simple API call
    const testRes = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent((tempSession as any).propertyId)}/metadata`, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });

    if (!testRes.ok) {
      return res.redirect('/?error=Invalid GA4 property or insufficient permissions');
    }

    // Store OAuth session
    const oauthSession: OAuthSession = {
      type: 'oauth',
      propertyId: (tempSession as any).propertyId,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: Date.now() + (tokens.expires_in * 1000),
    };

    sessions.set(sid, oauthSession);
    sessions.delete(`temp_${sid}`);

    res.redirect('/?connected=oauth');
  } catch (err: any) {
    res.redirect(`/?error=${encodeURIComponent(err.message || 'OAuth callback failed')}`);
  }
};

export const connectGa: (req: Request, res: Response) => Promise<void> = async (req, res) => {
  try {
    const sid = getOrSetSid(req, res);
    let propertyId: string | undefined;
    let serviceAccountJson: string | undefined;

    if (typeof req.body === "string") {
      const lines = req.body.split(/\r?\n/);
      for (const line of lines) {
        const idx = line.indexOf("=");
        if (idx === -1) continue;
        const key = line.slice(0, idx).trim();
        const val = line.slice(idx + 1).trim();
        if (key === "propertyId") propertyId = val;
        if (key === "serviceAccount") serviceAccountJson = val;
      }
    } else {
      const body = req.body as { propertyId?: string; serviceAccountJson?: string };
      propertyId = body.propertyId;
      serviceAccountJson = body.serviceAccountJson;
    }

    if (!propertyId || !serviceAccountJson) {
      res.status(400).json({ error: "propertyId and serviceAccountJson are required" });
      return;
    }

    let raw = serviceAccountJson;
    if (raw.startsWith("base64:")) {
      try {
        const b64 = raw.slice("base64:".length);
        const buf = Buffer.from(b64, "base64");
        raw = buf.toString("utf-8");
      } catch {
        res.status(400).json({ error: "Invalid base64 serviceAccountJson" });
        return;
      }
    }

    let creds: { client_email?: string; private_key?: string };
    try {
      creds = JSON.parse(raw);
    } catch (e) {
      res.status(400).json({ error: "Invalid serviceAccountJson JSON" });
      return;
    }
    if (!creds.client_email || !creds.private_key) {
      res.status(400).json({ error: "Service account JSON must include client_email and private_key" });
      return;
    }

    // Validate by fetching an access token
    await getServiceAccountToken(creds.client_email, creds.private_key);

    const serviceAccountSession: ServiceAccountSession = {
      type: 'service_account',
      propertyId,
      clientEmail: creds.client_email,
      privateKey: creds.private_key,
    };

    sessions.set(sid, serviceAccountSession);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: String(err?.message || err) });
  }
};

export const disconnectGa = (req: Request, res: Response) => {
  const sid = getOrSetSid(req, res);
  sessions.delete(sid);
  res.json({ ok: true });
};

export const statusGa = (req: Request, res: Response) => {
  const sid = getOrSetSid(req, res);
  const sess = sessions.get(sid);
  res.json({
    connected: !!sess,
    propertyId: sess?.propertyId || null,
    authType: sess?.type || null
  });
};

export const llmMetrics: (req: Request, res: Response) => Promise<void> = async (req, res) => {
  try {
    const sid = getOrSetSid(req, res);
    const sess = sessions.get(sid);
    if (!sess) return void res.status(401).json({ error: "Not connected" });

    const startDate = (req.query.startDate as string) || "28daysAgo";
    const endDate = (req.query.endDate as string) || "today";
    const token = await getAccessToken(sess);

    const filterExpressions = LLM_PATTERNS.flatMap((p) =>
      p.hosts.map((host) => ({
        filter: { fieldName: "pageReferrer", stringFilter: { matchType: "CONTAINS", value: host, caseSensitive: false } },
      })),
    );

    const body = {
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "pageReferrer" }],
      metrics: [
        { name: "sessions" },
        { name: "averageSessionDuration" },
        { name: "engagementRate" },
      ],
      dimensionFilter: { orGroup: { expressions: filterExpressions } },
      limit: 100000,
    } as const;

    const resp = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(sess.propertyId)}:runReport`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) return void res.status(resp.status).json({ error: await resp.text() });

    const data = (await resp.json()) as any;
    const rows: Array<{ ref: string; sessions: number; avgDuration: number; engagementRate: number }> = [];
    for (const r of data.rows || []) {
      rows.push({
        ref: r.dimensionValues?.[0]?.value || "",
        sessions: Number(r.metricValues?.[0]?.value || 0),
        avgDuration: Number(r.metricValues?.[1]?.value || 0),
        engagementRate: Number(r.metricValues?.[2]?.value || 0),
      });
    }

    const byVendor = new Map<string, { sessions: number; avgDurationSum: number; engagementRateSum: number; count: number }>();
    for (const row of rows) {
      const vendor = mapHostToVendor(row.ref);
      const curr = byVendor.get(vendor) || { sessions: 0, avgDurationSum: 0, engagementRateSum: 0, count: 0 };
      curr.sessions += row.sessions;
      curr.avgDurationSum += row.avgDuration;
      curr.engagementRateSum += row.engagementRate;
      curr.count += 1;
      byVendor.set(vendor, curr);
    }

    const sources = Array.from(byVendor.entries()).map(([vendor, v]) => ({
      source: vendor,
      sessions: v.sessions,
      averageSessionDuration: v.count ? v.avgDurationSum / v.count : 0,
      engagementRate: v.count ? v.engagementRateSum / v.count : 0,
    }));

    const totals = sources.reduce(
      (acc, s) => {
        acc.sessions += s.sessions;
        acc.avgDurationSum += s.averageSessionDuration;
        acc.engagementRateSum += s.engagementRate;
        acc.count += 1;
        return acc;
      },
      { sessions: 0, avgDurationSum: 0, engagementRateSum: 0, count: 0 },
    );

    res.json({
      totals: {
        sessions: totals.sessions,
        averageSessionDuration: totals.count ? totals.avgDurationSum / totals.count : 0,
        engagementRate: totals.count ? totals.engagementRateSum / totals.count : 0,
      },
      sources: sources.sort((a, b) => b.sessions - a.sessions),
    });
  } catch (e: any) {
    res.status(500).json({ error: String(e?.message || e) });
  }
};

export const llmPages: (req: Request, res: Response) => Promise<void> = async (req, res) => {
  try {
    const sid = getOrSetSid(req, res);
    const sess = sessions.get(sid);
    if (!sess) return void res.status(401).json({ error: "Not connected" });

    const startDate = (req.query.startDate as string) || "28daysAgo";
    const endDate = (req.query.endDate as string) || "today";
    const token = await getAccessToken(sess);

    const filterExpressions = LLM_PATTERNS.flatMap((p) =>
      p.hosts.map((host) => ({
        filter: { fieldName: "pageReferrer", stringFilter: { matchType: "CONTAINS", value: host, caseSensitive: false } },
      })),
    );

    const body = {
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "pagePath" }, { name: "pageReferrer" }],
      metrics: [
        { name: "sessions" },
        { name: "averageSessionDuration" },
        { name: "engagementRate" },
      ],
      dimensionFilter: { orGroup: { expressions: filterExpressions } },
      limit: 100000,
    } as const;

    const resp = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(sess.propertyId)}:runReport`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) return void res.status(resp.status).json({ error: await resp.text() });

    const data = (await resp.json()) as any;
    const pageAgg = new Map<string, { sessions: number; avgSum: number; engSum: number; count: number; sources: Map<string, number> }>();
    for (const r of data.rows || []) {
      const path = r.dimensionValues?.[0]?.value || "/";
      const ref = r.dimensionValues?.[1]?.value || "";
      const sessions = Number(r.metricValues?.[0]?.value || 0);
      const avg = Number(r.metricValues?.[1]?.value || 0);
      const eng = Number(r.metricValues?.[2]?.value || 0);

      const p = pageAgg.get(path) || { sessions: 0, avgSum: 0, engSum: 0, count: 0, sources: new Map() };
      p.sessions += sessions;
      p.avgSum += avg;
      p.engSum += eng;
      p.count += 1;
      const vendor = mapHostToVendor(ref);
      p.sources.set(vendor, (p.sources.get(vendor) || 0) + sessions);
      pageAgg.set(path, p);
    }

    const pages = Array.from(pageAgg.entries()).map(([pagePath, v]) => {
      let topSource = "";
      let topSourceSessions = 0;
      for (const [vendor, s] of v.sources.entries()) {
        if (s > topSourceSessions) {
          topSource = vendor;
          topSourceSessions = s;
        }
      }
      return {
        pagePath,
        sessions: v.sessions,
        averageSessionDuration: v.count ? v.avgSum / v.count : 0,
        engagementRate: v.count ? v.engSum / v.count : 0,
        topSource,
        topSourceSessions,
      };
    });

    const totals = pages.reduce(
      (acc, p) => {
        acc.sessions += p.sessions;
        acc.avgSum += p.averageSessionDuration;
        acc.engSum += p.engagementRate;
        acc.count += 1;
        return acc;
      },
      { sessions: 0, avgSum: 0, engSum: 0, count: 0 },
    );

    res.json({
      totals: {
        sessions: totals.sessions,
        averageSessionDuration: totals.count ? totals.avgSum / totals.count : 0,
        engagementRate: totals.count ? totals.engSum / totals.count : 0,
      },
      pages: pages.sort((a, b) => b.sessions - a.sessions),
    });
  } catch (e: any) {
    res.status(500).json({ error: String(e?.message || e) });
  }
};

export const llmTimeseries: (req: Request, res: Response) => Promise<void> = async (req, res) => {
  try {
    const sid = getOrSetSid(req, res);
    const sess = sessions.get(sid);
    if (!sess) return void res.status(401).json({ error: "Not connected" });

    const startDate = (req.query.startDate as string) || "28daysAgo";
    const endDate = (req.query.endDate as string) || "today";

    const token = await getAccessToken(sess);

    const filterExpressions = LLM_PATTERNS.flatMap((p) =>
      p.hosts.map((host) => ({
        filter: {
          fieldName: "pageReferrer",
          stringFilter: { matchType: "CONTAINS", value: host, caseSensitive: false },
        },
      })),
    );

    const body = {
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "date" }],
      metrics: [
        { name: "sessions" },
        { name: "averageSessionDuration" },
        { name: "engagementRate" },
      ],
      dimensionFilter: { orGroup: { expressions: filterExpressions } },
      limit: 100000,
    } as const;

    const resp = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(sess.propertyId)}:runReport`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) return void res.status(resp.status).json({ error: await resp.text() });

    const data = (await resp.json()) as any;
    const points = (data.rows || []).map((r: any) => {
      const yyyymmdd = r.dimensionValues?.[0]?.value || "";
      const date = `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
      return {
        date,
        sessions: Number(r.metricValues?.[0]?.value || 0),
        averageSessionDuration: Number(r.metricValues?.[1]?.value || 0),
        engagementRate: Number(r.metricValues?.[2]?.value || 0),
      };
    });
    res.json({ points });
  } catch (e: any) {
    res.status(500).json({ error: String(e?.message || e) });
  }
};

export const llmSourcesForPage: (req: Request, res: Response) => Promise<void> = async (req, res) => {
  try {
    const sid = getOrSetSid(req, res);
    const sess = sessions.get(sid);
    if (!sess) return void res.status(401).json({ error: "Not connected" });

    const pagePath = (req.query.pagePath as string) || "/";
    const startDate = (req.query.startDate as string) || "28daysAgo";
    const endDate = (req.query.endDate as string) || "today";
    const token = await getAccessToken(sess);

    const filterExpressions = LLM_PATTERNS.flatMap((p) =>
      p.hosts.map((host) => ({
        filter: {
          fieldName: "pageReferrer",
          stringFilter: { matchType: "CONTAINS", value: host, caseSensitive: false },
        },
      })),
    );

    const body = {
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: "pageReferrer" }],
      metrics: [
        { name: "sessions" },
        { name: "averageSessionDuration" },
        { name: "engagementRate" },
      ],
      dimensionFilter: {
        andGroup: {
          expressions: [
            { filter: { fieldName: "pagePath", stringFilter: { matchType: "EXACT", value: pagePath } } },
            { orGroup: { expressions: filterExpressions } },
          ],
        },
      },
      limit: 100000,
    } as const;

    const resp = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(sess.propertyId)}:runReport`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!resp.ok) return void res.status(resp.status).json({ error: await resp.text() });

    const data = (await resp.json()) as any;
    const rows: Array<{ ref: string; sessions: number; avg: number; eng: number }> = [];
    for (const r of data.rows || []) {
      rows.push({
        ref: r.dimensionValues?.[0]?.value || "",
        sessions: Number(r.metricValues?.[0]?.value || 0),
        avg: Number(r.metricValues?.[1]?.value || 0),
        eng: Number(r.metricValues?.[2]?.value || 0),
      });
    }

    const byVendor = new Map<string, { sessions: number; avgSum: number; engSum: number; count: number }>();
    for (const row of rows) {
      const vendor = mapHostToVendor(row.ref);
      const curr = byVendor.get(vendor) || { sessions: 0, avgSum: 0, engSum: 0, count: 0 };
      curr.sessions += row.sessions;
      curr.avgSum += row.avg;
      curr.engSum += row.eng;
      curr.count += 1;
      byVendor.set(vendor, curr);
    }

    const sources = Array.from(byVendor.entries()).map(([vendor, v]) => ({
      source: vendor,
      sessions: v.sessions,
      averageSessionDuration: v.count ? v.avgSum / v.count : 0,
      engagementRate: v.count ? v.engSum / v.count : 0,
    }));

    res.json({ sources: sources.sort((a, b) => b.sessions - a.sessions) });
  } catch (e: any) {
    res.status(500).json({ error: String(e?.message || e) });
  }
};
