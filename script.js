document.addEventListener('DOMContentLoaded', function () {
  // Modal controls
  const modal = document.getElementById('mainModal');
  const modalContainer = document.getElementById('modalContainer');
  const openModalBtn = document.getElementById('openModalBtn');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const forgotPasswordModal = document.getElementById('forgotPasswordModal');
  const closeForgotBtn = document.getElementById('closeForgotBtn');
  const gotoSignup = document.getElementById('gotoSignup');
  const gotoLogin = document.getElementById('gotoLogin');
  const formLogin = document.getElementById('formLogin');
  const formSignup = document.getElementById('formSignup');

  function openModal() {
    modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    modal.classList.remove('is-open');
    document.body.style.overflow = '';
  }
  function openForgotPassword() {
    forgotPasswordModal.style.display = 'flex';
    document.getElementById('forgotEmail').focus();
  }
  function closeForgotPassword() {
    forgotPasswordModal.style.display = 'none';
  }
  function switchToSignup() {
    formLogin.classList.remove('active');
    formSignup.classList.add('active');
    clearAllErrors();
  }
  function switchToLogin() {
    formSignup.classList.remove('active');
    formLogin.classList.add('active');
    clearAllErrors();
  }
  function clearAllErrors() {
    document.querySelectorAll('.error-message').forEach(el => { el.textContent = ''; el.classList.remove('show'); });
  }

  openModalBtn.addEventListener('click', openModal);
  closeModalBtn.addEventListener('click', closeModal);

  gotoSignup.addEventListener('click', switchToSignup);
  gotoLogin.addEventListener('click', switchToLogin);

  modal.addEventListener('click', function (e) {
    if (e.target === modal) closeModal();
  });

  document.querySelector('.forgot-password').addEventListener('click', function(e) {
    e.preventDefault();
    closeModal();
    openForgotPassword();
  });
  closeForgotBtn.addEventListener('click', closeForgotPassword);
  forgotPasswordModal.addEventListener('click', function(e) {
    if (e.target === forgotPasswordModal) closeForgotPassword();
  });

  document.querySelectorAll('.toggle-password').forEach(icon => {
    icon.addEventListener('click', () => {
      const input = document.getElementById(icon.dataset.target);
      if (!input) return;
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

  // SUPABASE LOGIC
  const config = {
    supabaseUrl: 'https://eyrqbzqtllcoinskdafl.supabase.co',
    supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5cnFienF0bGxjb2luc2tkYWZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDg1Mjg5NTgsImV4cCI6MjA2NDEwNDk1OH0.ZI8lpb0nb5dhl76WszS6ik9zTEYt916-SxkMYSSSRk0',
    redirectUrl: window.location.origin + '/main.html',
    updatePasswordUrl: window.location.origin + '/update-password.html',
    oauthRedirectUrl: window.location.origin + '/main.html' // Changed for social logins
  };
  
  const supabaseClient = supabase.createClient(config.supabaseUrl, config.supabaseKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true
    }
  });

  // Password strength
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
  
  document.getElementById('signupPassword').addEventListener('input', function(e) {
    const strength = calculatePasswordStrength(e.target.value);
    const bar = document.getElementById('passwordStrengthBar');
    bar.style.width = `${strength * 100}%`;
    if (strength < 0.3) bar.style.backgroundColor = '#e74c3c';
    else if (strength < 0.6) bar.style.backgroundColor = '#f39c12';
    else bar.style.backgroundColor = '#2ecc71';
  });

  // Validation
  const validators = {
    email: function(email) {
      const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      return re.test(email);
    },
    password: function(password) {
      return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password);
    },
    showError: function(elementId, message) {
      const element = document.getElementById(elementId);
      if (element) {
        element.textContent = message;
        element.classList.add('show');
        element.setAttribute('aria-live', 'assertive');
      }
    },
    hideError: function(elementId) {
      const element = document.getElementById(elementId);
      if (element) {
        element.classList.remove('show');
        element.removeAttribute('aria-live');
      }
    }
  };

  // Session manager
  const sessionManager = {
    setSession: function(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); }
      catch (e) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (e) {} }
    },
    getSession: function(key) {
      try {
        const item = localStorage.getItem(key) || sessionStorage.getItem(key);
        return item ? JSON.parse(item) : null;
      } catch (e) { return null; }
    },
    clearSession: function() {
      try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
    }
  };

  // Forgot password
  document.getElementById('sendResetBtn').addEventListener('click', async function() {
    const email = document.getElementById('forgotEmail').value.trim();
    const sendResetBtn = document.getElementById('sendResetBtn');
    const sendResetText = document.getElementById('sendResetText');
    const sendResetSpinner = document.getElementById('sendResetSpinner');
    const successMessage = document.getElementById('reset-success');
    
    if (!validators.email(email)) {
      validators.showError('forgot-email-error', 'Please enter a valid email');
      return;
    }
    
    validators.hideError('forgot-email-error');
    sendResetBtn.disabled = true;
    sendResetText.textContent = 'Sending...';
    sendResetSpinner.style.display = 'inline-block';
    
    try {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: config.updatePasswordUrl
      });
      
      if (error) throw error;
      successMessage.textContent = 'Password reset link has been sent to your email.';
      successMessage.style.display = 'block';
      document.getElementById('forgotEmail').value = '';
    } catch (error) {
      validators.showError('forgot-email-error', error.message || 'Failed to send reset link');
    } finally {
      sendResetBtn.disabled = false;
      sendResetText.textContent = 'Send Reset Link';
      sendResetSpinner.style.display = 'none';
    }
  });

  // Login
  document.getElementById('loginBtn').addEventListener('click', async function() {
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const rememberMe = document.getElementById('rememberMe').checked;
    const loginBtn = document.getElementById('loginBtn');
    const loginText = document.getElementById('loginText');
    const loginSpinner = document.getElementById('loginSpinner');
    
    let isValid = true;
    if (!validators.email(email)) {
      validators.showError('email-error', 'Please enter a valid email'); 
      isValid = false;
    } else { 
      validators.hideError('email-error'); 
    }
    
    if (password.length < 8) {
      validators.showError('password-error', 'Password must be at least 8 characters'); 
      isValid = false;
    } else { 
      validators.hideError('password-error'); 
    }
    
    if (!isValid) return;
    
    loginBtn.disabled = true;
    loginText.textContent = 'Logging in...';
    loginSpinner.style.display = 'inline-block';
    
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
      validators.showError('password-error', errorMsg);
    } finally {
      loginBtn.disabled = false;
      loginText.textContent = 'Login';
      loginSpinner.style.display = 'none';
    }
  });

  // Signup
  document.getElementById('signupBtn').addEventListener('click', async function() {
    const email = document.getElementById('signupEmail').value.trim();
    const password = document.getElementById('signupPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    const signupBtn = document.getElementById('signupBtn');
    const signupText = document.getElementById('signupText');
    const signupSpinner = document.getElementById('signupSpinner');
    
    let isValid = true;
    if (!validators.email(email)) {
      validators.showError('signup-email-error', 'Please enter a valid email'); 
      isValid = false;
    } else { 
      validators.hideError('signup-email-error'); 
    }
    
    if (!validators.password(password)) {
      validators.showError('signup-password-error', 'Password must be at least 8 characters with uppercase, lowercase and number'); 
      isValid = false;
    } else { 
      validators.hideError('signup-password-error'); 
    }
    
    if (password !== confirmPassword) {
      validators.showError('confirm-password-error', 'Passwords do not match'); 
      isValid = false;
    } else { 
      validators.hideError('confirm-password-error'); 
    }
    
    if (!isValid) return;
    
    signupBtn.disabled = true;
    signupText.textContent = 'Creating account...';
    signupSpinner.style.display = 'inline-block';
    
    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { 
          emailRedirectTo: config.oauthRedirectUrl
        }
      });
      
      if (error) throw error;
      
      if (data.user && data.user.identities && data.user.identities.length === 0) {
        throw new Error('User already registered');
      }
      
      alert('Account created! Please check your email to verify your account.');
      switchToLogin();
      document.getElementById('email').value = email;
    } catch (error) {
      const errorMsg = error.message.includes('already registered') 
        ? 'This email is already registered. Please login instead.' 
        : error.message || 'Signup failed. Please try again.';
      validators.showError('signup-email-error', errorMsg);
    } finally {
      signupBtn.disabled = false;
      signupText.textContent = 'Sign Up';
      signupSpinner.style.display = 'none';
    }
  });

  // Social login - UPDATED VERSION
  async function handleSocialLogin(provider) {
    const buttonId = `${provider}SignupBtn`;
    const button = document.getElementById(buttonId);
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
      validators.showError('email-error', `Failed to login with ${provider}: ${error.message}`);
    }
  }
  
  // Add event listeners for social buttons
  document.getElementById('googleSignupBtn')?.addEventListener('click', () => handleSocialLogin('google'));
  document.getElementById('githubSignupBtn')?.addEventListener('click', () => handleSocialLogin('github'));

  // Auth state change - UPDATED VERSION
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
      sessionManager.setSession('autopas24_auth', {
        loggedIn: true,
        user: session.user,
        timestamp: Date.now()
      });
      
      // Redirect to main page after successful auth
      window.location.href = config.redirectUrl;
    } else if (event === 'SIGNED_OUT') {
      sessionManager.clearSession();
    }
  });

  // Auto redirect if already logged in
  const remember = localStorage.getItem('autopas24_remember') === 'true' || 
                  sessionStorage.getItem('autopas24_remember') === 'true';
  
  if (remember) {
    const session = sessionManager.getSession('autopas24_auth');
    if (session && session.loggedIn) {
      window.location.href = config.redirectUrl;
    }
  }
});
