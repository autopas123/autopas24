(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const cfg = window.AP_DB;

  const message = (text, error, targetId = "auth-message") => {
    const node = $(targetId);
    if (!node) return;
    node.textContent = text || "";
    node.classList.toggle("show", !!text);
    node.classList.toggle("error", !!error);
  };

  if (!cfg || !cfg.url || !cfg.key || !window.supabase) {
    message("Customer portal configuration is unavailable. Please contact AUTOPAS24 support.", true);
    return;
  }

  const client = window.supabase.createClient(cfg.url, cfg.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const baseUrl = window.location.origin;

  document.querySelectorAll("[data-toggle-password]").forEach((button) => {
    button.addEventListener("click", () => {
      const field = $(button.dataset.togglePassword);
      if (!field) return;
      const reveal = field.type === "password";
      field.type = reveal ? "text" : "password";
      button.innerHTML = reveal ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
      button.setAttribute("aria-label", reveal ? "Hide password" : "Show password");
    });
  });

  function mapAuthError(err, fallback) {
    const msg = (err && err.message ? err.message : "").toLowerCase();
    if (msg.includes("invalid login credentials")) return "Email or password is incorrect.";
    if (msg.includes("email not confirmed")) return "Please confirm your email address before signing in.";
    if (msg.includes("already registered")) return "An account with this email is already registered.";
    if (msg.includes("rate limit")) return "Too many attempts. Please wait a few minutes and try again.";
    return fallback;
  }

  let cachedSessionPromise = null;
  function getVerifiedSession() {
    if (!cachedSessionPromise) {
      cachedSessionPromise = (async () => {
        const [{ data: userData, error: userErr }, { data: sessionData }] = await Promise.all([
          client.auth.getUser(),
          client.auth.getSession()
        ]);
        if (userErr || !userData?.user || !sessionData?.session) {
          window.location.replace("customer-login.html");
          return null;
        }
        return { user: userData.user, session: sessionData.session };
      })();
    }
    return cachedSessionPromise;
  }

  async function apiFetch(path, token, options = {}) {
    return fetch(path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
        ...(options.headers || {})
      }
    });
  }

  function makeEl(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }

  // ---- Login ----
  const loginForm = $("login-form");
  if (loginForm) loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    message("");
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: $("email").value.trim(),
        password: $("password").value
      });
      if (error) throw error;
      if (!data.user) throw new Error("login_failed");
      window.location.assign("customer-dashboard.html");
    } catch (err) {
      message(mapAuthError(err, "Unable to sign in. Please check your details and try again."), true);
    } finally {
      button.disabled = false;
    }
  });

  // ---- Register ----
  const registerForm = $("register-form");
  if (registerForm) registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    message("");
    const button = registerForm.querySelector('button[type="submit"]');
    const fullName = $("full-name").value.trim();
    const phone = $("phone").value.trim();
    const email = $("email").value.trim();
    const password = $("password").value;
    if (fullName.length < 2 || password.length < 8) {
      message("Enter your full name and a password with at least 8 characters.", true);
      return;
    }
    button.disabled = true;
    try {
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName, phone },
          emailRedirectTo: baseUrl + "/customer-login.html"
        }
      });
      if (error) throw error;
      if (data.session) window.location.assign("customer-dashboard.html");
      else message("Registration received. Check your email to confirm your account, then sign in.");
      registerForm.reset();
    } catch (err) {
      message(mapAuthError(err, "Registration failed. Please try again."), true);
    } finally {
      button.disabled = false;
    }
  });

  // ---- Forgot password ----
  const forgotForm = $("forgot-form");
  if (forgotForm) forgotForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    message("");
    const button = forgotForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { error } = await client.auth.resetPasswordForEmail($("email").value.trim(), {
        redirectTo: baseUrl + "/customer-reset-password.html"
      });
      if (error) throw error;
      message("If an account exists for that email, a password recovery link will be sent.");
    } catch (err) {
      message(mapAuthError(err, "Unable to send the recovery email. Please try again."), true);
    } finally {
      button.disabled = false;
    }
  });

  // ---- Reset password ----
  const resetForm = $("reset-form");
  if (resetForm) resetForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    message("");
    const password = $("password").value;
    if (password.length < 8 || password !== $("confirm-password").value) {
      message("Passwords must match and contain at least 8 characters.", true);
      return;
    }
    const button = resetForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { data } = await client.auth.getSession();
      if (!data.session) throw new Error("Recovery session is missing or expired. Request a new password reset link.");
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      message("Password updated successfully. Redirecting to sign in…");
      await client.auth.signOut();
      setTimeout(() => window.location.assign("customer-login.html"), 1200);
    } catch (err) {
      message(err.message || "Could not update password.", true);
    } finally {
      button.disabled = false;
    }
  });

  // ---- Dashboard ----
  const profileForm = $("profile-form");
  const quoteList = $("quote-list");
  const enquiryList = $("enquiry-list");
  const deviceList = $("device-list");
  const deviceForm = $("device-form");
  const deviceSelect = $("ticket-device");
  const ticketList = $("ticket-list");
  const ticketForm = $("ticket-form");
  const exportBtn = $("export-data-btn");

  const dashboardSnapshot = {
    exported_at: null,
    profile: null,
    quotes: [],
    enquiries: [],
    devices: [],
    support_tickets: []
  };

  function renderEnquiries(rows) {
    const quotes = rows.filter((r) => r.project_type !== "Contact message");
    const enquiries = rows.filter((r) => r.project_type === "Contact message");
    dashboardSnapshot.quotes = quotes;
    dashboardSnapshot.enquiries = enquiries;

    if (quoteList) {
      quoteList.textContent = "";
      if (!quotes.length) {
        quoteList.appendChild(makeEl("p", "No quote requests yet.", "muted-sm"));
      } else {
        quotes.forEach((row) => {
          const item = makeEl("div", "", "list-item");
          const top = makeEl("div", "", "list-item-head");
          top.appendChild(makeEl("strong", row.ref));
          top.appendChild(makeEl("span", row.status || "new", "status-pill"));
          item.appendChild(top);
          item.appendChild(makeEl("div", [
            new Date(row.created_at).toLocaleDateString("en-IN"),
            row.project_type,
            row.scope
          ].filter(Boolean).join(" · "), "list-item-meta"));
          quoteList.appendChild(item);
        });
      }
    }

    if (enquiryList) {
      enquiryList.textContent = "";
      if (!enquiries.length) {
        enquiryList.appendChild(makeEl("p", "No contact enquiries yet.", "muted-sm"));
      } else {
        enquiries.forEach((row) => {
          const item = makeEl("div", "", "list-item");
          const top = makeEl("div", "", "list-item-head");
          top.appendChild(makeEl("strong", row.ref));
          top.appendChild(makeEl("span", row.status || "new", "status-pill"));
          item.appendChild(top);
          item.appendChild(makeEl("div", new Date(row.created_at).toLocaleDateString("en-IN"), "list-item-meta"));
          if (row.details) item.appendChild(makeEl("div", row.details.slice(0, 180), "list-item-body"));
          enquiryList.appendChild(item);
        });
      }
    }
  }

  function renderDevices(devices, auth) {
    dashboardSnapshot.devices = devices;
    if (deviceSelect) {
      deviceSelect.textContent = "";
      deviceSelect.appendChild(new Option("No specific controller", ""));
      devices.forEach((d) => {
        deviceSelect.appendChild(new Option(`${d.name} (${d.serial_number})`, d.id));
      });
    }
    if (!deviceList) return;
    deviceList.textContent = "";
    if (!devices.length) {
      deviceList.appendChild(makeEl("p", "No controllers registered yet.", "muted-sm"));
      return;
    }
    devices.forEach((d) => {
      const item = makeEl("div", "", "list-item");
      const top = makeEl("div", "", "list-item-head");
      top.appendChild(makeEl("strong", d.name));
      top.appendChild(makeEl("span", d.status.replace(/_/g, " "), "status-pill"));
      item.appendChild(top);
      item.appendChild(makeEl("div", `${d.model} · Serial: ${d.serial_number} · ${d.gate_type}`, "list-item-meta"));
      if (d.last_seen_at) {
        item.appendChild(makeEl("div", "Last seen: " + new Date(d.last_seen_at).toLocaleString("en-IN"), "list-item-meta"));
      }
      const actions = makeEl("div", "", "item-actions");
      const statusBtn = makeEl("button", "Check status", "mini-btn");
      statusBtn.type = "button";
      statusBtn.addEventListener("click", async () => {
        message("Checking live controller status...", false, "device-message");
        try {
          const res = await apiFetch("/api/device-command", auth.session.access_token, {
            method: "POST",
            body: JSON.stringify({ device_id: d.id, command: "status", confirm_safety: false })
          });
          const data = await res.json().catch(() => ({}));
          message(data.message || "Could not check device status.", !res.ok, "device-message");
        } catch (_) {
          message("Could not reach the backend API.", true, "device-message");
        }
      });
      const removeBtn = makeEl("button", "Remove", "mini-btn danger");
      removeBtn.type = "button";
      removeBtn.addEventListener("click", async () => {
        if (!window.confirm(`Remove controller "${d.name}" from your account?`)) return;
        try {
          const res = await apiFetch(`/api/devices?id=${encodeURIComponent(d.id)}`, auth.session.access_token, {
            method: "DELETE"
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            message(data.message || "Could not remove device.", true, "device-message");
            return;
          }
          message("Controller removed from your account.", false, "device-message");
          loadDevices(auth);
        } catch (_) {
          message("Could not reach the backend API.", true, "device-message");
        }
      });
      actions.appendChild(statusBtn);
      actions.appendChild(removeBtn);
      item.appendChild(actions);
      deviceList.appendChild(item);
    });
  }

  async function loadDevices(auth) {
    if (!deviceList) return;
    try {
      const res = await apiFetch("/api/devices", auth.session.access_token);
      const data = await res.json().catch(() => ({}));
      if (res.status === 503 && data.error === "migration_required") {
        deviceList.textContent = "";
        deviceList.appendChild(makeEl("p", "Device registration is waiting for the Supabase schema migration (202701020001_platform_tables_rls_audit.sql).", "muted-sm"));
        return;
      }
      if (!res.ok) {
        deviceList.textContent = "";
        deviceList.appendChild(makeEl("p", data.message || "Could not load devices.", "muted-sm"));
        return;
      }
      renderDevices(data.devices || [], auth);
    } catch (_) {
      deviceList.textContent = "";
      deviceList.appendChild(makeEl("p", "Device API is unavailable in this environment.", "muted-sm"));
    }
  }

  function renderTickets(tickets) {
    dashboardSnapshot.support_tickets = tickets;
    if (!ticketList) return;
    ticketList.textContent = "";
    if (!tickets.length) {
      ticketList.appendChild(makeEl("p", "No support requests yet.", "muted-sm"));
      return;
    }
    tickets.forEach((t) => {
      const item = makeEl("div", "", "list-item");
      const top = makeEl("div", "", "list-item-head");
      top.appendChild(makeEl("strong", `${t.ticket_ref} — ${t.subject}`));
      top.appendChild(makeEl("span", t.status.replace(/_/g, " "), "status-pill"));
      item.appendChild(top);
      item.appendChild(makeEl("div", `${t.category} · ${t.priority} · ${new Date(t.created_at).toLocaleDateString("en-IN")}`, "list-item-meta"));
      ticketList.appendChild(item);
    });
  }

  async function loadTickets(auth) {
    if (!ticketList) return;
    try {
      const res = await apiFetch("/api/support", auth.session.access_token);
      const data = await res.json().catch(() => ({}));
      if (res.status === 503 && data.error === "migration_required") {
        ticketList.textContent = "";
        ticketList.appendChild(makeEl("p", "Support tickets are waiting for the Supabase schema migration (202701020001_platform_tables_rls_audit.sql).", "muted-sm"));
        return;
      }
      if (!res.ok) {
        ticketList.textContent = "";
        ticketList.appendChild(makeEl("p", data.message || "Could not load support tickets.", "muted-sm"));
        return;
      }
      renderTickets(data.tickets || []);
    } catch (_) {
      ticketList.textContent = "";
      ticketList.appendChild(makeEl("p", "Support API is unavailable in this environment.", "muted-sm"));
    }
  }

  if (profileForm || quoteList || deviceList || ticketList) {
    (async () => {
      const auth = await getVerifiedSession();
      if (!auth) return;
      const { user } = auth;

      if (profileForm) {
        $("profile-email").value = user.email || "";
        $("customer-name").textContent = user.user_metadata?.full_name || "Customer";
        dashboardSnapshot.profile = { email: user.email || "", id: user.id };
        try {
          const { data, error } = await client.from("customer_profiles")
            .select("full_name, phone").eq("id", user.id).single();
          if (error) throw error;
          $("profile-name").value = data.full_name || "";
          $("profile-phone").value = data.phone || "";
          $("customer-name").textContent = data.full_name || "Customer";
          dashboardSnapshot.profile = { email: user.email || "", full_name: data.full_name || "", phone: data.phone || "" };
        } catch (_) {
          message("Your profile could not be loaded. Refresh the page or contact support.", true);
        }
      }

      if (quoteList || enquiryList) {
        try {
          const { data, error } = await client.from("enquiries")
            .select("ref, created_at, project_type, scope, status, details")
            .eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
          if (error) throw error;
          renderEnquiries(data || []);
        } catch (_) {
          if (quoteList) quoteList.textContent = "Your requests could not be loaded. Refresh the page to try again.";
          if (enquiryList) enquiryList.textContent = "Your enquiries could not be loaded.";
        }
      }

      await Promise.all([loadDevices(auth), loadTickets(auth)]);
    })();
  }

  if (profileForm) profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    message("");
    const auth = await getVerifiedSession();
    if (!auth) return;
    const button = profileForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const full_name = $("profile-name").value.trim();
      const phone = $("profile-phone").value.trim();
      const { error } = await client.from("customer_profiles").update({ full_name, phone }).eq("id", auth.user.id);
      if (error) throw error;
      $("customer-name").textContent = full_name || "Customer";
      dashboardSnapshot.profile = { email: auth.user.email || "", full_name, phone };
      message("Profile saved successfully.");
    } catch (_) {
      message("Could not save your profile. Please try again.", true);
    } finally {
      button.disabled = false;
    }
  });

  if (deviceForm) deviceForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    message("", false, "device-message");
    const auth = await getVerifiedSession();
    if (!auth) return;
    const button = deviceForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const res = await apiFetch("/api/devices", auth.session.access_token, {
        method: "POST",
        body: JSON.stringify({
          name: $("device-name").value.trim(),
          serial_number: $("device-serial").value.trim().toUpperCase(),
          sinric_device_id: $("device-sinric").value.trim() || null,
          gate_type: $("device-gate-type").value,
          safety_interlock_confirmed: $("device-safety").checked
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        message(data.message || "Could not register controller.", true, "device-message");
        return;
      }
      deviceForm.reset();
      message("Controller registered (status: pending verification).", false, "device-message");
      await loadDevices(auth);
    } catch (_) {
      message("Could not reach the backend API.", true, "device-message");
    } finally {
      button.disabled = false;
    }
  });

  if (ticketForm) ticketForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    message("", false, "ticket-message");
    const auth = await getVerifiedSession();
    if (!auth) return;
    const button = ticketForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const res = await apiFetch("/api/support", auth.session.access_token, {
        method: "POST",
        body: JSON.stringify({
          subject: $("ticket-subject").value.trim(),
          category: $("ticket-category").value,
          priority: $("ticket-priority").value,
          device_id: $("ticket-device").value || null,
          message: $("ticket-body").value.trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        message(data.message || "Could not submit support request.", true, "ticket-message");
        return;
      }
      ticketForm.reset();
      message(`Support request submitted (${data.ticket?.ticket_ref || "saved"}).`, false, "ticket-message");
      await loadTickets(auth);
    } catch (_) {
      message("Could not reach the backend API.", true, "ticket-message");
    } finally {
      button.disabled = false;
    }
  });

  if (exportBtn) exportBtn.addEventListener("click", () => {
    dashboardSnapshot.exported_at = new Date().toISOString();
    const blob = new Blob([JSON.stringify(dashboardSnapshot, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "autopas24-account-data.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  });

  const logout = $("logout-btn");
  if (logout) logout.addEventListener("click", async () => {
    logout.disabled = true;
    await client.auth.signOut();
    window.location.replace("customer-login.html");
  });
})();
