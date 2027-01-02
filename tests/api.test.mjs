import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const common = require("../api/_lib/common.js");
const healthHandler = require("../api/health.js");
const enquiriesHandler = require("../api/enquiries.js");
const devicesHandler = require("../api/devices.js");
const deviceCommandHandler = require("../api/device-command.js");
const supportHandler = require("../api/support.js");

function makeRes() {
  const headers = {};
  let body = "";
  return {
    statusCode: 200,
    headers,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    getHeader(k) {
      return headers[k.toLowerCase()];
    },
    end(chunk = "") {
      body += chunk;
    },
    json() {
      return body ? JSON.parse(body) : null;
    }
  };
}

function makeReq({ method = "GET", headers = {}, body, query = {}, ip = "10.0.0.1" } = {}) {
  return {
    method,
    headers: { "x-forwarded-for": ip, ...headers },
    body,
    query,
    socket: { remoteAddress: ip }
  };
}

function jsonResponse(status, obj) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return obj;
    }
  };
}

test("health returns truthful flags and never leaks secrets", async () => {
  const prevSecret = process.env.SINRICPRO_APP_SECRET;
  process.env.SINRICPRO_APP_SECRET = "super-secret-value-never-leak";
  const prevKey = process.env.SINRICPRO_APP_KEY;
  process.env.SINRICPRO_APP_KEY = "super-key-value-never-leak";
  try {
    const req = makeReq({ method: "GET", headers: { origin: "https://autopas24.vercel.app" } });
    const res = makeRes();
    await healthHandler(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.getHeader("access-control-allow-origin"), "https://autopas24.vercel.app");
    assert.equal(res.getHeader("cache-control"), "no-store, no-cache, must-revalidate");
    const raw = JSON.stringify(res.json());
    assert.equal(raw.includes("super-secret"), false);
    assert.equal(raw.includes("super-key"), false);
    assert.equal(res.json().integrations.sinricpro_configured, true);
  } finally {
    if (prevSecret === undefined) delete process.env.SINRICPRO_APP_SECRET;
    else process.env.SINRICPRO_APP_SECRET = prevSecret;
    if (prevKey === undefined) delete process.env.SINRICPRO_APP_KEY;
    else process.env.SINRICPRO_APP_KEY = prevKey;
  }
});

test("CORS rejects untrusted origins", async () => {
  const req = makeReq({ method: "GET", headers: { origin: "https://evil.example" } });
  const res = makeRes();
  await healthHandler(req, res);
  assert.equal(res.getHeader("access-control-allow-origin"), undefined);
});

test("enquiries rejects invalid payload and traps honeypot spam", async () => {
  common.resetRateLimits();
  const badRes = makeRes();
  await enquiriesHandler(
    makeReq({ method: "POST", body: { name: "A", phone: "123" } }),
    badRes
  );
  assert.equal(badRes.statusCode, 400);

  const origFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => {
    fetchCalled = true;
    return jsonResponse(201, {});
  };
  try {
    const spamRes = makeRes();
    await enquiriesHandler(
      makeReq({
        method: "POST",
        body: { name: "Spam Bot", phone: "9876543210", website: "http://spam.example" }
      }),
      spamRes
    );
    assert.equal(spamRes.statusCode, 200);
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("enquiries ignores spoofed user_id for anonymous posts and enforces GET auth", async () => {
  common.resetRateLimits();
  const getRes = makeRes();
  await enquiriesHandler(makeReq({ method: "GET" }), getRes);
  assert.equal(getRes.statusCode, 401);

  const origFetch = globalThis.fetch;
  let insertedBody = null;
  globalThis.fetch = async (_url, opts) => {
    insertedBody = JSON.parse(opts.body);
    return jsonResponse(201, {});
  };
  try {
    const postRes = makeRes();
    await enquiriesHandler(
      makeReq({
        method: "POST",
        body: {
          name: "Karthik Customer",
          phone: "+91 9876543210",
          email: "customer@example.com",
          location: "Bengaluru",
          gateType: "Sliding gate",
          scope: "New installation",
          user_id: "00000000-0000-0000-0000-000000000999"
        }
      }),
      postRes
    );
    assert.equal(postRes.statusCode, 201);
    assert.equal(insertedBody.user_id, undefined);
    assert.equal(postRes.json().linked_to_account, false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("devices enforces auth, validates serial/SinricPro ID, and reports missing table truthfully", async () => {
  common.resetRateLimits();
  const unauthRes = makeRes();
  await devicesHandler(makeReq({ method: "GET" }), unauthRes);
  assert.equal(unauthRes.statusCode, 401);

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/auth/v1/user")) {
      return jsonResponse(200, { id: "11111111-1111-1111-1111-111111111111" });
    }
    return jsonResponse(404, { code: "PGRST205" });
  };
  try {
    const badSerialRes = makeRes();
    await devicesHandler(
      makeReq({
        method: "POST",
        headers: { authorization: "Bearer valid-token" },
        body: { name: "Main Gate", serial_number: "bad", sinric_device_id: "not-hex" }
      }),
      badSerialRes
    );
    assert.equal(badSerialRes.statusCode, 400);

    const migRes = makeRes();
    await devicesHandler(
      makeReq({ method: "GET", headers: { authorization: "Bearer valid-token" } }),
      migRes
    );
    assert.equal(migRes.statusCode, 503);
    assert.equal(migRes.json().error, "migration_required");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("device-command enforces auth, safety confirmation, ownership, and truth-mode no-fake-execution", async () => {
  common.resetRateLimits();
  const prevKey = process.env.SINRICPRO_APP_KEY;
  const prevSecret = process.env.SINRICPRO_APP_SECRET;
  delete process.env.SINRICPRO_APP_KEY;
  delete process.env.SINRICPRO_APP_SECRET;

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/auth/v1/user")) {
      return jsonResponse(200, { id: "11111111-1111-1111-1111-111111111111" });
    }
    if (String(url).includes("/rest/v1/devices")) {
      return jsonResponse(200, [
        {
          id: "22222222-2222-2222-2222-222222222222",
          serial_number: "AP24-V1-000001",
          sinric_device_id: "abcdef1234567890abcdef12",
          status: "online"
        }
      ]);
    }
    return jsonResponse(201, {});
  };
  try {
    const noAuth = makeRes();
    await deviceCommandHandler(makeReq({ method: "POST", body: {} }), noAuth);
    assert.equal(noAuth.statusCode, 401);

    const noSafety = makeRes();
    await deviceCommandHandler(
      makeReq({
        method: "POST",
        headers: { authorization: "Bearer valid-token" },
        body: {
          device_id: "22222222-2222-2222-2222-222222222222",
          command: "close",
          confirm_safety: false
        }
      }),
      noSafety
    );
    assert.equal(noSafety.statusCode, 400);
    assert.equal(noSafety.json().error, "safety_confirmation_required");

    const okAuth = makeRes();
    await deviceCommandHandler(
      makeReq({
        method: "POST",
        headers: { authorization: "Bearer valid-token" },
        body: {
          device_id: "22222222-2222-2222-2222-222222222222",
          command: "open",
          confirm_safety: true
        }
      }),
      okAuth
    );
    assert.equal(okAuth.statusCode, 503);
    assert.equal(okAuth.json().executed, false);
    assert.equal(okAuth.json().error, "hardware_integration_not_configured");
  } finally {
    globalThis.fetch = origFetch;
    if (prevKey !== undefined) process.env.SINRICPRO_APP_KEY = prevKey;
    if (prevSecret !== undefined) process.env.SINRICPRO_APP_SECRET = prevSecret;
  }
});

test("support enforces auth and validation", async () => {
  common.resetRateLimits();
  const noAuth = makeRes();
  await supportHandler(makeReq({ method: "GET" }), noAuth);
  assert.equal(noAuth.statusCode, 401);

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/auth/v1/user")) {
      return jsonResponse(200, { id: "11111111-1111-1111-1111-111111111111" });
    }
    return jsonResponse(404, { code: "42P01" });
  };
  try {
    const shortMsg = makeRes();
    await supportHandler(
      makeReq({
        method: "POST",
        headers: { authorization: "Bearer valid-token" },
        body: { subject: "Help", message: "short" }
      }),
      shortMsg
    );
    assert.equal(shortMsg.statusCode, 400);

    const migRes = makeRes();
    await supportHandler(
      makeReq({ method: "GET", headers: { authorization: "Bearer valid-token" } }),
      migRes
    );
    assert.equal(migRes.statusCode, 503);
    assert.equal(migRes.json().error, "migration_required");
  } finally {
    globalThis.fetch = origFetch;
  }
});
