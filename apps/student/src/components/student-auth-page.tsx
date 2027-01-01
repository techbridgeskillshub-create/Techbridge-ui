// apps/student/src/components/student-auth-page.tsx
import { useRouter } from "@tanstack/react-router";
import { AlertCircle } from "lucide-react";
import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { getProfile, register, resendSignupEmail } from "@/lib/api";
import { getUserFacingErrorMessage } from "../../../error-messages";
import { PasswordResetRequestPage } from "../../../password-reset-request-page";
import { consumeEmailChangeForLogin } from "../../../email-change-login";
import {
  getStudentCourseReturnPath,
  getStudentCourseReturnSlug,
} from "@/lib/student-onboarding";

export function StudentAuthPage({
  returnTo,
  startWithSignup = false,
}: {
  returnTo?: string;
  startWithSignup?: boolean;
}) {
  const router = useRouter();
  const { login: authLogin, setUser } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [isRegistering, setIsRegistering] = useState(startWithSignup);
  const [firstName, setFirstName] = useState("");
  const [secondName, setSecondName] = useState("");
  const [isClient, setIsClient] = useState(false);
  const [isRequestingPasswordReset, setIsRequestingPasswordReset] = useState(false);
  const safeReturnTo = getStudentCourseReturnPath(returnTo) ?? undefined;

  useEffect(() => {
    setIsClient(true);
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
    setLoading(true);

    try {
      if (
        !email.trim() ||
        !password ||
        (isRegistering && (!firstName.trim() || !secondName.trim()))
      ) {
        setError(
          isRegistering
            ? "Please complete all required fields."
            : "Please enter both email and password.",
        );
        setLoading(false);
        return;
      }

      try {
        if (isRegistering) {
          const session = await register(
            {
              email: email.trim(),
              password,
              first_name: firstName,
              second_name: secondName,
            },
            keepSignedIn,
            safeReturnTo,
          );
          if (session && "access" in session && session.access) {
            const profile = await getProfile();
            setUser(profile);
          } else {
            setConfirmationEmail(email.trim());
            setNotice(
              "Check your inbox for a link to verify your email and activate your account.",
            );
            setIsRegistering(false);
            setPassword("");
            return;
          }
        } else {
          await authLogin(email.trim(), password, keepSignedIn);
        }
        const returnSlug = getStudentCourseReturnSlug(safeReturnTo);
        if (returnSlug) {
          await router.navigate({ to: "/student/course/$slug", params: { slug: returnSlug } });
        } else {
          await router.navigate({ to: "/student/dashboard" });
        }
      } catch (err: unknown) {
        console.error("Login error:", err);
        const status =
          typeof err === "object" &&
          err !== null &&
          "status" in err &&
          typeof err.status === "number"
            ? err.status
            : 0;
        setError(
          getUserFacingErrorMessage(
            err,
            status,
            isRegistering
              ? "We couldn't create your account. Please try again."
              : "We couldn't sign you in. Check your details and try again.",
          ),
        );
        setLoading(false);
      }
    } catch (err: any) {
      console.error("Auth error:", err);
      setError(
        getUserFacingErrorMessage(err, 0, "We couldn't finish signing you in. Please try again."),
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
      await resendSignupEmail(confirmationEmail, safeReturnTo);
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

  // Don't render on server, show loading state
  if (!isClient) {
    return (
      <div className="flex h-dvh items-center justify-center overflow-hidden bg-gray-50">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-gray-300 border-t-blue-600" />
      </div>
    );
  }

  if (isRequestingPasswordReset) {
    return (
      <PasswordResetRequestPage
        portalName="Student Portal"
        initialEmail={email}
        onBack={() => setIsRequestingPasswordReset(false)}
      />
    );
  }

  return (
    <main className="auth-screen">
      <section className="auth-image" aria-label="Students working together">
        <img src="/hero-5.webp" alt="Students working together" />
      </section>

      <section className="auth-form-section">
        <div className="auth-content">
          <img className="auth-brand-logo" src="/techbridge-logo.png" alt="TechBridge Skills Hub" />
          <h1>{isRegistering ? "Join For Success" : "Student Sign In"}</h1>
          <p className="auth-subtitle">
            {isRegistering
              ? "Create your student account to start learning."
              : "Sign in to continue your learning journey."}
          </p>

          <div className="auth-toggle" role="tablist" aria-label="Choose an account action">
            <button
              type="button"
              role="tab"
              aria-selected={!isRegistering}
              className={!isRegistering ? "active" : ""}
              onClick={() => {
                setIsRegistering(false);
                setError(null);
                setNotice(null);
                setConfirmationEmail(null);
              }}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegistering}
              className={isRegistering ? "active" : ""}
              onClick={() => {
                setIsRegistering(true);
                setError(null);
                setNotice(null);
                setConfirmationEmail(null);
              }}
            >
              Sign Up
            </button>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            {isRegistering && (
              <div className="auth-input-group">
                <label htmlFor="student-auth-first-name">First Name</label>
                <input
                  id="student-auth-first-name"
                  type="text"
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  placeholder="John"
                  autoComplete="given-name"
                  required
                />
              </div>
            )}

            {isRegistering && (
              <div className="auth-input-group">
                <label htmlFor="student-auth-second-name">Second Name</label>
                <input
                  id="student-auth-second-name"
                  type="text"
                  value={secondName}
                  onChange={(event) => setSecondName(event.target.value)}
                  placeholder="Doe"
                  autoComplete="family-name"
                  required
                />
              </div>
            )}

            <div className="auth-input-group">
              <label htmlFor="student-auth-email">Email</label>
              <input
                id="student-auth-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="student@gmail.com"
                autoComplete="email"
                required
              />
            </div>

            <div className="auth-input-group">
              <label htmlFor="student-auth-password">Password</label>
              <input
                id="student-auth-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••••"
                autoComplete={isRegistering ? "new-password" : "current-password"}
                required
              />
            </div>

            {notice && (
              <div
                className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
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
              {loading ? "Please wait..." : isRegistering ? "Sign Up" : "Log In"}
            </button>

            <div className="auth-options">
              <button
                className="auth-forgot"
                type="button"
                onClick={() => setIsRequestingPasswordReset(true)}
              >
                {isRegistering ? "" : "Forgot password?"}
              </button>
              <label className="auth-remember">
                <input
                  type="checkbox"
                  checked={keepSignedIn}
                  onChange={(event) => setKeepSignedIn(event.target.checked)}
                />
                Remember Me
              </label>
            </div>

            {isRegistering ? (
              <>
                <div className="auth-divider">
                  <span>Or sign up with</span>
                </div>
                <div className="auth-social-buttons">
                  <button
                    className="auth-social-button"
                    type="button"
                    aria-label="Continue with Google"
                  >
                    <img src="/google-color-svgrepo-com.svg" alt="" aria-hidden="true" />
                    <span>Continue with Google</span>
                  </button>
                </div>
                <p className="auth-terms">
                  By signing up, you agree to the <a href="#">Terms of Service</a> and{" "}
                  <a href="#">Privacy Policy</a>
                </p>
              </>
            ) : null}
          </form>
        </div>
      </section>
    </main>
  );
}
