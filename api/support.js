"use strict";

const {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  applySecurityHeaders,
  sendJson,
  getClientIp,
  checkRateLimit,
  readJsonBody,
  cleanText,
  cleanOptionalText,
  generateRef,
  verifyUser,
  supabaseRequest,
  isMissingTableResponse,
  writeAuditLog
} = require("./_lib/common");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res, "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  const auth = await verifyUser(req);
  if (!auth) {
    return sendJson(res, 401, { error: "unauthorized", message: "Please sign in to access support requests." });
  }

  if (req.method === "GET") {
    try {
      const response = await supabaseRequest(
        `/rest/v1/support_tickets?select=id,ticket_ref,device_id,subject,category,priority,message,status,created_at,updated_at&user_id=eq.${encodeURIComponent(auth.user.id)}&order=created_at.desc&limit=50`,
        { method: "GET", token: auth.token }
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        if (isMissingTableResponse(response.status, payload)) {
          return sendJson(res, 503, {
            error: "migration_required",
            message: "Support tickets database table is not installed yet. Apply migration 202701020001_platform_tables_rls_audit.sql in Supabase."
          });
        }
        return sendJson(res, 502, { error: "database_error", message: "Could not load support tickets." });
      }
      return sendJson(res, 200, { tickets: payload });
    } catch (_) {
      return sendJson(res, 502, { error: "upstream_error", message: "Could not reach the database." });
    }
  }

  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "method_not_allowed" });
  }

  const rl = checkRateLimit(req, `support_${auth.user.id}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.setHeader("Retry-After", String(rl.retryAfter));
    return sendJson(res, 429, { error: "rate_limited", message: "Too many support requests. Please wait before submitting another." });
  }

  let body;
  try {
    body = await readJsonBody(req, 12288);
  } catch (err) {
    return sendJson(res, err.status || 400, { error: err.message || "invalid_request" });
  }

  const subject = cleanText(body.subject, 140);
  const category = cleanText(body.category, 30).toLowerCase() || "technical";
  const priority = cleanText(body.priority, 20).toLowerCase() || "normal";
  const message = cleanText(body.message, 3000);
  const deviceId = cleanOptionalText(body.device_id, 40);

  if (subject.length < 3) return sendJson(res, 400, { error: "validation_error", message: "Enter a clear subject (3–140 characters)." });
  if (!TICKET_CATEGORIES.has(category)) return sendJson(res, 400, { error: "validation_error", message: "Select a valid category." });
  if (!TICKET_PRIORITIES.has(priority)) return sendJson(res, 400, { error: "validation_error", message: "Select a valid priority." });
  if (message.length < 10) return sendJson(res, 400, { error: "validation_error", message: "Describe the issue (at least 10 characters)." });
  if (deviceId && !UUID_RE.test(deviceId)) return sendJson(res, 400, { error: "validation_error", message: "Invalid linked device ID." });

  const ticketRef = generateRef("SUP");

  try {
    const response = await supabaseRequest("/rest/v1/support_tickets", {
      method: "POST",
      token: auth.token,
      prefer: "return=representation",
      body: {
        ticket_ref: ticketRef,
        user_id: auth.user.id,
        device_id: deviceId,
        subject,
        category,
        priority,
        message,
        status: "open"
      }
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      if (isMissingTableResponse(response.status, payload)) {
        return sendJson(res, 503, {
          error: "migration_required",
          message: "Support tickets database table is not installed yet. Apply migration 202701020001_platform_tables_rls_audit.sql in Supabase."
        });
      }
      return sendJson(res, 502, { error: "database_error", message: "Could not submit support request." });
    }
    const created = Array.isArray(payload) ? payload[0] : payload;
    await writeAuditLog({
      actorUserId: auth.user.id,
      token: auth.token,
      action: "support.ticket_created",
      targetType: "support_tickets",
      targetId: ticketRef,
      metadata: { category, priority },
      ip: getClientIp(req)
    });
    return sendJson(res, 201, { ticket: created });
  } catch (_) {
    return sendJson(res, 502, { error: "upstream_error", message: "Could not reach the database." });
  }
};
