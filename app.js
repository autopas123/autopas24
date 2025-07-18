// ======================
// 1. Supabase Configuration
// ======================
const config = {
  supabaseUrl: 'https://eyrqbzqtllcoinskdafl.supabase.co',
  supabaseKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5cnFienF0bGxjb2luc2tkYWZsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDg1Mjg5NTgsImV4cCI6MjA2NDEwNDk1OH0.ZI8lpb0nb5dhl76WszS6ik9zTEYt916-SxkMYSSSRk0',
  redirectUrl: window.location.origin + '/main.html',
  updatePasswordUrl: window.location.origin + '/update-password.html'
};

const supabase = supabase.createClient(config.supabaseUrl, config.supabaseKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
});

// ======================
// 2. Session Manager
// ======================
const sessionManager = {
  get: (key) => {
    try {
      return JSON.parse(localStorage.getItem(key)) || JSON.parse(sessionStorage.getItem(key));
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    const storage = sessionManager.get('rememberMe') ? localStorage : sessionStorage;
    storage.setItem(key, JSON.stringify(value));
  },
  clear: () => {
    localStorage.clear();
    sessionStorage.clear();
  }
};

// ======================
// 3. Auth Utilities
// ======================
const authUtils = {
  logLoginAttempt: async (email, method, status) => {
    try {
      const ip = await fetch('https://api.ipify.org?format=json').then(res => res.json());
      await supabase.from('user_login').insert([{
        email,
        login_method: method,
        status,
        ip_address: ip.ip,
        user_agent: navigator.userAgent,
        user_id: status === 'success' ? (await supabase.auth.getUser()).data.user?.id : null
      }]);
    } catch (error) {
      console.error('Login tracking failed:', error);
    }
  },
  validateSession: async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) window.location.href = 'index.html';
    return session;
  }
};

// ======================
// 4. UI Controllers
// ======================
const ui = {
  showToast: (message, type = 'success') => {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  },
  toggleLoader: (show) => {
    document.getElementById('global-loader').style.display = show ? 'block' : 'none';
  }
};

// ======================
// 5. Login Handler
// ======================
document.getElementById('loginBtn')?.addEventListener('click', async () => {
  const email = document.getElementById('email').value.trim();
  const password = document.getElementById('password').value;
  const remember = document.getElementById('rememberMe').checked;

  ui.toggleLoader(true);

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    sessionManager.set('rememberMe', remember);
    await authUtils.logLoginAttempt(email, 'email', 'success');
    window.location.href = config.redirectUrl;
  } catch (error) {
    await authUtils.logLoginAttempt(email, 'email', 'failed');
    ui.showToast(error.message || 'Login failed', 'error');
  } finally {
    ui.toggleLoader(false);
  }
});

// ======================
// 6. Main Page Protection
// ======================
if (window.location.pathname.includes('main.html')) {
  (async () => {
    try {
      const session = await authUtils.validateSession();
      document.getElementById('user-email').textContent = session.user.email;

      const { data } = await supabase
        .from('user_login')
        .select('*')
        .eq('user_id', session.user.id)
        .order('login_time', { ascending: false });

      if (data.length > 1) {
        ui.showToast(`Warning: ${data.length - 1} other active sessions`, 'warning');
      }
    } catch {
      window.location.href = 'index.html';
    }
  })();
}

// ======================
// 7. Logout Handler
// ======================
document.getElementById('logoutBtn')?.addEventListener('click', async () => {
  await supabase.auth.signOut();
  sessionManager.clear();
  window.location.href = 'index.html';
});

// ======================
// 8. Password Update
// ======================
document.getElementById('updatePasswordForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const newPassword = document.getElementById('newPassword').value;
  ui.toggleLoader(true);
  try {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    ui.showToast('Password updated successfully!');
  } catch (error) {
    ui.showToast(error.message || 'Password update failed', 'error');
  } finally {
    ui.toggleLoader(false);
  }
});

// ======================
// 9. Session Heartbeat
// ======================
setInterval(async () => {
  if (window.location.pathname.includes('main.html')) {
    await authUtils.validateSession();
  }
}, 5 * 60 * 1000);
