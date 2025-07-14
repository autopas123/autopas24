document.addEventListener('DOMContentLoaded', function () {
  // Modal controls - safely get elements
  const getElement = (id) => document.getElementById(id) || console.error(`Element ${id} not found`);
  const modal = getElement('mainModal');
  const openModalBtn = getElement('openModalBtn');
  const closeModalBtn = getElement('closeModalBtn');
  const forgotPasswordModal = getElement('forgotPasswordModal');
  const closeForgotBtn = getElement('closeForgotBtn');
  const gotoSignup = getElement('gotoSignup');
  const gotoLogin = getElement('gotoLogin');
  const formLogin = getElement('formLogin');
  const formSignup = getElement('formSignup');

  // Safe event listener attachment
  function safeAddListener(element, event, handler) {
    if (element) element.addEventListener(event, handler);
  }

  // Modal functions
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

  // Other modal functions remain the same...
  // [Previous modal control functions here...]

  // Attach event listeners safely
  safeAddListener(openModalBtn, 'click', openModal);
  safeAddListener(closeModalBtn, 'click', closeModal);
  safeAddListener(gotoSignup, 'click', switchToSignup);
  safeAddListener(gotoLogin, 'click', switchToLogin);
  safeAddListener(modal, 'click', (e) => e.target === modal && closeModal());
  safeAddListener(closeForgotBtn, 'click', closeForgotPassword);
  safeAddListener(forgotPasswordModal, 'click', (e) => e.target === forgotPasswordModal && closeForgotPassword());

  // SUPABASE CONFIG - USING ANON PUBLIC KEY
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

  // IMPROVED SOCIAL LOGIN WITH POPUP BLOCK HANDLING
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
        validators.showError('email-error', `Failed to login with ${provider}: ${error.message}`);
      }
    }
  }

  // SAFE ELEMENT CHECK FOR SOCIAL BUTTONS
  const googleBtn = getElement('googleSignupBtn');
  const githubBtn = getElement('githubSignupBtn');
  if (googleBtn) googleBtn.addEventListener('click', () => handleSocialLogin('google'));
  if (githubBtn) githubBtn.addEventListener('click', () => handleSocialLogin('github'));

  // IMPROVED SESSION REDIRECT LOGIC
  async function checkAndRedirect() {
    try {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (session && window.location.pathname !== '/main.html') {
        window.location.href = config.redirectUrl;
      }
    } catch (error) {
      console.error("Session check failed:", error);
    }
  }

  // UPDATED AUTH STATE HANDLER
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && 
        window.location.pathname !== '/main.html') {
      window.location.href = config.redirectUrl;
    }
  });

  // IMPROVED PASSWORD TOGGLE SAFETY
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

  // IMPROVED SIGNUP WITH NULL USER CHECK
  async function handleSignup() {
    // [Previous signup code...]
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
      
      // [Rest of signup flow...]
    } catch (error) {
      // [Error handling...]
    }
  }

  // INITIAL SESSION CHECK
  checkAndRedirect();
});
