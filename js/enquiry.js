(function () {
  "use strict";
  const form = document.getElementById("quoteForm");
  if (!form) return;
  const button = form.querySelector("[type=submit]");
  const error = document.getElementById("quoteError");
  const done = document.getElementById("quoteDone");
  const label = button.textContent;
  const RETRY_KEY = "ap_quote_retry";
  const DRAFT_KEY = "ap_quote_draft"; // keeps the form while the customer signs in
  const client = window.supabase.createClient(AP_DB.url, AP_DB.key);
  let last = null; // { sig, ref } of the latest unconfirmed attempt

  // An unchanged retry, even after a reload, reuses its reference so it is saved once.
  // Edited details get a new reference so the changes are not silently dropped.
  function refFor(sig) {
    try { last = JSON.parse(sessionStorage.getItem(RETRY_KEY)) || last; } catch (_) {}
    if (!last || last.sig !== sig) last = { sig, ref: newRef() };
    try { sessionStorage.setItem(RETRY_KEY, JSON.stringify(last)); } catch (_) {}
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

  function goToLogin() {
    const fields = [...new FormData(form)].filter(x => x[0] !== "website");
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ at: Date.now(), fields })); } catch (_) {}
    window.location.assign("customer-login.html");
  }

  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (draft && Date.now() - draft.at < 86400000) {
      draft.fields.forEach(([name, value]) => {
        const nodes = form.querySelectorAll('[name="' + name + '"]');
        nodes.forEach(n => { if (n.type === "checkbox") { if (n.value === value) n.checked = true; } else n.value = value; });
      });
    }
  } catch (_) {}

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (button.disabled) return;
    error.classList.add("d-none");
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const data = new FormData(form);
    if (data.get("website")) return; // honeypot
    button.disabled = true;
    const session = (await client.auth.getSession()).data.session;
    if (!session) { button.disabled = false; goToLogin(); return; }
    const get = k => (data.get(k) || "").trim() || null;
    const row = {
      name: get("name"), phone: get("phone"), email: get("email"), location: get("location"),
      project_type: get("gateType"), scope: get("scope"), width: get("width"), height: get("height"),
      weight: get("weight"), motor: get("motor"), budget: get("budget"),
      features: data.getAll("features").join(", ") || null, details: get("details")
    };
    row.user_id = session.user.id;
    const ref = row.ref = refFor(JSON.stringify(row));
    button.disabled = true;
    button.textContent = "Sending...";
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(AP_DB.url + "/rest/v1/enquiries", {
        method: "POST",
        headers: { apikey: AP_DB.key, Authorization: "Bearer " + session.access_token, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify(row),
        signal: controller.signal
      });
      // Visitors may insert but not read enquiries, so the insert response is the confirmation.
      // A duplicate ref means an earlier attempt of this same request was already saved.
      if (res.status === 401) { button.disabled = false; button.textContent = label; goToLogin(); return; }
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        const alreadySaved = res.status === 409 && payload.code === "23505";
        if (!alreadySaved) throw new Error("http_" + res.status);
      }
      last = null;
      try { localStorage.removeItem(DRAFT_KEY); } catch (_) {}
      try { sessionStorage.removeItem(RETRY_KEY); } catch (_) {}
      form.classList.add("d-none");
      done.querySelector("strong").textContent = ref;
      done.querySelector("a").href = whatsapp(row);
      done.classList.remove("d-none");
      done.scrollIntoView({ block: "center" });
    } catch (e) {
      const timedOut = e && e.name === "AbortError";
      error.textContent = timedOut
        ? "The server did not respond within 20 seconds. Your details are still here, so please try again, or "
        : "We could not save your request. Your details are still here, so please try again, or ";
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
