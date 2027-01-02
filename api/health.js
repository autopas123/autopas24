"use strict";

const { applySecurityHeaders, sendJson, getSupabaseConfig } = require("./_lib/common");

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res, "GET, OPTIONS");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "GET") {
    return sendJson(res, 405, { error: "method_not_allowed" });
  }
  const cfg = getSupabaseConfig();
  return sendJson(res, 200, {
    status: "ok",
    service: "autopas24-api",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    integrations: {
      supabase_configured: Boolean(cfg.url && cfg.anonKey),
      service_role_configured: Boolean(cfg.serviceRoleKey),
      sinricpro_configured: Boolean(process.env.SINRICPRO_APP_KEY && process.env.SINRICPRO_APP_SECRET)
    }
  });
};
