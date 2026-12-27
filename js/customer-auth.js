(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const cfg = window.AP_DB;
  const message = (text, error) => {
    const node = $("auth-message");
    if (!node) return;
    node.textContent = text || "";
    node.classList.toggle("show", !!text);
    node.classList.toggle("error", !!error);
  };
  if (!cfg || !cfg.url || !cfg.key || !window.supabase || !window.APDraft) {
    message("Customer portal configuration is unavailable. Please contact AUTOPAS24 support.", true);
    return;
  }
  const client = window.supabase.createClient(cfg.url, cfg.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const baseUrl = window.location.origin;
  const drafts = window.APDraft;
  let leaving = false;
  const toLogin = () => {
    if (leaving) return;
    leaving = true;
    window.location.replace("customer-login.html");
  };
  drafts.watch(client, () => {
    // The dashboard shows personal data, so leave it as soon as the session ends.
    if ($("profile-form")) {
      $("profile-form").reset();
      $("quote-list").textContent = "";
      toLogin();
    }
  });
  const afterLogin = (user) => {
    drafts.seen(user.id);
    return drafts.pending() ? "get-a-quote.html" : "customer-dashboard.html";
  };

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

  async function requireSession() {
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) {
      window.location.replace("customer-login.html");
      return null;
    }
    return data.user;
  }

  const loginForm = $("login-form");
  if (loginForm) loginForm.addEventListener("submit", async (event) => {
    event.preventDefault(); message("");
    const button = loginForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: $("email").value.trim(),
        password: $("password").value
      });
      if (error) throw error;
      if (!data.user) throw new Error("Login could not be completed.");
      window.location.assign(afterLogin(data.user));
    } catch (error) {
      message(error.message === "Invalid login credentials"
        ? "Email or password is incorrect."
        : (error.message || "Unable to sign in. Please try again."), true);
    } finally { button.disabled = false; }
  });

  const registerForm = $("register-form");
  if (registerForm) registerForm.addEventListener("submit", async (event) => {
    event.preventDefault(); message("");
    const button = registerForm.querySelector('button[type="submit"]');
    const fullName = $("full-name").value.trim();
    const phone = $("phone").value.trim();
    const email = $("email").value.trim();
    const password = $("password").value;
    if (fullName.length < 2 || password.length < 8) {
      message("Enter your full name and a password with at least 8 characters.", true); return;
    }
    button.disabled = true;
    try {
      const { data, error } = await client.auth.signUp({
        email, password,
        options: {
          data: { full_name: fullName, phone },
          emailRedirectTo: baseUrl + "/customer-login.html"
        }
      });
      if (error) throw error;
      if (data.session) window.location.assign(afterLogin(data.user));
      else message("Registration received. Check your email to confirm your account, then sign in.");
      registerForm.reset();
    } catch (error) { message(error.message || "Registration failed. Please try again.", true); }
    finally { button.disabled = false; }
  });

  const forgotForm = $("forgot-form");
  if (forgotForm) forgotForm.addEventListener("submit", async (event) => {
    event.preventDefault(); message("");
    const button = forgotForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { error } = await client.auth.resetPasswordForEmail($("email").value.trim(), {
        redirectTo: baseUrl + "/customer-reset-password.html"
      });
      if (error) throw error;
      message("If an account exists for that email, a password recovery link will be sent.");
    } catch (error) { message(error.message || "Unable to send the recovery email.", true); }
    finally { button.disabled = false; }
  });

  const resetForm = $("reset-form");
  if (resetForm) resetForm.addEventListener("submit", async (event) => {
    event.preventDefault(); message("");
    const password = $("password").value;
    if (password.length < 8 || password !== $("confirm-password").value) {
      message("Passwords must match and contain at least 8 characters.", true); return;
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
    } catch (error) { message(error.message || "Could not update password.", true); }
    finally { button.disabled = false; }
  });

  async function loadQuotes(user) {
    const list = $("quote-list");
    const { data, error } = await client.from("enquiries")
      .select("ref, created_at, status, project_type")
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(50);
    if (error) { list.textContent = "Your quotations could not be loaded. Refresh the page to try again."; return; }
    list.textContent = data.length ? "" : "No quotations yet.";
    data.forEach((q) => {
      const row = document.createElement("p");
      row.textContent = [q.ref, q.project_type, new Date(q.created_at).toLocaleDateString("en-IN"), "Status: " + q.status].join(" · ");
      list.appendChild(row);
    });
  }

  const profileForm = $("profile-form");
  if (profileForm) (async () => {
    const user = await requireSession();
    if (!user) return;
    $("profile-email").value = user.email || "";
    $("customer-name").textContent = user.user_metadata?.full_name || "Customer";
    loadQuotes(user);
    try {
      const { data, error } = await client.from("customer_profiles")
        .select("full_name, phone").eq("id", user.id).single();
      if (error) throw error;
      $("profile-name").value = data.full_name || "";
      $("profile-phone").value = data.phone || "";
      $("customer-name").textContent = data.full_name || "Customer";
    } catch (error) {
      message("Your profile could not be loaded. Refresh the page or contact support.", true);
    }
  })();

  if (profileForm) profileForm.addEventListener("submit", async (event) => {
    event.preventDefault(); message("");
    const user = await requireSession();
    if (!user) return;
    const button = profileForm.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const { error } = await client.from("customer_profiles").update({
        full_name: $("profile-name").value.trim(),
        phone: $("profile-phone").value.trim()
      }).eq("id", user.id);
      if (error) throw error;
      $("customer-name").textContent = $("profile-name").value.trim() || "Customer";
      message("Profile saved successfully.");
    } catch (error) { message(error.message || "Could not save your profile.", true); }
    finally { button.disabled = false; }
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted && $("profile-form")) requireSession();
  });

  const logout = $("logout-btn");
  if (logout) logout.addEventListener("click", async () => {
    logout.disabled = true;
    let failed = true;
    try { failed = !!(await client.auth.signOut()).error; } catch (_) {}
    // If the server cannot be reached, still remove the sign-in from this browser.
    if (failed) { try { localStorage.removeItem(client.auth.storageKey); } catch (_) {} }
    drafts.end();
    toLogin();
  });

  // Forms stay switched off in the HTML until their handlers above are attached.
  document.querySelectorAll("form").forEach((form) => {
    form.dataset.ready = "true";
    form.querySelector('button[type="submit"]').disabled = false;
  });
})();
