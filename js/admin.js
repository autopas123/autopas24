(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const STATUSES = ["new", "contacted", "quoted", "won", "closed"];
  const SIZE = 20;
  let token = sessionStorage.getItem("ap_token");
  let page = 0;

  function say(text) {
    $("message").textContent = text || "";
    $("message").classList.toggle("d-none", !text);
  }
  function show(loggedIn) {
    $("login").classList.toggle("d-none", loggedIn);
    $("panel").classList.toggle("d-none", !loggedIn);
  }
  function el(tag, text, cls) {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function logout(text) {
    if (token) fetch(AP_DB.url + "/auth/v1/logout", { method: "POST", headers: { apikey: AP_DB.key, Authorization: "Bearer " + token } }).catch(() => {});
    token = null;
    sessionStorage.removeItem("ap_token");
    $("list").textContent = "";
    show(false);
    say(text);
  }
  async function api(path, options = {}) {
    const res = await fetch(AP_DB.url + path, {
      ...options,
      headers: { apikey: AP_DB.key, Authorization: "Bearer " + token, "Content-Type": "application/json", ...options.headers }
    });
    if (res.status === 401) { logout("Your session ended. Please log in again."); throw new Error("401"); }
    if (!res.ok) throw new Error(res.status);
    return res;
  }
  async function load() {
    say();
    const q = new URLSearchParams({ select: "*", order: "created_at.desc", limit: SIZE, offset: page * SIZE });
    if ($("filter").value) q.set("status", "eq." + $("filter").value);
    const term = $("search").value.replace(/[^\p{L}\p{N} +-]/gu, "").trim();
    if (term) q.set("or", `(name.ilike."*${term}*",phone.ilike."*${term}*",ref.ilike."*${term}*")`);
    try {
      const res = await api("/rest/v1/enquiries?" + q, { headers: { Prefer: "count=exact" } });
      const rows = await res.json();
      const total = Number((res.headers.get("content-range") || "").split("/")[1]) || rows.length;
      $("list").textContent = "";
      if (!rows.length) $("list").appendChild(el("p", "No enquiries found.", "text-muted"));
      rows.forEach(render);
      $("count").textContent = total + " enquiries";
      $("prev").disabled = page === 0;
      $("next").disabled = (page + 1) * SIZE >= total;
    } catch (e) {
      if (e.message !== "401") say("Could not load enquiries. Please try again.");
    }
  }
  function render(r) {
    const card = el("div", "", "card card-body mb-3");
    card.appendChild(el("h2", r.name, "h6"));
    card.appendChild(el("div", r.ref + " · " + new Date(r.created_at).toLocaleString("en-IN"), "small text-muted"));
    const tel = el("a", r.phone);
    tel.href = "tel:" + r.phone.replace(/[^0-9+]/g, "");
    card.appendChild(tel);
    [["Email", r.email], ["Location", r.location], ["Project", r.project_type + " / " + r.scope],
      ["Width", r.width], ["Height", r.height], ["Weight", r.weight], ["Motor", r.motor],
      ["Budget", r.budget], ["Features", r.features], ["Details", r.details]]
      .filter(x => x[1]).forEach(x => card.appendChild(el("div", x[0] + ": " + x[1], "text-break")));
    const select = el("select", "", "form-select mt-2");
    select.setAttribute("aria-label", "Status");
    STATUSES.forEach(s => select.add(new Option(s, s, false, s === r.status)));
    select.addEventListener("change", async () => {
      try {
        const res = await api("/rest/v1/enquiries?id=eq." + r.id, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: select.value }) });
        if (!(await res.json()).length) throw new Error("none");
        r.status = select.value;
        say("Status saved.");
      } catch (e) {
        select.value = r.status;
        if (e.message !== "401") say("Status was not saved.");
      }
    });
    card.appendChild(select);
    $("list").appendChild(card);
  }

  STATUSES.forEach(s => $("filter").add(new Option(s, s)));
  $("login").addEventListener("submit", async e => {
    e.preventDefault();
    say();
    try {
      const res = await fetch(AP_DB.url + "/auth/v1/token?grant_type=password", {
        method: "POST", headers: { apikey: AP_DB.key, "Content-Type": "application/json" },
        body: JSON.stringify({ email: $("email").value, password: $("password").value })
      });
      if (!res.ok) return say("Email or password is incorrect.");
      token = (await res.json()).access_token;
      sessionStorage.setItem("ap_token", token);
      $("password").value = "";
      show(true);
      load();
    } catch (err) { say("Could not reach the server. Please try again."); }
  });
  $("logout").addEventListener("click", () => logout());
  $("refresh").addEventListener("click", load);
  $("filter").addEventListener("change", () => { page = 0; load(); });
  $("search").addEventListener("change", () => { page = 0; load(); });
  $("prev").addEventListener("click", () => { page--; load(); });
  $("next").addEventListener("click", () => { page++; load(); });
  $("login").dataset.ready = "true";
  $("login").querySelector("button").disabled = false;
  if (token) { show(true); load(); }
})();
