document.addEventListener('DOMContentLoaded', function () {
  // ======================
  // 1. DOM ELEMENT HANDLING
  // ======================
  const getElement = (id) => {
    const el = document.getElementById(id);
    if (!el) console.warn(`Element #${id} not found`);
    return el;
  };

  // Main modal elements
  const modal = getElement('mainModal');
  const openModalBtn = getElement('openModalBtn');
  const closeModalBtn = getElement('closeModalBtn');
  const modalContainer = getElement('modalContainer');

  // Form elements
  const formLogin = getElement('formLogin');
  const formSignup = getElement('formSignup');
  const gotoSignup = getElement('gotoSignup');
  const gotoLogin = getElement('gotoLogin');

  // Forgot password elements
  const forgotPasswordModal = getElement('forgotPasswordModal');
  const closeForgotBtn = getElement('closeForgotBtn');
  const forgotPasswordLink = document.querySelector('.forgot-password');

  // Input elements
  const emailInput = getElement('email');
  const passwordInput = getElement('password');
  const signupEmailInput = getElement('signupEmail');
  const signupPasswordInput = getElement('signupPassword');
  const confirmPasswordInput = getElement('confirmPassword');
  const forgotEmailInput = getElement('forgotEmail');

  // Button elements
  const loginBtn = getElement('loginBtn');
  const signupBtn = getElement('signupBtn');
  const sendResetBtn = getElement('sendResetBtn');
  const googleSignupBtn = getElement('googleSignupBtn');
  const githubSignupBtn = getElement('githubSignupBtn');

  // Error/Success message elements
  const emailError = getElement('email-error');
  const passwordError = getElement('password-error');
  const signupEmailError = getElement('signup-email-error');
  const signupPasswordError = getElement('signup-password-error');
  const confirmPasswordError = getElement('confirm-password-error');
  const forgotEmailError = getElement('forgot-email-error');
  const resetSuccess = getElement('reset-success');

  // ======================
  // 2. MODAL CONTROLS
  // ======================
  function openModal() {
    if (modal) {
      modal.classList.add('is-open');
      document.body.style.overflow = 'hidden';
    }
  }

  function closeModal() {
    if (modal) {
      modal.classList.remove('is-open');
      document.body.style.overflow = '';
    }
  }

  function openForgotPassword() {
    if (forgotPasswordModal) {
      forgotPasswordModal.style.display = 'flex';
      if (forgotEmailInput) forgotEmailInput.focus();
    }
  }

  function closeForgotPassword() {
    if (forgotPasswordModal) forgotPasswordModal.style.display = 'none';
  }

  function switchToSignup() {
    if (formLogin && formSignup) {
      formLogin.classList.remove('active');
      formSignup.classList.add('active');
      clearAllErrors();
    }
  }

  function switchToLogin() {
    if (formLogin && formSignup) {
      formSignup.classList.remove('active');
      formLogin.classList.add('active');
      clearAllErrors();
    }
  }

  function clearAllErrors() {
    document.querySelectorAll('.error-message').forEach(el => {
      el.textContent = '';
      el.classList.remove('show');
    });
  }

  // ======================
  // 3. EVENT LISTENERS
  // ======================
  function safeAddListener(element, event, handler) {
    if (element) element.addEventListener(event, handler);
  }

  // Modal controls
  safeAddListener(openModalBtn, 'click', openModal);
  safeAddListener(closeModalBtn, 'click', closeModal);
  safeAddListener(modal, 'click', (e) => e.target === modal && closeModal());

  // Form switching
  safeAddListener(gotoSignup, 'click', switchToSignup);
  safeAddListener(gotoLogin, 'click', switchToLogin);

  // Forgot password
  safeAddListener(forgotPasswordLink, 'click', (e) => {
    e.preventDefault();
    closeModal();
    openForgotPassword();
  });
  safeAddListener(closeForgotBtn, 'click', closeForgotPassword);
  safeAddListener(forgotPasswordModal, 'click', (e) => e.target === forgotPasswordModal && closeForgotPassword());

  // Password visibility toggle
  document.querySelectorAll('.toggle-password').forEach(icon => {
    safeAddListener(icon, 'click', () => {
      const inputId = icon.dataset.target;
      if (!inputId) return;
      
      const input = getElement(inputId);
      if (!input || (input.type !== 'password' && input.type !== 'text')) return;

      if (input.type === 'password') {
        input.type = 'text';
        icon.classList.replace('fa-eye', 'fa-eye-slash');
      } else {
        input.type = 'password';
        icon.classList.replace('fa-eye-slash', 'fa-eye');
      }
      input.focus();
    });
  });

  // ======================
  // 4. SUPABASE CONFIGURATION
  // ======================
  const config = {
    supabaseUrl: 'https://eyrqbzqtllcoinskdafl.supabase.co',
    supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5cnFienF0bGxjb2luc2tkYWZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDg1Mjg5NTgsImV4cCI6MjA2NDEwNDk1OH0.ZI8lpb0nb5dhl76WszS6ik9zTEYt916-SxkMYSSSRk0',
    redirectUrl: window.location.origin + '/main.html',
    updatePasswordUrl: window.location.origin + '/update-password.html',
    oauthRedirectUrl: window.location.origin + '/main.html'
  };

  const supabaseClient = supabase.createClient(config.supabaseUrl, config.supabaseKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true
    }
  });

  // ======================
  // 5. UTILITY FUNCTIONS
  // ======================
  // Password strength meter
  function calculatePasswordStrength(password) {
    let strength = 0;
    if (password.length >= 8) strength += 1;
    if (password.length >= 12) strength += 1;
    if (/[A-Z]/.test(password)) strength += 1;
    if (/[a-z]/.test(password)) strength += 1;
    if (/[0-9]/.test(password)) strength += 1;
    if (/[^A-Za-z0-9]/.test(password)) strength += 1;
    return Math.min(strength, 5) / 5;
  }

  // Validation helpers
  const validators = {
    email: (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    password: (password) => /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password),
    showError: (element, message) => {
      if (element) {
        element.textContent = message;
        element.classList.add('show');
        element.setAttribute('aria-live', 'assertive');
        setTimeout(() => element.classList.remove('show'), 5000);
      }
    },
    hideError: (element) => {
      if (element) {
        element.classList.remove('show');
        element.removeAttribute('aria-live');
      }
    }
  };

  // Session management
  const sessionManager = {
    setSession: (key, value) => {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
        try {
          sessionStorage.setItem(key, JSON.stringify(value));
        } catch (e) {}
      }
    },
    getSession: (key) => {
      try {
        const item = localStorage.getItem(key) || sessionStorage.getItem(key);
        return item ? JSON.parse(item) : null;
      } catch (e) {
        return null;
      }
    },
    clearSession: () => {
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch (e) {}
    }
  };

  // ======================
  // 6. AUTHENTICATION FLOWS
  // ======================
  // Password strength indicator
  safeAddListener(signupPasswordInput, 'input', function(e) {
    const strength = calculatePasswordStrength(e.target.value);
    const bar = getElement('passwordStrengthBar');
    if (!bar) return;
    
    bar.style.width = `${strength * 100}%`;
    if (strength < 0.3) bar.style.backgroundColor = '#e74c3c';
    else if (strength < 0.6) bar.style.backgroundColor = '#f39c12';
    else bar.style.backgroundColor = '#2ecc71';
  });

  // Forgot password flow
  safeAddListener(sendResetBtn, 'click', async function() {
    if (!forgotEmailInput || !sendResetBtn || !resetSuccess) return;
    
    const email = forgotEmailInput.value.trim();
    const sendResetText = getElement('sendResetText');
    const sendResetSpinner = getElement('sendResetSpinner');

    if (!validators.email(email)) {
      validators.showError(forgotEmailError, 'Please enter a valid email');
      return;
    }

    validators.hideError(forgotEmailError);
    sendResetBtn.disabled = true;
    if (sendResetText) sendResetText.textContent = 'Sending...';
    if (sendResetSpinner) sendResetSpinner.style.display = 'inline-block';

    try {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: config.updatePasswordUrl
      });

      if (error) throw error;
      
      resetSuccess.textContent = 'Password reset link has been sent to your email.';
      resetSuccess.style.display = 'block';
      forgotEmailInput.value = '';
    } catch (error) {
      validators.showError(forgotEmailError, error.message || 'Failed to send reset link');
    } finally {
      sendResetBtn.disabled = false;
      if (sendResetText) sendResetText.textContent = 'Send Reset Link';
      if (sendResetSpinner) sendResetSpinner.style.display = 'none';
    }
  });

  // Login flow
  safeAddListener(loginBtn, 'click', async function() {
    if (!emailInput || !passwordInput || !loginBtn) return;
    
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const rememberMe = getElement('rememberMe')?.checked;
    const loginText = getElement('loginText');
    const loginSpinner = getElement('loginSpinner');

    let isValid = true;
    if (!validators.email(email)) {
      validators.showError(emailError, 'Please enter a valid email');
      isValid = false;
    } else {
      validators.hideError(emailError);
    }

    if (password.length < 8) {
      validators.showError(passwordError, 'Password must be at least 8 characters');
      isValid = false;
    } else {
      validators.hideError(passwordError);
    }

    if (!isValid) return;

    loginBtn.disabled = true;
    if (loginText) loginText.textContent = 'Logging in...';
    if (loginSpinner) loginSpinner.style.display = 'inline-block';

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;

      if (rememberMe) {
        localStorage.setItem('autopas24_remember', 'true');
      } else {
        sessionStorage.setItem('autopas24_remember', 'false');
      }

      sessionManager.setSession('autopas24_auth', {
        loggedIn: true,
        user: data.user,
        timestamp: Date.now()
      });

      window.location.href = config.redirectUrl;
    } catch (error) {
      const errorMsg = error.message.includes('Invalid login credentials') 
        ? 'Invalid email or password' 
        : error.message || 'Login failed. Please try again.';
      validators.showError(passwordError, errorMsg);
    } finally {
      loginBtn.disabled = false;
      if (loginText) loginText.textContent = 'Login';
      if (loginSpinner) loginSpinner.style.display = 'none';
    }
  });

  // Signup flow
  safeAddListener(signupBtn, 'click', async function() {
    if (!signupEmailInput || !signupPasswordInput || !confirmPasswordInput || !signupBtn) return;
    
    const email = signupEmailInput.value.trim();
    const password = signupPasswordInput.value;
    const confirmPassword = confirmPasswordInput.value;
    const signupText = getElement('signupText');
    const signupSpinner = getElement('signupSpinner');

    let isValid = true;
    if (!validators.email(email)) {
      validators.showError(signupEmailError, 'Please enter a valid email');
      isValid = false;
    } else {
      validators.hideError(signupEmailError);
    }

    if (!validators.password(password)) {
      validators.showError(signupPasswordError, 'Password must be at least 8 characters with uppercase, lowercase and number');
      isValid = false;
    } else {
      validators.hideError(signupPasswordError);
    }

    if (password !== confirmPassword) {
      validators.showError(confirmPasswordError, 'Passwords do not match');
      isValid = false;
    } else {
      validators.hideError(confirmPasswordError);
    }

    if (!isValid) return;

    signupBtn.disabled = true;
    if (signupText) signupText.textContent = 'Creating account...';
    if (signupSpinner) signupSpinner.style.display = 'inline-block';

    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { 
          emailRedirectTo: config.oauthRedirectUrl
        }
      });

      if (error) throw error;
      if (!data.user) throw new Error("Signup failed. Please check your email.");

      if (data.user.identities && data.user.identities.length === 0) {
        throw new Error('User already registered');
      }

      alert('Account created! Please check your email to verify your account.');
      switchToLogin();
      if (emailInput) emailInput.value = email;
    } catch (error) {
      const errorMsg = error.message.includes('already registered') 
        ? 'This email is already registered. Please login instead.' 
        : error.message || 'Signup failed. Please try again.';
      validators.showError(signupEmailError, errorMsg);
    } finally {
      signupBtn.disabled = false;
      if (signupText) signupText.textContent = 'Sign Up';
      if (signupSpinner) signupSpinner.style.display = 'none';
    }
  });

  // Social login flows
  async function handleSocialLogin(provider) {
    const buttonId = `${provider}SignupBtn`;
    const button = getElement(buttonId);
    if (!button) return;

    const originalHTML = button.innerHTML;
    button.innerHTML = `<span class="spinner"></span>`;
    button.disabled = true;

    try {
      const { error } = await supabaseClient.auth.signInWithOAuth({
        provider: provider,
        options: { 
          redirectTo: config.redirectUrl,
          queryParams: {
            access_type: 'offline',
            prompt: 'consent'
          }
        }
      });

      if (error) throw error;
    } catch (error) {
      button.innerHTML = originalHTML;
      button.disabled = false;
      
      if (error?.message?.includes("popup")) {
        alert("Popup blocked! Please allow popups for this site or try again.");
      } else {
        validators.showError(emailError, `Failed to login with ${provider}: ${error.message}`);
      }
    }
  }

  safeAddListener(googleSignupBtn, 'click', () => handleSocialLogin('google'));
  safeAddListener(githubSignupBtn, 'click', () => handleSocialLogin('github'));

  // ======================
  // 7. SESSION MANAGEMENT
  // ======================
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && 
        window.location.pathname !== '/main.html') {
      sessionManager.setSession('autopas24_auth', {
        loggedIn: true,
        user: session.user,
        timestamp: Date.now()
      });
      window.location.href = config.redirectUrl;
    } else if (event === 'SIGNED_OUT') {
      sessionManager.clearSession();
    }
  });

  // Initial session check
  async function checkSession() {
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      const remember = localStorage.getItem('autopas24_remember') === 'true' || 
                      sessionStorage.getItem('autopas24_remember') === 'true';

      if (session && remember && window.location.pathname !== '/main.html') {
        window.location.href = config.redirectUrl;
      }
    } catch (error) {
      console.error("Session check failed:", error);
    }
  }

  checkSession();
});
