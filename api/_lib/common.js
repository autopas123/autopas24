"use strict";

const crypto = require("node:crypto");

const DEFAULT_SUPABASE_URL = "https://smvmpydidvtvxodbjcfg.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_PkMtAUKbg4xtgo8_8ciRJA_axWZ2D6q";

const GATE_TYPES = new Set([
  "Sliding gate",
  "Swing gate",
  "Garage door",
  "Rooftop automation",
  "Pedestrian gate",
  "Commercial door",
  "Repair / maintenance",
  "Custom controller"
]);

const DEVICE_GATE_TYPES = new Set([
  "Sliding gate",
  "Swing gate",
  "Garage door",
  "Rooftop automation",
  "Pedestrian gate",
  "Commercial door",
  "Custom controller"
]);

const SCOPES = new Set([
  "New installation",
  "Upgrade existing system",
  "Repair",
  "Maintenance",
  "Site inspection",
  "General enquiry"
]);

const TICKET_CATEGORIES = new Set([
  "technical",
  "installation",
  "billing",
  "safety",
  "account",
  "general"
]);

const TICKET_PRIORITIES = new Set(["low", "normal", "high", "urgent"]);

const rateBuckets = new Map();

function getSupabaseConfig() {
  return {
    url: (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, ""),
    anonKey: process.env.SUPABASE_PUBLISHABLE_KEY || DEFAULT_PUBLISHABLE_KEY,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  };
}

function getAllowedOrigins() {
  const raw = process.env.ALLOWED_ORIGINS || "https://autopas24.vercel.app";
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

function applySecurityHeaders(req, res, methods = "GET, POST, OPTIONS") {
  const origin = req.headers?.origin;
  const allowed = getAllowedOrigins();
  if (origin && allowed.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", methods);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function getClientIp(req) {
  const fwd = req.headers?.["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function hashIp(ip) {
  return crypto.createHash("sha256").update(String(ip || "unknown")).digest("hex").slice(0, 16);
}

function checkRateLimit(req, bucket, limit, windowMs) {
  const now = Date.now();
  const key = `${bucket}:${hashIp(getClientIp(req))}`;
  const existing = rateBuckets.get(key);
  if (!existing || now - existing.start >= windowMs) {
    rateBuckets.set(key, { start: now, count: 1 });
    // Opportunistic pruning so memory stays bounded.
    if (rateBuckets.size > 2000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now - v.start >= windowMs) rateBuckets.delete(k);
      }
    }
    return { allowed: true, remaining: limit - 1 };
  }
  if (existing.count >= limit) {
    const retryAfter = Math.ceil((windowMs - (now - existing.start)) / 1000);
    return { allowed: false, retryAfter: Math.max(1, retryAfter) };
  }
  existing.count += 1;
  return { allowed: true, remaining: limit - existing.count };
}

function resetRateLimits() {
  rateBuckets.clear();
}

async function readJsonBody(req, maxBytes = 16384) {
  if (req.body && typeof req.body === "object") {
    const serialized = JSON.stringify(req.body);
    if (Buffer.byteLength(serialized, "utf8") > maxBytes) {
      const err = new Error("payload_too_large");
      err.status = 413;
      throw err;
    }
    return req.body;
  }
  if (typeof req.body === "string") {
    if (Buffer.byteLength(req.body, "utf8") > maxBytes) {
      const err = new Error("payload_too_large");
      err.status = 413;
      throw err;
    }
    return req.body ? JSON.parse(req.body) : {};
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        const err = new Error("payload_too_large");
        err.status = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        const err = new Error("invalid_json");
        err.status = 400;
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function cleanText(value, maxLen) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLen);
}

function cleanOptionalText(value, maxLen) {
  const s = cleanText(value, maxLen);
  return s || null;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 200;
}

function isValidPhone(phone) {
  return /^[0-9+() \-]{8,20}$/.test(phone);
}

function isValidRef(ref) {
  return /^AP-[A-HJ-NP-Z2-9]{8,12}$/.test(ref);
}

function generateRef(prefix = "AP") {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(10);
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return `${prefix}-${out}`;
}

function extractBearerToken(req) {
  const auth = req.headers?.authorization || "";
  if (typeof auth !== "string") return null;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

async function verifyUser(req, fetchImpl = fetch) {
  const token = extractBearerToken(req);
  if (!token) return null;
  const cfg = getSupabaseConfig();
  if (!cfg.anonKey) return null;
  const res = await fetchImpl(`${cfg.url}/auth/v1/user`, {
    method: "GET",
    headers: {
      apikey: cfg.anonKey,
      Authorization: `Bearer ${token}`
    }
  });
  if (!res.ok) return null;
  const user = await res.json().catch(() => null);
  if (!user || !user.id) return null;
  return { user, token };
}

async function supabaseRequest(path, { method = "GET", token = "", body, prefer, useServiceRole = false } = {}, fetchImpl = fetch) {
  const cfg = getSupabaseConfig();
  const apiKey = useServiceRole && cfg.serviceRoleKey ? cfg.serviceRoleKey : cfg.anonKey;
  const bearer = useServiceRole && cfg.serviceRoleKey ? cfg.serviceRoleKey : (token || cfg.anonKey);
  const headers = {
    apikey: apiKey,
    Authorization: `Bearer ${bearer}`,
    "Content-Type": "application/json"
  };
  if (prefer) headers.Prefer = prefer;
  return fetchImpl(`${cfg.url}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

function isMissingTableResponse(status, payload) {
  if (status === 404) return true;
  const code = payload && typeof payload === "object" ? payload.code : "";
  return code === "42P01" || code === "PGRST205";
}

async function writeAuditLog({ actorUserId, token, action, targetType, targetId, metadata, ip }, fetchImpl = fetch) {
  if (!actorUserId && !getSupabaseConfig().serviceRoleKey) return;
  try {
    await supabaseRequest(
      "/rest/v1/audit_logs",
      {
        method: "POST",
        token,
        useServiceRole: Boolean(getSupabaseConfig().serviceRoleKey),
        prefer: "return=minimal",
        body: {
          actor_user_id: actorUserId || null,
          action: cleanText(action, 80),
          target_type: cleanText(targetType, 60),
          target_id: targetId ? String(targetId).slice(0, 120) : null,
          metadata: metadata && typeof metadata === "object" ? metadata : {},
          ip_hash: hashIp(ip)
        }
      },
      fetchImpl
    );
  } catch (_) {
    // Non-blocking: audit table may not be migrated yet or service key may not be set.
  }
}

module.exports = {
  GATE_TYPES,
  DEVICE_GATE_TYPES,
  SCOPES,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  getSupabaseConfig,
  applySecurityHeaders,
  sendJson,
  getClientIp,
  hashIp,
  checkRateLimit,
  resetRateLimits,
  readJsonBody,
  cleanText,
  cleanOptionalText,
  isValidEmail,
  isValidPhone,
  isValidRef,
  generateRef,
  extractBearerToken,
  verifyUser,
  supabaseRequest,
  isMissingTableResponse,
  writeAuditLog
};
