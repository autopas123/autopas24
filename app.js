// Supabase Configuration
const config = {
  supabaseUrl: 'https://eyrqbzqtllcoinskdafl.supabase.co',
  supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5cnFienF0bGxjb2luc2tkYWZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDg1Mjg5NTgsImV4cCI6MjA2NDEwNDk1OH0.ZI8lpb0nb5dhl76WszS6ik9zTEYt916-SxkMYSSSRk0',
  redirectUrl: window.location.origin + '/main.html',
  updatePasswordUrl: window.location.origin + '/update-password.html',
  oauthRedirectUrl: window.location.origin
};

// Initialize Supabase
const supabase = supabase.createClient(config.supabaseUrl, config.supabaseKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
});

// Session Manager
const sessionManager = {
  get: (key) => {
    try {
      const remember = localStorage.getItem('rememberMe') === 'true';
      const storage = remember ? localStorage : sessionStorage;
      return JSON.parse(storage.getItem(key));
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    const remember = localStorage.getItem('rememberMe') === 'true';
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(key, JSON.stringify(value));
  },
  clear: () => {
    localStorage.removeItem('rememberMe');
    localStorage.removeItem('sb-auth-state');
    sessionStorage.removeItem('sb-auth-state');
  }
};

// UI Utilities
const ui = {
  showToast: (message, type = 'success') => {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  },
  toggleLoader: (button, show) => {
    const spinner = button.querySelector('.spinner') || document.createElement('span');
    if (show) {
      spinner.className = 'spinner';
      button.disabled = true;
      button.insertBefore(spinner, button.firstChild);
    } else {
      button.disabled = false;
      const existingSpinner = button.querySelector('.spinner');
      if (existingSpinner) existingSpinner.remove();
    }
  }
};

// Auth Utilities
const auth = {
  logLoginAttempt: async (email, method, status) => {
    try {
      const ip = await fetch('https://api.ipify.org?format=json').then(res => res.json());
      await supabase.from('login_attempts').insert([{
        email,
        method,
        status,
        ip: ip.ip,
        user_agent: navigator.userAgent
      }]);
    } catch (error) {
      console.error('Login tracking failed:', error);
    }
  },
  validatePassword: (password) => {
    return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[^\s]{8,}$/.test(password);
  },
  validateEmail: (email) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }
};

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
  // Check existing session
  if (window.location.pathname.includes('main.html')) {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) window.location.href = 'index.html';
    });
  }

  // Password visibility toggle
  document.querySelectorAll('.toggle-password').forEach(icon => {
    icon.addEventListener('click', (e) => {
      const input = document.querySelector(e.target.dataset.target);
      input.type = input.type === 'password' ? 'text' : 'password';
      e.target.classList.toggle('fa-eye-slash');
    });
  });
});

// Login Handler
document.getElementById('loginBtn')?.addEventListener('click', async (e) => {
  const button = e.target;
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  
  ui.toggleLoader(button, true);

  try {
    if (!auth.validateEmail(email)) throw new Error('Invalid email format');
    if (password.length < 8) throw new Error('Password must be at least 8 characters');
    
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    
    await auth.logLoginAttempt(email, 'email', 'success');
    localStorage.setItem('rememberMe', document.getElementById('rememberMe').checked);
    window.location.href = config.redirectUrl;
  } catch (error) {
    await auth.logLoginAttempt(email, 'email', 'failed');
    ui.showToast(error.message, 'error');
  } finally {
    ui.toggleLoader(button, false);
  }
});

// Signup Handler
document.getElementById('signupBtn')?.addEventListener('click', async (e) => {
  const button = e.target;
  const email = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;
  const confirmPassword = document.getElementById('confirmPassword').value;
  
  ui.toggleLoader(button, true);

  try {
    if (!auth.validateEmail(email)) throw new Error('Invalid email format');
    if (!auth.validatePassword(password)) throw new Error('Password must contain uppercase, lowercase and number');
    if (password !== confirmPassword) throw new Error('Passwords do not match');
    
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: config.oauthRedirectUrl }
    });
    
    if (error) throw error;
    ui.showToast('Verification email sent!', 'success');
  } catch (error) {
    ui.showToast(error.message, 'error');
  } finally {
    ui.toggleLoader(button, false);
  }
});

// Password Reset Handler
document.getElementById('sendResetBtn')?.addEventListener('click', async (e) => {
  const button = e.target;
  const email = document.getElementById('forgotEmail').value.trim();
  
  ui.toggleLoader(button, true);

  try {
    if (!auth.validateEmail(email)) throw new Error('Invalid email format');
    
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: config.updatePasswordUrl
    });
    
    if (error) throw error;
    ui.showToast('Password reset link sent!', 'success');
  } catch (error) {
    ui.showToast(error.message, 'error');
  } finally {
    ui.toggleLoader(button, false);
  }
});

// Social Login Handlers
['google', 'github'].forEach(provider => {
  document.getElementById(`${provider}LoginBtn`)?.addEventListener('click', () => {
    supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: config.oauthRedirectUrl }
    });
  });
});

// Logout Handler
document.getElementById('logoutBtn')?.addEventListener('click', async () => {
  await supabase.auth.signOut();
  sessionManager.clear();
  window.location.href = 'index.html';
});

// Password Update Handler
document.getElementById('updatePasswordBtn')?.addEventListener('click', async (e) => {
  const button = e.target;
  const newPassword = document.getElementById('newPassword').value;
  
  ui.toggleLoader(button, true);

  try {
    if (!auth.validatePassword(newPassword)) throw new Error('Invalid password format');
    
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    
    ui.showToast('Password updated successfully!', 'success');
  } catch (error) {
    ui.showToast(error.message, 'error');
  } finally {
    ui.toggleLoader(button, false);
  }
});

// Session Heartbeat
setInterval(() => {
  if (window.location.pathname.includes('main.html')) {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) window.location.href = 'index.html';
    });
  }
}, 5 * 60 * 1000); // 5 minutes
