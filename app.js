// Configuration with proper redirect URIs
const config = {
  supabaseUrl: 'https://eyrqbzqtllcoinskdafl.supabase.co',
  supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5cnFienF0bGxjb2luc2tkYWZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDg1Mjg5NTgsImV4cCI6MjA2NDEwNDk1OH0.ZI8lpb0nb5dhl76WszS6ik9zTEYt916-SxkMYSSSRk0',
  redirectUrl: window.location.origin + '/main.html',
  updatePasswordUrl: window.location.origin + '/update-password.html',
  oauthRedirectUrl: window.location.origin
};

// Initialize Supabase client
const supabaseClient = supabase.createClient(config.supabaseUrl, config.supabaseKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    storage: {
      getItem: (key) => sessionManager.getSession(key),
      setItem: (key, value) => sessionManager.setSession(key, value),
      removeItem: (key) => sessionManager.clearSession(key)
    }
  }
});

// Session management
const sessionManager = {
  setSession: function(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      try {
        sessionStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
        console.error('Failed to set session:', e);
      }
    }
  },
  getSession: function(key) {
    try {
      const item = localStorage.getItem(key) || sessionStorage.getItem(key);
      return item ? JSON.parse(item) : null;
    } catch (e) {
      console.error('Failed to get session:', e);
      return null;
    }
  },
  clearSession: function() {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch (e) {
      console.error('Failed to clear session:', e);
    }
  }
};

// DOM elements
const elements = {
  modal: document.querySelector('.modal'),
  modalButton: document.querySelector('.modal-button'),
  closeButton: document.querySelector('.close-button'),
  formLogin: document.querySelector('.form-login'),
  formSignup: document.querySelector('.form-signup'),
  forgotPasswordModal: document.getElementById('forgotPasswordModal'),
  emailInput: document.getElementById('email'),
  passwordInput: document.getElementById('password'),
  signupEmailInput: document.getElementById('signupEmail'),
  signupPasswordInput: document.getElementById('signupPassword'),
  confirmPasswordInput: document.getElementById('confirmPassword'),
  forgotEmailInput: document.getElementById('forgotEmail'),
  loginBtn: document.getElementById('loginBtn'),
  signupBtn: document.getElementById('signupBtn'),
  sendResetBtn: document.getElementById('sendResetBtn'),
  googleLoginBtn: document.getElementById('googleLoginBtn'),
  githubLoginBtn: document.getElementById('githubLoginBtn'),
  googleSignupBtn: document.getElementById('googleSignupBtn'),
  githubSignupBtn: document.getElementById('githubSignupBtn')
};

// Password visibility toggle
document.querySelectorAll('.toggle-password').forEach(icon => {
  icon.addEventListener('click', () => {
    const input = document.getElementById(icon.dataset.target);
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

elements.signupPasswordInput.addEventListener('input', function(e) {
  const strength = calculatePasswordStrength(e.target.value);
  const bar = document.getElementById('passwordStrengthBar');
  bar.style.width = `${strength * 100}%`;
  if (strength < 0.3) bar.style.backgroundColor = '#e74c3c';
  else if (strength < 0.6) bar.style.backgroundColor = '#f39c12';
  else bar.style.backgroundColor = '#2ecc71';
});

// Validation helpers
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
      element.style.display = 'block';
      element.setAttribute('aria-live', 'assertive');
    }
  },
  hideError: function(elementId) {
    const element = document.getElementById(elementId);
    if (element) {
      element.style.display = 'none';
      element.removeAttribute('aria-live');
    }
  }
};

// Modal controls
const modalControls = {
  openModal: function() {
    elements.modal.classList.add('is-open');
    document.body.style.overflow = 'hidden';
  },
  closeModal: function() {
    elements.modal.classList.remove('is-open');
    document.body.style.overflow = '';
  },
  switchToSignup: function() {
    elements.formLogin.classList.remove('active');
    elements.formSignup.classList.add('active');
    document.querySelectorAll('.error-message').forEach(el => validators.hideError(el.id));
  },
  switchToLogin: function() {
    elements.formSignup.classList.remove('active');
    elements.formLogin.classList.add('active');
    document.querySelectorAll('.error-message').forEach(el => validators.hideError(el.id));
  },
  openForgotPassword: function() {
    elements.forgotPasswordModal.style.display = 'flex';
    elements.forgotEmailInput.focus();
  },
  closeForgotPassword: function() {
    elements.forgotPasswordModal.style.display = 'none';
    validators.hideError('forgot-email-error');
    document.getElementById('reset-success').style.display = 'none';
  }
};

// Global functions
window.openModal = modalControls.openModal;
window.closeModal = modalControls.closeModal;
window.switchToSignup = modalControls.switchToSignup;
window.switchToLogin = modalControls.switchToLogin;
window.closeForgotPassword = modalControls.closeForgotPassword;

// Event listeners
elements.modalButton.addEventListener('click', modalControls.openModal);
elements.closeButton.addEventListener('click', modalControls.closeModal);
elements.modal.addEventListener('click', function(e) {
  if (e.target === elements.modal) modalControls.closeModal();
});

document.querySelector('.forgot-password').addEventListener('click', function(e) {
  e.preventDefault();
  modalControls.closeModal();
  modalControls.openForgotPassword();
});

// Forgot password handler
elements.sendResetBtn.addEventListener('click', async function() {
  const email = elements.forgotEmailInput.value.trim();
  const sendResetText = document.getElementById('sendResetText');
  const sendResetSpinner = document.getElementById('sendResetSpinner');
  const successMessage = document.getElementById('reset-success');

  if (!validators.email(email)) {
    validators.showError('forgot-email-error', 'Please enter a valid email');
    return;
  }
  validators.hideError('forgot-email-error');

  elements.sendResetBtn.disabled = true;
  sendResetText.textContent = 'Sending...';
  sendResetSpinner.style.display = 'inline-block';

  try {
    const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
      redirectTo: config.updatePasswordUrl
    });
    
    if (error) throw error;
    
    successMessage.textContent = 'Password reset link has been sent to your email.';
    successMessage.style.display = 'block';
    elements.forgotEmailInput.value = '';
  } catch (error) {
    validators.showError('forgot-email-error', error.message || 'Failed to send reset link');
  } finally {
    elements.sendResetBtn.disabled = false;
    sendResetText.textContent = 'Send Reset Link';
    sendResetSpinner.style.display = 'none';
  }
});

// Login handler
elements.loginBtn.addEventListener('click', async function() {
  const email = elements.emailInput.value.trim();
  const password = elements.passwordInput.value;
  const rememberMe = document.getElementById('rememberMe').checked;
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

  elements.loginBtn.disabled = true;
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
    elements.loginBtn.disabled = false;
    loginText.textContent = 'Login';
    loginSpinner.style.display = 'none';
  }
});

// Signup handler
elements.signupBtn.addEventListener('click', async function() {
  const email = elements.signupEmailInput.value.trim();
  const password = elements.signupPasswordInput.value;
  const confirmPassword = elements.confirmPasswordInput.value;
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

  elements.signupBtn.disabled = true;
  signupText.textContent = 'Creating account...';
  signupSpinner.style.display = 'inline-block';

  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: { 
        emailRedirectTo: config.oauthRedirectUrl + '/main.html'
      }
    });
    
    if (error) throw error;
    
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      throw new Error('User already registered');
    }
    
    alert('Account created! Please check your email to verify your account.');
    modalControls.switchToLogin();
    elements.emailInput.value = email;
  } catch (error) {
    const errorMsg = error.message.includes('already registered') 
      ? 'This email is already registered. Please login instead.' 
      : error.message || 'Signup failed. Please try again.';
    validators.showError('signup-email-error', errorMsg);
  } finally {
    elements.signupBtn.disabled = false;
    signupText.textContent = 'Sign Up';
    signupSpinner.style.display = 'none';
  }
});

// Social login handlers
async function handleSocialLogin(provider, isSignup = false) {
  const buttonId = `${provider}${isSignup ? 'Signup' : 'Login'}Btn`;
  const button = document.getElementById(buttonId);
  const originalHTML = button.innerHTML;
  
  button.innerHTML = `<span class="spinner"></span>`;
  button.disabled = true;

  try {
    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: provider,
      options: { 
        redirectTo: config.oauthRedirectUrl,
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
    const errorElement = isSignup ? 'signup-email-error' : 'email-error';
    validators.showError(errorElement, `Failed to login with ${provider}: ${error.message}`);
  }
}

elements.googleLoginBtn.addEventListener('click', () => handleSocialLogin('google'));
elements.githubLoginBtn.addEventListener('click', () => handleSocialLogin('github'));
elements.googleSignupBtn.addEventListener('click', () => handleSocialLogin('google', true));
elements.githubSignupBtn.addEventListener('click', () => handleSocialLogin('github', true));

// Auth state change listener
supabaseClient.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_IN') {
    sessionManager.setSession('autopas24_auth', {
      loggedIn: true,
      user: session.user,
      timestamp: Date.now()
    });
  } else if (event === 'SIGNED_OUT') {
    sessionManager.clearSession();
  }
});

// Check for existing session on load
document.addEventListener('DOMContentLoaded', function() {
  const remember = localStorage.getItem('autopas24_remember') === 'true';
  if (remember) {
    const session = sessionManager.getSession('autopas24_auth');
    if (session && session.loggedIn) {
      window.location.href = config.redirectUrl;
    }
  }
});
