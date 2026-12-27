(function () {
  "use strict";
  const form = document.getElementById("quoteForm");
  if (!form) return;
  const button = form.querySelector("[type=submit]");
  const error = document.getElementById("quoteError");
  const done = document.getElementById("quoteDone");
  const label = button.textContent;
  const notice = document.getElementById("quoteNotice");
  const drafts = window.APDraft;
  if (!drafts || !window.supabase || !window.AP_DB) return; // the submit button stays disabled
  const RETRY_KEY = "ap_quote_retry";
  const EXPIRED_TEXT = "Your saved quote details were more than 24 hours old, so we removed them for your privacy. Please fill in the form and submit a new quote.";
  const ENDED_TEXT = "You are signed out, so we cleared the quote details for your privacy. Sign in again, then submit a new quote.";
  const client = window.supabase.createClient(AP_DB.url, AP_DB.key);
  let last = null; // { sig, ref } of the latest unconfirmed attempt
  let restoredAt = null; // age of the draft now shown in the form
  let ended = 0; // counts sign-outs seen by this page

  function tell(text) {
    notice.textContent = text;
    notice.classList.remove("d-none");
  }

  drafts.watch(client, () => {
    ended++;
    restoredAt = null;
    last = null;
    form.reset();
    error.classList.add("d-none");
    error.textContent = "";
    tell(ENDED_TEXT);
  });

  // An unchanged retry, even after a reload, reuses its reference so it is saved once.
  // Edited details get a new reference so the changes are not silently dropped.
  async function refFor(text) {
    // Only a digest is stored, never the customer's details.
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    const sig = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
    try { last = JSON.parse(sessionStorage.getItem(RETRY_KEY)) || last; } catch (_) {}
    if (!last || last.sig !== sig) last = { sig, ref: newRef() };
    try { sessionStorage.setItem(RETRY_KEY, JSON.stringify(last)); } catch (_) {}
    return last.ref;
  }

  function newRef() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    return "AP-" + Array.from(crypto.getRandomValues(new Uint8Array(10)), n => chars[n % chars.length]).join("");
  }

  // Customer details are never put in a link: a URL ends up in browser history and server logs.
  const WHATSAPP = "https://wa.me/919344288223";

  function whatsappRef(ref) {
    return WHATSAPP + "?text=" + encodeURIComponent("AUTOPAS24 - Quotation Request\nReference: " + ref);
  }

  function details(row) {
    return ["AUTOPAS24 - Quotation Request", "Reference: " + row.ref, "Name: " + row.name, "Phone: " + row.phone,
      "Location: " + row.location, "Project type: " + row.project_type, "Requirement: " + row.scope,
      "Details: " + (row.details || "None")].join("\n");
  }

  function goToLogin() {
    drafts.save([...new FormData(form)].filter(x => x[0] !== "website"));
    window.location.assign("customer-login.html");
  }

  async function restore() {
    let session = null;
    try { session = (await client.auth.getSession()).data.session; } catch (_) {}
    if (!session) return; // a draft is only shown after sign-in
    drafts.seen(session.user.id);
    const draft = drafts.restore(session.user.id);
    if (draft.expired) tell(EXPIRED_TEXT);
    if (!draft.fields) return;
    restoredAt = draft.at;
    draft.fields.forEach(([name, value]) => {
      form.querySelectorAll('[name="' + name + '"]').forEach(n => {
        if (n.type === "checkbox") { if (n.value === value) n.checked = true; } else n.value = value;
      });
    });
  }

  // Back/forward cache can bring a filled form back after logout.
  window.addEventListener("pageshow", async (event) => {
    if (!event.persisted) return;
    let session = null;
    try { session = (await client.auth.getSession()).data.session; } catch (_) {}
    if (!session) form.reset();
    else restore();
  });

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (button.disabled) return;
    error.classList.add("d-none");
    notice.classList.add("d-none");
    if (restoredAt !== null && drafts.isExpired(restoredAt)) {
      restoredAt = null;
      drafts.clear();
      form.reset();
      tell(EXPIRED_TEXT);
      return;
    }
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const data = new FormData(form);
    if (data.get("website")) return; // honeypot
    button.disabled = true;
    const endedBefore = ended;
    let result;
    try { result = await client.auth.getSession(); } catch (e) { result = { data: {}, error: e }; }
    const session = result.data.session;
    if (!session) {
      button.disabled = false;
      if (ended !== endedBefore) return; // the session expired just now: nothing is kept
      if (result.error) {
        error.textContent = "We could not check your sign-in. Your details are still here, so please try again.";
        error.classList.remove("d-none");
        return;
      }
      goToLogin();
      return;
    }
    const get = k => (data.get(k) || "").trim() || null;
    const row = {
      name: get("name"), phone: get("phone"), email: get("email"), location: get("location"),
      project_type: get("gateType"), scope: get("scope"), width: get("width"), height: get("height"),
      weight: get("weight"), motor: get("motor"), budget: get("budget"),
      features: data.getAll("features").join(", ") || null, details: get("details")
    };
    row.user_id = session.user.id;
    const ref = row.ref = await refFor(JSON.stringify(row));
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
      if (res.status === 401) {
        button.disabled = false;
        button.textContent = label;
        drafts.end();
        try { await client.auth.signOut({ scope: "local" }); } catch (_) {}
        return;
      }
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        const alreadySaved = res.status === 409 && payload.code === "23505";
        if (!alreadySaved) throw new Error("http_" + res.status);
      }
      last = null;
      restoredAt = null;
      drafts.clear();
      form.classList.add("d-none");
      done.querySelector("strong").textContent = ref;
      done.querySelector("a").href = whatsappRef(ref);
      done.classList.remove("d-none");
      done.scrollIntoView({ block: "center" });
    } catch (e) {
      const timedOut = e && e.name === "AbortError";
      error.textContent = timedOut
        ? "The server did not respond within 20 seconds. Your details are still here, so please try again, or "
        : "We could not save your request. Your details are still here, so please try again, or ";
      const link = document.createElement("a");
      link.href = WHATSAPP;
      link.addEventListener("click", () => {
        if (navigator.clipboard) navigator.clipboard.writeText(details(row)).catch(() => {});
      });
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "copy your details and open WhatsApp, then paste them into the chat.";
      error.appendChild(link);
      error.classList.remove("d-none");
      button.disabled = false;
      button.textContent = label;
    } finally {
      clearTimeout(timeoutId);
    }
  });

  form.dataset.ready = "true";
  button.disabled = false;
  restore();
})();
