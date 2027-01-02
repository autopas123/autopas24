(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const STATUSES = ["new", "contacted", "quoted", "won", "closed"];
  const SIZE = 20;
  let page = 0;

  const client = window.supabase && window.AP_DB
    ? window.supabase.createClient(AP_DB.url, AP_DB.key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      })
    : null;

  function say(text, isError = false) {
    const node = $("message");
    node.textContent = text || "";
    node.classList.toggle("d-none", !text);
    node.classList.toggle("alert-danger", isError);
    node.classList.toggle("alert-warning", !isError);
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
  async function getToken() {
    if (!client) return null;
    const { data } = await client.auth.getSession();
    return data?.session?.access_token || null;
  }
  async function logout(text) {
    if (client) await client.auth.signOut().catch(() => {});
    $("list").textContent = "";
    show(false);
    say(text);
  }
  async function api(path, options = {}) {
    const token = await getToken();
    if (!token) { await logout("Your session ended. Please log in again."); throw new Error("401"); }
    const res = await fetch(AP_DB.url + path, {
      ...options,
      headers: { apikey: AP_DB.key, Authorization: "Bearer " + token, "Content-Type": "application/json", ...options.headers }
    });
    if (res.status === 401) { await logout("Your session ended. Please log in again."); throw new Error("401"); }
    if (!res.ok) throw new Error(String(res.status));
    return res;
  }
  async function load() {
    say();
    const q = new URLSearchParams({ select: "*", order: "created_at.desc", limit: SIZE, offset: page * SIZE });
    if ($("filter").value) q.set("status", "eq." + $("filter").value);
    const kind = $("kindFilter") ? $("kindFilter").value : "";
    if (kind === "contact") q.set("project_type", "eq.Contact message");
    if (kind === "quotes") q.set("project_type", "neq.Contact message");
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
      if (e.message === "403") {
        say("Your account is not authorized to access admin enquiries.", true);
      } else if (e.message !== "401") {
        say("Could not load enquiries. Please try again.", true);
      }
    }
  }
  function render(r) {
    const card = el("div", "", "card card-body mb-3");
    card.appendChild(el("h2", r.name || "Unnamed", "h6"));
    card.appendChild(el("div", (r.ref || "-") + " · " + new Date(r.created_at).toLocaleString("en-IN"), "small text-muted"));
    if (r.phone) {
      const tel = el("a", r.phone);
      tel.href = "tel:" + String(r.phone).replace(/[^0-9+]/g, "");
      card.appendChild(tel);
    }
    [["Email", r.email], ["Location", r.location], ["Project", (r.project_type || "") + " / " + (r.scope || "")],
      ["Width", r.width], ["Height", r.height], ["Weight", r.weight], ["Motor", r.motor],
      ["Budget", r.budget], ["Features", r.features], ["Details", r.details]]
      .filter(x => x[1]).forEach(x => card.appendChild(el("div", x[0] + ": " + x[1], "text-break")));
    const select = el("select", "", "form-select mt-2");
    select.setAttribute("aria-label", "Status");
    STATUSES.forEach(s => select.add(new Option(s, s, false, s === r.status)));
    select.addEventListener("change", async () => {
      try {
        const res = await api("/rest/v1/enquiries?id=eq." + r.id, {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ status: select.value })
        });
        if (!(await res.json()).length) throw new Error("none");
        r.status = select.value;
        say("Status saved.");
      } catch (e) {
        select.value = r.status;
        if (e.message !== "401") say("Status was not saved.", true);
      }
    });
    card.appendChild(select);
    $("list").appendChild(card);
  }

  if (!client) {
    say("Admin configuration is unavailable.", true);
    return;
  }

  STATUSES.forEach(s => $("filter").add(new Option(s, s)));
  $("login").addEventListener("submit", async e => {
    e.preventDefault();
    say();
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: $("email").value.trim(),
        password: $("password").value
      });
      if (error || !data?.session) return say("Email or password is incorrect.", true);
      $("password").value = "";
      show(true);
      load();
    } catch (_) {
      say("Could not reach the server. Please try again.", true);
    }
  });
  $("logout").addEventListener("click", () => logout());
  $("refresh").addEventListener("click", load);
  $("filter").addEventListener("change", () => { page = 0; load(); });
  if ($("kindFilter")) $("kindFilter").addEventListener("change", () => { page = 0; load(); });
  $("search").addEventListener("change", () => { page = 0; load(); });
  $("prev").addEventListener("click", () => { page--; load(); });
  $("next").addEventListener("click", () => { page++; load(); });

  client.auth.getSession().then(({ data }) => {
    if (data?.session) { show(true); load(); }
  });
})();
