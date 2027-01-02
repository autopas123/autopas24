"use strict";

const {
  GATE_TYPES,
  SCOPES,
  applySecurityHeaders,
  sendJson,
  getClientIp,
  checkRateLimit,
  readJsonBody,
  cleanText,
  cleanOptionalText,
  isValidEmail,
  isValidPhone,
  isValidRef,
  generateRef,
  verifyUser,
  supabaseRequest,
  writeAuditLog
} = require("./_lib/common");

function validateEnquiry(body) {
  const name = cleanText(body.name, 100);
  const phone = cleanText(body.phone, 20);
  const email = cleanOptionalText(body.email, 200);
  const location = cleanText(body.location || "Not provided", 200);
  const projectType = cleanText(body.project_type || body.gateType, 60);
  const scope = cleanText(body.scope, 60);

  if (name.length < 2) return { error: "Please enter a valid full name." };
  if (!isValidPhone(phone)) return { error: "Please enter a valid mobile or WhatsApp number." };
  if (email && !isValidEmail(email)) return { error: "Please enter a valid email address." };
  if (location.length < 2) return { error: "Please enter your city or PIN code." };

  const normalizedType = GATE_TYPES.has(projectType) || projectType === "Contact message"
    ? projectType
    : "Custom controller";
  const normalizedScope = SCOPES.has(scope) ? scope : "General enquiry";

  const requestedRef = cleanText(body.ref, 20);
  const ref = isValidRef(requestedRef) ? requestedRef : generateRef("AP");

  const featuresRaw = Array.isArray(body.features)
    ? body.features.map((f) => cleanText(f, 40)).filter(Boolean).slice(0, 10).join(", ")
    : cleanOptionalText(body.features, 300);

  return {
    row: {
      ref,
      name,
      phone,
      email,
      location,
      project_type: normalizedType,
      scope: normalizedScope,
      width: cleanOptionalText(body.width, 30),
      height: cleanOptionalText(body.height, 30),
      weight: cleanOptionalText(body.weight, 30),
      motor: cleanOptionalText(body.motor, 200),
      budget: cleanOptionalText(body.budget, 60),
      features: featuresRaw || null,
      details: cleanOptionalText(body.details, 3000)
    }
  };
}

module.exports = async function handler(req, res) {
  applySecurityHeaders(req, res, "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  if (req.method === "GET") {
    const auth = await verifyUser(req);
    if (!auth) return sendJson(res, 401, { error: "unauthorized", message: "Sign in to view your enquiries." });
    try {
      const response = await supabaseRequest(
        `/rest/v1/enquiries?select=ref,created_at,project_type,scope,location,status,details&user_id=eq.${encodeURIComponent(auth.user.id)}&order=created_at.desc&limit=50`,
        { method: "GET", token: auth.token }
      );
      if (!response.ok) {
        return sendJson(res, 502, { error: "database_error", message: "Could not load enquiries." });
      }
      const rows = await response.json();
      return sendJson(res, 200, { enquiries: rows });
    } catch (_) {
      return sendJson(res, 502, { error: "upstream_error", message: "Could not reach the database." });
    }
  }

  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "method_not_allowed" });
  }

  const rl = checkRateLimit(req, "enquiries_post", 10, 10 * 60 * 1000);
  if (!rl.allowed) {
    res.setHeader("Retry-After", String(rl.retryAfter));
    return sendJson(res, 429, { error: "rate_limited", message: "Too many submissions. Please wait a few minutes and try again." });
  }

  let body;
  try {
    body = await readJsonBody(req, 16384);
  } catch (err) {
    return sendJson(res, err.status || 400, { error: err.message || "invalid_request" });
  }

  // Honeypot trap: silently accept spam bots without storing data.
  if (cleanText(body.website, 100)) {
    return sendJson(res, 200, { saved: true, ref: generateRef("AP") });
  }

  const { row, error } = validateEnquiry(body);
  if (error) {
    return sendJson(res, 400, { error: "validation_error", message: error });
  }

  // Verify user JWT server-side. Never trust any client-supplied user_id.
  const auth = await verifyUser(req).catch(() => null);
  if (auth) {
    row.user_id = auth.user.id;
  }

  try {
    const response = await supabaseRequest("/rest/v1/enquiries", {
      method: "POST",
      token: auth ? auth.token : "",
      prefer: "return=minimal",
      body: row
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      const alreadySaved = response.status === 409 && payload.code === "23505";
      if (!alreadySaved) {
        return sendJson(res, 502, {
          error: "database_error",
          message: "Could not save your request right now. Please try again or contact us on WhatsApp."
        });
      }
    }

    if (auth) {
      await writeAuditLog({
        actorUserId: auth.user.id,
        token: auth.token,
        action: row.project_type === "Contact message" ? "contact.submitted" : "quote.submitted",
        targetType: "enquiries",
        targetId: row.ref,
        metadata: { project_type: row.project_type, scope: row.scope },
        ip: getClientIp(req)
      });
    }

    return sendJson(res, 201, { saved: true, ref: row.ref, linked_to_account: Boolean(auth) });
  } catch (_) {
    return sendJson(res, 502, {
      error: "upstream_error",
      message: "Could not reach the server. Please try again or contact us on WhatsApp."
    });
  }
};
