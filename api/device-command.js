"use strict";

const {
  applySecurityHeaders,
  sendJson,
  getClientIp,
  checkRateLimit,
  readJsonBody,
  cleanText,
  verifyUser,
  supabaseRequest,
  isMissingTableResponse,
  writeAuditLog
} = require("./_lib/common");

const ALLOWED_COMMANDS = new Set(["open", "close", "stop", "status"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res, "POST, OPTIONS");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "method_not_allowed" });
  }

  const auth = await verifyUser(req);
  if (!auth) {
    return sendJson(res, 401, { error: "unauthorized", message: "Authentication is required to issue gate commands." });
  }

  const rl = checkRateLimit(req, `device_cmd_${auth.user.id}`, 10, 60 * 1000);
  if (!rl.allowed) {
    res.setHeader("Retry-After", String(rl.retryAfter));
    return sendJson(res, 429, { error: "rate_limited", message: "Command rate limit exceeded. Wait before retrying." });
  }

  let body;
  try {
    body = await readJsonBody(req, 4096);
  } catch (err) {
    return sendJson(res, err.status || 400, { error: err.message || "invalid_request" });
  }

  const deviceId = cleanText(body.device_id, 40);
  const command = cleanText(body.command, 16).toLowerCase();
  const safetyConfirmed = body.confirm_safety === true;

  if (!UUID_RE.test(deviceId)) {
    return sendJson(res, 400, { error: "validation_error", message: "Invalid device ID." });
  }
  if (!ALLOWED_COMMANDS.has(command)) {
    return sendJson(res, 400, { error: "validation_error", message: "Unsupported command. Allowed: open, close, stop, status." });
  }
  if ((command === "open" || command === "close") && !safetyConfirmed) {
    return sendJson(res, 400, {
      error: "safety_confirmation_required",
      message: "Confirm the gate area is clear and physical safety sensors are active before sending open or close commands."
    });
  }

  // Verify ownership and active status before touching any IoT cloud integration.
  let device;
  try {
    const response = await supabaseRequest(
      `/rest/v1/devices?select=id,name,serial_number,sinric_device_id,status,safety_interlock_confirmed&id=eq.${encodeURIComponent(deviceId)}&user_id=eq.${encodeURIComponent(auth.user.id)}`,
      { method: "GET", token: auth.token }
    );
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      if (isMissingTableResponse(response.status, payload)) {
        return sendJson(res, 503, { error: "migration_required", message: "Device table is not installed yet in Supabase." });
      }
      return sendJson(res, 502, { error: "database_error", message: "Could not verify device ownership." });
    }
    if (!Array.isArray(payload) || !payload.length) {
      return sendJson(res, 404, { error: "not_found", message: "Device not found or not owned by your account." });
    }
    device = payload[0];
  } catch (_) {
    return sendJson(res, 502, { error: "upstream_error", message: "Could not verify device ownership." });
  }

  if (device.status === "disabled" || device.status === "maintenance") {
    return sendJson(res, 409, {
      error: "device_locked",
      message: `Remote commands are blocked while the controller is in ${device.status} mode.`
    });
  }

  await writeAuditLog({
    actorUserId: auth.user.id,
    token: auth.token,
    action: `device.command_requested.${command}`,
    targetType: "devices",
    targetId: device.id,
    metadata: { serial_number: device.serial_number, safety_confirmed: safetyConfirmed },
    ip: getClientIp(req)
  });

  // Truth mode: NEVER report a successful gate operation without verified SinricPro credentials & hardware confirmation.
  const appKey = process.env.SINRICPRO_APP_KEY;
  const appSecret = process.env.SINRICPRO_APP_SECRET;
  if (!appKey || !appSecret) {
    return sendJson(res, 503, {
      error: "hardware_integration_not_configured",
      executed: false,
      message: "Remote command was logged and authorized, but SinricPro credentials (SINRICPRO_APP_KEY / SINRICPRO_APP_SECRET) are not configured on the server yet. No gate movement occurred."
    });
  }

  if (!device.sinric_device_id) {
    return sendJson(res, 422, {
      error: "missing_sinric_device_id",
      executed: false,
      message: "This controller has no SinricPro Device ID linked yet."
    });
  }

  return sendJson(res, 503, {
    error: "hardware_confirmation_pending",
    executed: false,
    message: "Direct cloud command dispatch requires an active verified SinricPro device session and hardware limit-switch confirmation. Use the SinricPro app or local physical override until commissioning is completed."
  });
};
