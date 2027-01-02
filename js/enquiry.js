(function () {
  "use strict";
  const form = document.getElementById("quoteForm");
  if (!form) return;
  const error = document.getElementById("quoteError");
  const done = document.getElementById("quoteDone");
  const button = form.querySelector("button[type=submit]");
  const label = button.textContent;
  const RETRY_KEY = "ap_quote_retry";
  let last = null;
  try { last = JSON.parse(sessionStorage.getItem(RETRY_KEY) || "null"); } catch (_) {}

  function refFor(key) {
    if (!last || last.key !== key) {
      last = { key, ref: newRef() };
      try { sessionStorage.setItem(RETRY_KEY, JSON.stringify(last)); } catch (_) {}
    }
    return last.ref;
  }

  function newRef() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return "AP-" + Array.from(crypto.getRandomValues(new Uint8Array(10)), n => chars[n % chars.length]).join("");
  }

  function whatsapp(row) {
    const lines = ["AUTOPAS24 - Quotation Request", "Reference: " + row.ref, "Name: " + row.name, "Phone: " + row.phone,
      "Location: " + row.location, "Project type: " + row.project_type, "Requirement: " + row.scope,
      "Details: " + (row.details || "None")];
    return "https://wa.me/919344288223?text=" + encodeURIComponent(lines.join("\n"));
  }

  const client = window.supabase && window.AP_DB ? window.supabase.createClient(AP_DB.url, AP_DB.key) : null;
  async function session() {
    if (!client) return null;
    try { return (await client.auth.getSession()).data.session; } catch (_) { return null; }
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (button.disabled) return;
    error.classList.add("d-none");
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const data = new FormData(form);
    if (data.get("website")) return; // honeypot
    const get = k => (data.get(k) || "").trim() || null;
    const row = {
      name: get("name"), phone: get("phone"), email: get("email"), location: get("location"),
      project_type: get("gateType"), scope: get("scope"), width: get("width"), height: get("height"),
      weight: get("weight"), motor: get("motor"), budget: get("budget"),
      features: data.getAll("features").join(", ") || null, details: get("details")
    };
    button.disabled = true;
    button.textContent = "Sending...";
    const signedIn = await session();
    const ref = row.ref = refFor(JSON.stringify({ ...row, user: signedIn ? signedIn.user.id : null }));
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);
    try {
      const apiHeaders = { "Content-Type": "application/json" };
      if (signedIn) apiHeaders.Authorization = "Bearer " + signedIn.access_token;

      let res = await fetch("/api/enquiries", {
        method: "POST",
        headers: apiHeaders,
        body: JSON.stringify(row),
        signal: controller.signal
      });

      let savedRef = ref;
      if (res.status === 404 || res.status === 405) {
        // Fallback for static previews where Vercel Functions are not mounted.
        const directRow = signedIn ? { ...row, user_id: signedIn.user.id } : row;
        res = await fetch(AP_DB.url + "/rest/v1/enquiries", {
          method: "POST",
          headers: {
            apikey: AP_DB.key,
            Authorization: "Bearer " + (signedIn ? signedIn.access_token : AP_DB.key),
            "Content-Type": "application/json",
            Prefer: "return=minimal"
          },
          body: JSON.stringify(directRow),
          signal: controller.signal
        });
        if (!res.ok) {
          const payload = await res.json().catch(() => ({}));
          const alreadySaved = res.status === 409 && payload.code === "23505";
          if (!alreadySaved) throw new Error("http_" + res.status);
        }
      } else if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.message || ("http_" + res.status));
      } else {
        const payload = await res.json().catch(() => ({}));
        if (payload.ref) savedRef = payload.ref;
      }

      row.ref = savedRef;
      last = null;
      try { sessionStorage.removeItem(RETRY_KEY); } catch (_) {}
      form.classList.add("d-none");
      done.querySelector("strong").textContent = savedRef;
      done.querySelector("a").href = whatsapp(row);
      done.classList.remove("d-none");
      done.scrollIntoView({ block: "center" });
    } catch (e) {
      const timedOut = e && e.name === "AbortError";
      const customMsg = e && e.message && !e.message.startsWith("http_") && !timedOut ? e.message + " " : "";
      error.textContent = timedOut
        ? "The server did not respond within 20 seconds. Your details are still here, so please try again, or "
        : (customMsg || "We could not save your request. Your details are still here, so please try again, or ");
      const link = document.createElement("a");
      link.href = whatsapp(row);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "send it on WhatsApp.";
      error.appendChild(link);
      error.classList.remove("d-none");
      button.disabled = false;
      button.textContent = label;
    } finally {
      clearTimeout(timeoutId);
    }
  });
})();
