"use strict";

const {
  DEVICE_GATE_TYPES,
  applySecurityHeaders,
  sendJson,
  getClientIp,
  checkRateLimit,
  readJsonBody,
  cleanText,
  cleanOptionalText,
  verifyUser,
  supabaseRequest,
  isMissingTableResponse,
  writeAuditLog
} = require("./_lib/common");

const SERIAL_RE = /^[A-Z0-9][A-Z0-9\-_]{5,39}$/;
const SINRIC_RE = /^[a-fA-F0-9]{24}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res, "GET, POST, PATCH, DELETE, OPTIONS");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  const auth = await verifyUser(req);
  if (!auth) {
    return sendJson(res, 401, { error: "unauthorized", message: "Please sign in to manage your devices." });
  }

  if (req.method === "GET") {
    try {
      const response = await supabaseRequest(
        `/rest/v1/devices?select=id,name,serial_number,sinric_device_id,gate_type,model,firmware_version,status,safety_interlock_confirmed,last_seen_at,created_at,updated_at&user_id=eq.${encodeURIComponent(auth.user.id)}&order=created_at.desc`,
        { method: "GET", token: auth.token }
      );
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        if (isMissingTableResponse(response.status, payload)) {
          return sendJson(res, 503, {
            error: "migration_required",
            message: "Device management database table is not installed yet. Apply migration 202701020001_platform_tables_rls_audit.sql in Supabase."
          });
        }
        return sendJson(res, 502, { error: "database_error", message: "Could not load registered devices." });
      }
      const devices = await response.json();
      return sendJson(res, 200, { devices });
    } catch (_) {
      return sendJson(res, 502, { error: "upstream_error", message: "Could not reach the database." });
    }
  }

  if (req.method === "POST") {
    const rl = checkRateLimit(req, "devices_post", 15, 10 * 60 * 1000);
    if (!rl.allowed) {
      res.setHeader("Retry-After", String(rl.retryAfter));
      return sendJson(res, 429, { error: "rate_limited", message: "Too many device requests. Please try again later." });
    }

    let body;
    try {
      body = await readJsonBody(req, 8192);
    } catch (err) {
      return sendJson(res, err.status || 400, { error: err.message || "invalid_request" });
    }

    const name = cleanText(body.name, 80);
    const serialNumber = cleanText(body.serial_number, 40).toUpperCase();
    const sinricDeviceId = cleanOptionalText(body.sinric_device_id, 24);
    const gateType = cleanText(body.gate_type, 60) || "Sliding gate";
    const safetyConfirmed = body.safety_interlock_confirmed === true;

    if (name.length < 2) return sendJson(res, 400, { error: "validation_error", message: "Enter a device name (2–80 characters)." });
    if (!SERIAL_RE.test(serialNumber)) {
      return sendJson(res, 400, { error: "validation_error", message: "Serial number must be 6–40 uppercase letters, digits, hyphens or underscores." });
    }
    if (sinricDeviceId && !SINRIC_RE.test(sinricDeviceId)) {
      return sendJson(res, 400, { error: "validation_error", message: "SinricPro Device ID must be a 24-character hexadecimal string." });
    }
    if (!DEVICE_GATE_TYPES.has(gateType)) {
      return sendJson(res, 400, { error: "validation_error", message: "Select a valid gate type." });
    }

    try {
      const response = await supabaseRequest("/rest/v1/devices", {
        method: "POST",
        token: auth.token,
        prefer: "return=representation",
        body: {
          user_id: auth.user.id,
          name,
          serial_number: serialNumber,
          sinric_device_id: sinricDeviceId,
          gate_type: gateType,
          model: "Controller V1",
          status: "pending_verification",
          safety_interlock_confirmed: safetyConfirmed
        }
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        if (isMissingTableResponse(response.status, payload)) {
          return sendJson(res, 503, {
            error: "migration_required",
            message: "Device management database table is not installed yet. Apply migration 202701020001_platform_tables_rls_audit.sql in Supabase."
          });
        }
        if (response.status === 409) {
          return sendJson(res, 409, { error: "duplicate_device", message: "That serial number or SinricPro Device ID is already registered." });
        }
        return sendJson(res, 502, { error: "database_error", message: "Could not register device." });
      }

      const created = Array.isArray(payload) ? payload[0] : payload;
      await writeAuditLog({
        actorUserId: auth.user.id,
        token: auth.token,
        action: "device.registered",
        targetType: "devices",
        targetId: created?.id || serialNumber,
        metadata: { serial_number: serialNumber, gate_type: gateType },
        ip: getClientIp(req)
      });

      return sendJson(res, 201, { device: created });
    } catch (_) {
      return sendJson(res, 502, { error: "upstream_error", message: "Could not reach the database." });
    }
  }

  if (req.method === "PATCH") {
    let body;
    try {
      body = await readJsonBody(req, 4096);
    } catch (err) {
      return sendJson(res, err.status || 400, { error: err.message || "invalid_request" });
    }
    const id = cleanText(body.id, 40);
    if (!UUID_RE.test(id)) return sendJson(res, 400, { error: "validation_error", message: "Invalid device ID." });

    const updates = {};
    if (body.name !== undefined) {
      const name = cleanText(body.name, 80);
      if (name.length < 2) return sendJson(res, 400, { error: "validation_error", message: "Device name must be 2–80 characters." });
      updates.name = name;
    }
    if (body.status !== undefined) {
      const allowed = new Set(["pending_verification", "maintenance", "disabled"]);
      if (!allowed.has(body.status)) return sendJson(res, 400, { error: "validation_error", message: "Invalid device status change." });
      updates.status = body.status;
    }
    if (!Object.keys(updates).length) return sendJson(res, 400, { error: "validation_error", message: "No valid fields to update." });

    try {
      const response = await supabaseRequest(
        `/rest/v1/devices?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(auth.user.id)}`,
        { method: "PATCH", token: auth.token, prefer: "return=representation", body: updates }
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        if (isMissingTableResponse(response.status, payload)) {
          return sendJson(res, 503, { error: "migration_required", message: "Device table is not installed yet." });
        }
        return sendJson(res, 502, { error: "database_error", message: "Could not update device." });
      }
      if (!Array.isArray(payload) || !payload.length) return sendJson(res, 404, { error: "not_found", message: "Device not found." });
      return sendJson(res, 200, { device: payload[0] });
    } catch (_) {
      return sendJson(res, 502, { error: "upstream_error", message: "Could not reach the database." });
    }
  }

  if (req.method === "DELETE") {
    const id = cleanText(req.query?.id || "", 40);
    if (!UUID_RE.test(id)) return sendJson(res, 400, { error: "validation_error", message: "Invalid device ID." });
    try {
      const response = await supabaseRequest(
        `/rest/v1/devices?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(auth.user.id)}`,
        { method: "DELETE", token: auth.token, prefer: "return=representation" }
      );
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        if (isMissingTableResponse(response.status, payload)) {
          return sendJson(res, 503, { error: "migration_required", message: "Device table is not installed yet." });
        }
        return sendJson(res, 502, { error: "database_error", message: "Could not remove device." });
      }
      if (!Array.isArray(payload) || !payload.length) return sendJson(res, 404, { error: "not_found", message: "Device not found." });
      await writeAuditLog({
        actorUserId: auth.user.id,
        token: auth.token,
        action: "device.removed",
        targetType: "devices",
        targetId: id,
        metadata: { serial_number: payload[0].serial_number },
        ip: getClientIp(req)
      });
      return sendJson(res, 200, { deleted: true, id });
    } catch (_) {
      return sendJson(res, 502, { error: "upstream_error", message: "Could not reach the database." });
    }
  }

  return sendJson(res, 405, { error: "method_not_allowed" });
};
