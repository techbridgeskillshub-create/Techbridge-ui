import { useRouter } from "@tanstack/react-router";
import { AlertCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { getCurrentUser, login, logout, registerAdmin, resendAdminSignupEmail } from "@/lib/api";
import { getUserFacingErrorMessage } from "../../../error-messages";
import { PasswordResetRequestPage } from "../../../password-reset-request-page";
import { consumeEmailChangeForLogin } from "../../../email-change-login";

const ALLOWED_ROLES = ["admin", "super_admin", "staff"];

export function AdminAuthPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [secondName, setSecondName] = useState("");
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [isRequestingPasswordReset, setIsRequestingPasswordReset] = useState(false);

  useEffect(() => {
    const emailChange = consumeEmailChangeForLogin();
    if (emailChange) {
      setEmail(emailChange.email);
      setNotice(
        emailChange.confirmationPending
          ? "Check your new inbox to confirm the email change, then sign in with this email."
          : "Your login email has changed. Sign in with this email.",
      );
    }
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (
      !email.trim() ||
      !password ||
      (isRegistering && (!firstName.trim() || !secondName.trim()))
    ) {
      setError(
        isRegistering
          ? "Please complete all required fields."
          : "Please enter your email and password.",
      );
      return;
    }
    setLoading(true);
    let authenticated = false;

    try {
      if (isRegistering) {
        const result = await registerAdmin({
          email: email.trim(),
          password,
          first_name: firstName,
          second_name: secondName,
        });
        setConfirmationEmail(result.requiresEmailConfirmation ? email.trim() : null);
        setNotice(
          result.requiresEmailConfirmation
            ? "Check your inbox to verify your email. An existing Admin must approve your request before you can access the portal."
            : "Your Admin signup request is pending approval. Sign in again after an existing Admin approves it.",
        );
        setPassword("");
        setIsRegistering(false);
        return;
      }

      await login(email.trim(), password, keepSignedIn);
      authenticated = true;
      const profile = await getCurrentUser();
      const role = typeof profile?.role === "string" ? profile.role.toLowerCase() : "";

      if (!ALLOWED_ROLES.includes(role)) {
        await logout();
        authenticated = false;
        if (profile?.admin_signup_status === "pending") {
          setNotice(
            "Your email is verified, but your Admin access is still waiting for approval from an existing Admin.",
          );
          setPassword("");
          return;
        }
        setError("This account does not have admin access.");
        return;
      }

      await router.navigate({ to: "/admin/dashboard" });
    } catch (err: unknown) {
      const status =
        typeof err === "object" && err !== null && "status" in err && typeof err.status === "number"
          ? err.status
          : 0;
      if (authenticated) await logout();
      console.error(isRegistering ? "Admin signup failed:" : "Admin sign-in failed:", err);
      setError(
        getUserFacingErrorMessage(
          err,
          status,
          isRegistering
            ? "We couldn't submit your Admin signup request. Please try again."
            : "We couldn't sign you in. Check your details and try again.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  async function resendVerificationEmail() {
    if (!confirmationEmail) return;
    setLoading(true);
    setError(null);
    try {
      await resendAdminSignupEmail(confirmationEmail);
      setNotice(`A new verification link has been sent to ${confirmationEmail}.`);
    } catch (cause: unknown) {
      setError(
        getUserFacingErrorMessage(
          cause,
          0,
          "We couldn't resend the verification email. Please try again.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  function changeAuthMode(registering: boolean) {
    setIsRegistering(registering);
    setError(null);
    setNotice(null);
    setConfirmationEmail(null);
  }

  if (isRequestingPasswordReset) {
    return (
      <PasswordResetRequestPage
        portalName="Admin Portal"
        initialEmail={email}
        onBack={() => setIsRequestingPasswordReset(false)}
      />
    );
  }

  return (
    <main className="auth-screen">
      <section className="auth-image" aria-label="Administrator account access">
        <img src="/admin-signup.webp" alt="Administrator sign in" />
      </section>

      <section className="auth-form-section">
        <div className="auth-content">
          <img className="auth-brand-logo" src="/techbridge-logo.png" alt="TechBridge Skills Hub" />
          <h1>{isRegistering ? "Request Admin Access" : "Admin Sign In"}</h1>
          <p className="auth-subtitle">
            {isRegistering
              ? "Create an account and request approval from an existing Admin."
              : "Sign in to securely access the TechBridge admin portal."}
          </p>

          <div className="auth-toggle" role="tablist" aria-label="Choose an account action">
            <button
              type="button"
              role="tab"
              aria-selected={!isRegistering}
              className={!isRegistering ? "active" : ""}
              disabled={loading}
              onClick={() => changeAuthMode(false)}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegistering}
              className={isRegistering ? "active" : ""}
              disabled={loading}
              onClick={() => changeAuthMode(true)}
            >
              Sign Up
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {isRegistering && (
              <>
                <div className="auth-input-group">
                  <label htmlFor="admin-auth-first-name">First Name</label>
                  <input
                    id="admin-auth-first-name"
                    type="text"
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    placeholder="First name"
                    required
                    autoComplete="given-name"
                  />
                </div>
                <div className="auth-input-group">
                  <label htmlFor="admin-auth-second-name">Second Name</label>
                  <input
                    id="admin-auth-second-name"
                    type="text"
                    value={secondName}
                    onChange={(event) => setSecondName(event.target.value)}
                    placeholder="Second name"
                    required
                    autoComplete="family-name"
                  />
                </div>
              </>
            )}

            <div className="auth-input-group">
              <label htmlFor="admin-auth-email">Email</label>
              <input
                id="admin-auth-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@techbridgeskills.ug"
                required
                autoComplete="email"
              />
            </div>

            <div className="auth-input-group">
              <label htmlFor="admin-auth-password">Password</label>
              <input
                id="admin-auth-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••••"
                required
                autoComplete={isRegistering ? "new-password" : "current-password"}
              />
            </div>

            {notice && (
              <div
                className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
                role="status"
              >
                <p>{notice}</p>
                {confirmationEmail && (
                  <button
                    className="mt-2 font-semibold underline disabled:opacity-60"
                    type="button"
                    disabled={loading}
                    onClick={() => void resendVerificationEmail()}
                  >
                    {loading ? "Sending..." : "Resend verification email"}
                  </button>
                )}
              </div>
            )}

            {error && (
              <div className="auth-error" role="alert">
                <AlertCircle aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button className="auth-submit" type="submit" disabled={loading}>
              {loading ? "Please wait..." : isRegistering ? "Request Admin Access" : "Log In"}
            </button>

            <div className="auth-options">
              {!isRegistering && (
                <>
                  <button
                    className="auth-forgot"
                    type="button"
                    onClick={() => setIsRequestingPasswordReset(true)}
                  >
                    Forgot password?
                  </button>
                  <label className="auth-remember">
                    <input
                      type="checkbox"
                      checked={keepSignedIn}
                      onChange={(event) => setKeepSignedIn(event.target.checked)}
                    />
                    Remember Me
                  </label>
                </>
              )}
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}
