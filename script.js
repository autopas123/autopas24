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

  // Helper functions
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

  // Attach event listeners
  openModalBtn.addEventListener('click', openModal);
  closeModalBtn.addEventListener('click', closeModal);

  gotoSignup.addEventListener('click', switchToSignup);
  gotoLogin.addEventListener('click', switchToLogin);

  // Close modal when clicking outside of modal-container
  modal.addEventListener('click', function (e) {
    if (e.target === modal) closeModal();
  });

  // Forgot password modal
  document.querySelector('.forgot-password').addEventListener('click', function(e) {
    e.preventDefault();
    closeModal();
    openForgotPassword();
  });
  closeForgotBtn.addEventListener('click', closeForgotPassword);
  forgotPasswordModal.addEventListener('click', function(e) {
    if (e.target === forgotPasswordModal) closeForgotPassword();
  });

  // Password visibility toggle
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

  // ... (Place all your Supabase logic and the rest of your code below here) ...
  // You can paste the rest of your JS from previous version here, starting from Supabase config.
});
