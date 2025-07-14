body {
  margin: 0;
  font-family: "Nunito", sans-serif;
  color: rgba(0, 0, 0, 0.7);
  background: linear-gradient(120deg, #f6be44 0%, #fff5e1 100%);
  min-height: 100vh;
  overflow-x: hidden;
}

.container {
  height: 200vh;
  background: url('https://images.unsplash.com/photo-1538137524007-21e48fa42f3f?auto=format&fit=crop&w=1834&q=80') center/cover no-repeat;
}

.scroll-down {
  position: fixed;
  top: 50%;
  left: 50%;
  display: flex;
  flex-direction: column;
  align-items: center;
  transform: translate(-50%, -50%);
  text-align: center;
  color: #7a6358;
  font-size: 32px;
  font-weight: 800;
  z-index: 10;
  pointer-events: none;
}

.scroll-down::after {
  content: '';
  display: block;
  margin: 32px auto 0 auto;
  width: 40px;
  height: 40px;
  border: 3px solid #7a6358;
  border-radius: 50%;
  border-top: 3px solid #f6be44;
  border-right: 3px solid #f6be44;
  animation: premium-spin 1.5s cubic-bezier(.68,-0.55,.27,1.55) infinite;
}

@keyframes premium-spin {
  0% { transform: rotate(0deg) scale(1); }
  60% { transform: rotate(180deg) scale(1.15); }
  100% { transform: rotate(360deg) scale(1); }
}

.premium-glow {
  position: absolute;
  top: 60%;
  left: 50%;
  width: 120px;
  height: 120px;
  background: radial-gradient(circle at 50% 50%, rgba(246,190,68,0.4) 0%, rgba(122,99,88,0.04) 90%);
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 9;
  filter: blur(2.5px);
  opacity: 0.8;
  animation: glow-pulse 2.2s ease-in-out infinite;
}

@keyframes glow-pulse {
  0%, 100% { opacity: 0.7; }
  50% { opacity: 1; }
}

.modal {
  position: fixed;
  left: 0;
  bottom: 0;
  width: 100%;
  height: 60px;
  background: rgba(51, 51, 51, 0.5);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  transition: 0.4s;
  z-index: 120;
}

.modal-container {
  display: flex;
  max-width: 720px;
  width: 100%;
  border-radius: 10px;
  overflow: hidden;
  position: absolute;
  opacity: 0;
  pointer-events: none;
  transition: 0.3s;
  background: #fff;
  transform: translateY(100px) scale(0.4);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
  z-index: 130;
}

.modal-title {
  font-size: 26px;
  margin: 0;
  font-weight: 700;
  color: #55311c;
}

.modal-desc {
  margin: 6px 0 30px 0;
  color: #666;
}

.modal-left {
  padding: 60px 30px 20px;
  background: #fff;
  flex: 1.5;
  transition: 0.5s;
  transform: translateY(80px);
  opacity: 0;
}

.modal-right {
  flex: 2;
  font-size: 0;
  overflow: hidden;
  transition: 0.3s;
  position: relative;
}

.modal-right img {
  width: 100%;
  height: 100%;
  transform: scale(2);
  object-fit: cover;
  transition: 1.2s;
}

.modal-button {
  color: #7a6358;
  font-family: "Nunito", sans-serif;
  font-size: 18px;
  cursor: pointer;
  border: 0;
  padding: 12px 40px;
  border-radius: 30px;
  background: #fff;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.16);
  transition: 0.3s;
  font-weight: 600;
  z-index: 140;
  position: relative;
  opacity: 1;
  pointer-events: auto;
}

.modal-button:hover {
  background: rgba(255, 255, 255, 0.9);
  transform: translateY(-2px);
}

.input-block {
  display: flex;
  flex-direction: column;
  padding: 10px 10px 8px;
  border: 1px solid #ddd;
  border-radius: 4px;
  margin-bottom: 20px;
  transition: 0.3s;
  position: relative;
}

.input-block input {
  outline: 0;
  border: 0;
  padding: 4px 0 0;
  font-size: 14px;
  background: transparent;
  width: calc(100% - 30px);
}

.input-block input::placeholder {
  color: #ccc;
  opacity: 1;
}

.input-label {
  font-size: 11px;
  text-transform: uppercase;
  font-weight: 600;
  letter-spacing: 0.7px;
  color: #8c7569;
  transition: 0.3s;
}

.input-block:focus-within {
  border-color: #8c7569;
  box-shadow: 0 0 0 2px rgba(140, 117, 105, 0.2);
}

.input-block:focus-within .input-label {
  color: rgba(140, 117, 105, 0.8);
}

.input-button {
  padding: 12px 16px;
  border: 0;
  color: #fff;
  border-radius: 4px;
  background: #8c7569;
  font-family: "Nunito", sans-serif;
  transition: 0.3s;
  cursor: pointer;
  font-weight: 600;
  width: 100%;
}

.input-button:hover {
  background: #55311c;
}

.input-button:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.modal-buttons {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 20px;
}

.modal-buttons a {
  color: rgba(51, 51, 51, 0.6);
  font-size: 14px;
  text-decoration: none;
  transition: 0.3s;
}

.modal-buttons a:hover {
  color: #8c7569;
  text-decoration: underline;
}

.sign-up {
  margin: 20px 0 0;
  font-size: 14px;
  text-align: center;
  color: #666;
}

.sign-up a {
  color: #8c7569;
  cursor: pointer;
  text-decoration: none;
  font-weight: 600;
}

.sign-up a:hover {
  text-decoration: underline;
}

.icon-button {
  position: absolute;
  right: 20px;
  top: 20px;
  width: 32px;
  height: 32px;
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  color: #666;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  transition: 0.3s;
}

.icon-button:hover {
  background: rgba(0, 0, 0, 0.05);
  color: #333;
}

.modal.is-open {
  height: 100%;
  background: rgba(51, 51, 51, 0.85);
  backdrop-filter: blur(4px);
}

.modal.is-open .modal-button {
  opacity: 0;
  pointer-events: none;
}

.modal.is-open .modal-container {
  opacity: 1;
  pointer-events: auto;
  transform: translateY(0) scale(1);
  transition: 0.6s;
}

.modal.is-open .modal-left {
  transform: translateY(0);
  opacity: 1;
  transition-delay: 0.1s;
}

.modal.is-open .modal-right img {
  transform: scale(1);
}

.form-login, .form-signup {
  display: none;
}

.form-login.active, .form-signup.active {
  display: block;
}

.error-message {
  color: #e74c3c;
  font-size: 13px;
  margin-top: -15px;
  margin-bottom: 15px;
  display: none;
}

.error-message.show {
  display: block;
}

.password-strength {
  height: 4px;
  background: #eee;
  margin-top: 8px;
  border-radius: 2px;
  overflow: hidden;
}

.password-strength-bar {
  height: 100%;
  width: 0;
  background: #e74c3c;
  transition: 0.3s;
}

.social-buttons {
  display: flex;
  gap: 10px;
  margin: 20px 0;
  justify-content: center;
}

.social-button {
  background: #f5f5f5;
  border: 1px solid #ddd;
  padding: 10px 16px;
  border-radius: 4px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.3s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #333;
  font-weight: 600;
}

.social-button:hover {
  background: #eee;
  border-color: #ccc;
}

.social-button i {
  font-size: 16px;
}

.divider {
  display: flex;
  align-items: center;
  margin: 20px 0;
  color: #999;
  font-size: 14px;
}

.divider::before, .divider::after {
  content: "";
  flex: 1;
  height: 1px;
  background: #ddd;
  margin: 0 10px;
}

.toggle-password {
  position: absolute;
  right: 10px;
  top: 32px;
  cursor: pointer;
  color: #8c7569;
  z-index: 2;
}

.password-requirements {
  font-size: 12px;
  color: #666;
  margin-top: -10px;
  margin-bottom: 15px;
}

@media (max-width: 750px) {
  .modal-container {
    width: 90%;
  }
  .modal-right {
    display: none;
  }
  .modal-left {
    padding: 40px 20px 20px;
  }
  .premium-glow {
    width: 80px;
    height: 80px;
  }
}

.spinner {
  display: inline-block;
  width: 20px;
  height: 20px;
  border: 3px solid rgba(255,255,255,.3);
  border-radius: 50%;
  border-top-color: #fff;
  animation: spin 1s ease-in-out infinite;
  display: none;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.forgot-password-modal {
  display: none;
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0,0,0,0.7);
  z-index: 200;
  align-items: center;
  justify-content: center;
}

.forgot-password-container {
  background: white;
  padding: 30px;
  border-radius: 10px;
  max-width: 500px;
  width: 90%;
  box-shadow: 0 5px 15px rgba(0,0,0,0.3);
  position: relative;
}

.forgot-password-close {
  position: absolute;
  top: 15px;
  right: 15px;
  cursor: pointer;
  font-size: 20px;
  color: #666;
}

.forgot-password-title {
  font-size: 22px;
  margin-bottom: 20px;
  color: #55311c;
}

.forgot-password-desc {
  margin-bottom: 20px;
  color: #666;
}

.success-message {
  color: #2ecc71;
  display: none;
  margin-top: 10px;
}

.remember-me {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: #666;
  cursor: pointer;
}

.remember-me input {
  margin: 0;
  cursor: pointer;
}
