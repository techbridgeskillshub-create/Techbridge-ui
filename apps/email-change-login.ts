const EMAIL_CHANGE_LOGIN_EMAIL_KEY = "techbridge-email-change-login-email";
const EMAIL_CHANGE_LOGIN_PENDING_KEY = "techbridge-email-change-login-pending";

export function rememberEmailChangeForLogin(email: string, confirmationPending: boolean) {
  try {
    window.sessionStorage.setItem(EMAIL_CHANGE_LOGIN_EMAIL_KEY, email);
    window.sessionStorage.setItem(EMAIL_CHANGE_LOGIN_PENDING_KEY, String(confirmationPending));
  } catch (error) {
    console.error("Could not save the email-change sign-in notice:", error);
  }
}

export function consumeEmailChangeForLogin() {
  try {
    const email = window.sessionStorage.getItem(EMAIL_CHANGE_LOGIN_EMAIL_KEY);
    const confirmationPending =
      window.sessionStorage.getItem(EMAIL_CHANGE_LOGIN_PENDING_KEY) === "true";
    window.sessionStorage.removeItem(EMAIL_CHANGE_LOGIN_EMAIL_KEY);
    window.sessionStorage.removeItem(EMAIL_CHANGE_LOGIN_PENDING_KEY);
    return email ? { email, confirmationPending } : null;
  } catch (error) {
    console.error("Could not load the email-change sign-in notice:", error);
    return null;
  }
}
