import crypto from "node:crypto";
import { siteUrl } from "../../lib/site.js";

const TOKEN_ENDPOINT = "https://api.weixin.qq.com/cgi-bin/token";
const TICKET_ENDPOINT = "https://api.weixin.qq.com/cgi-bin/ticket/getticket";
const REFRESH_BUFFER_SECONDS = 300;
const MAX_TTL_SECONDS = 7000;

let tokenCache = { value: null, expiresAt: 0, inflight: null };
let ticketCache = { value: null, expiresAt: 0, inflight: null };

export function signWeChatJsApi({ ticket, nonceStr, timestamp, url }) {
  const cleanUrl = String(url).split("#")[0];
  const raw = `jsapi_ticket=${ticket}&noncestr=${nonceStr}&timestamp=${timestamp}&url=${cleanUrl}`;
  return crypto.createHash("sha1").update(raw, "utf8").digest("hex");
}

export function isAllowedShareUrl(rawUrl, requestHost = "") {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;

  const allowedHosts = new Set([new URL(siteUrl).host]);
  if (requestHost && /^[a-zA-Z0-9.-]+(?::\d+)?$/.test(requestHost)) {
    allowedHosts.add(requestHost);
  }
  return allowedHosts.has(parsed.host);
}

async function fetchAccessToken(appId, appSecret) {
  const now = Date.now();
  if (tokenCache.value && now < tokenCache.expiresAt) return tokenCache.value;
  if (tokenCache.inflight) return tokenCache.inflight;

  tokenCache.inflight = (async () => {
    const endpoint = `${TOKEN_ENDPOINT}?grant_type=client_credential&appid=${encodeURIComponent(appId)}&secret=${encodeURIComponent(appSecret)}`;
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`WeChat token HTTP ${response.status}`);
    const data = await response.json();
    if (!data.access_token) throw new Error(`WeChat token error ${data.errcode || "unknown"}`);
    const ttl = Math.max(60, Math.min((Number(data.expires_in) || 7200) - REFRESH_BUFFER_SECONDS, MAX_TTL_SECONDS));
    tokenCache.value = data.access_token;
    tokenCache.expiresAt = Date.now() + ttl * 1000;
    return tokenCache.value;
  })().finally(() => {
    tokenCache.inflight = null;
  });

  return tokenCache.inflight;
}

async function fetchJsApiTicket(appId, appSecret) {
  const now = Date.now();
  if (ticketCache.value && now < ticketCache.expiresAt) return ticketCache.value;
  if (ticketCache.inflight) return ticketCache.inflight;

  ticketCache.inflight = (async () => {
    const token = await fetchAccessToken(appId, appSecret);
    const endpoint = `${TICKET_ENDPOINT}?access_token=${encodeURIComponent(token)}&type=jsapi`;
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`WeChat ticket HTTP ${response.status}`);
    const data = await response.json();
    if (!data.ticket) throw new Error(`WeChat ticket error ${data.errcode || "unknown"}`);
    const ttl = Math.max(60, Math.min((Number(data.expires_in) || 7200) - REFRESH_BUFFER_SECONDS, MAX_TTL_SECONDS));
    ticketCache.value = data.ticket;
    ticketCache.expiresAt = Date.now() + ttl * 1000;
    return ticketCache.value;
  })().finally(() => {
    ticketCache.inflight = null;
  });

  return ticketCache.inflight;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const appId = process.env.WECHAT_APP_ID;
  const appSecret = process.env.WECHAT_APP_SECRET;
  if (!appId || !appSecret) {
    return res.status(200).json({ enabled: false });
  }

  const rawUrl = Array.isArray(req.query?.url) ? req.query.url[0] : req.query?.url;
  const host = typeof req.headers?.host === "string" ? req.headers.host : "";
  if (!isAllowedShareUrl(rawUrl, host)) {
    return res.status(400).json({ enabled: false, error: "Invalid share URL" });
  }

  try {
    const ticket = await fetchJsApiTicket(appId, appSecret);
    const nonceStr = crypto.randomBytes(8).toString("hex");
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signWeChatJsApi({ ticket, nonceStr, timestamp, url: rawUrl });
    return res.status(200).json({
      enabled: true,
      appId,
      timestamp,
      nonceStr,
      signature,
    });
  } catch {
    return res.status(200).json({ enabled: false });
  }
}
