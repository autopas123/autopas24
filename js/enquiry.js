(function () {
  "use strict";
  const form = document.getElementById("quoteForm");
  if (!form) return;
  const button = form.querySelector("[type=submit]");
  const error = document.getElementById("quoteError");
  const done = document.getElementById("quoteDone");
  const label = button.textContent;
  let ref = null; // kept across retries so one enquiry is never saved twice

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

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (button.disabled) return;
    error.classList.add("d-none");
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const data = new FormData(form);
    if (data.get("website")) return; // honeypot
    const get = k => (data.get(k) || "").trim() || null;
    ref = ref || newRef();
    const row = {
      ref, name: get("name"), phone: get("phone"), email: get("email"), location: get("location"),
      project_type: get("gateType"), scope: get("scope"), width: get("width"), height: get("height"),
      weight: get("weight"), motor: get("motor"), budget: get("budget"),
      features: data.getAll("features").join(", ") || null, details: get("details")
    };
    button.disabled = true;
    button.textContent = "Sending...";
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(AP_DB.url + "/rest/v1/enquiries", {
        method: "POST",
        headers: { apikey: AP_DB.key, Authorization: "Bearer " + AP_DB.key, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify(row),
        signal: controller.signal
      });
      if (res.ok) {
        const verify = await fetch(AP_DB.url + "/rest/v1/enquiries?select=ref&ref=eq." + encodeURIComponent(ref) + "&limit=1", {
          headers: { apikey: AP_DB.key, Authorization: "Bearer " + AP_DB.key },
          signal: controller.signal
        });
        if (!verify.ok) throw new Error("verification_failed");
        const saved = await verify.json();
        if (!saved.length) throw new Error("verification_failed");
      } else if (res.status === 409) {
        const verify = await fetch(AP_DB.url + "/rest/v1/enquiries?select=ref&ref=eq." + encodeURIComponent(ref) + "&limit=1", {
          headers: { apikey: AP_DB.key, Authorization: "Bearer " + AP_DB.key },
          signal: controller.signal
        });
        if (!verify.ok) throw new Error("409");
        const saved = await verify.json();
        if (!saved.length) throw new Error("409");
      } else {
        let detail = "";
        try {
          const payload = await res.json();
          detail = payload.message || payload.error_description || payload.error || "";
        } catch (_) {}
        throw new Error(detail ? "http_" + res.status + "_" + detail : "http_" + res.status);
      }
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
