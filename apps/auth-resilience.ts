export type AuthAuditEvent = {
  timestamp: string;
  portal: "student" | "tutor" | "admin";
  event: "refresh_start" | "refresh_success" | "refresh_failure" | "refresh_timeout";
  duration_ms: number;
  status?: number;
};

export type AuthRefreshResult = "success" | "rejected" | "unavailable";

export function isRefreshTokenRejectedStatus(status: number) {
  return status === 400 || status === 401 || status === 403;
}

export function createAuthRefreshUnavailableError() {
  const error = new Error(
    "Your saved session could not be restored right now. Please try again shortly.",
  ) as Error & { status?: number };
  error.status = 503;
  return error;
}

export class AuthTimeoutError extends Error {
  constructor() {
    super("Authentication request timed out.");
    this.name = "AuthTimeoutError";
  }
}

export function auditAuthEvent(
  portal: AuthAuditEvent["portal"],
  event: AuthAuditEvent["event"],
  durationMs: number,
  status?: number,
) {
  const entry: AuthAuditEvent = {
    timestamp: new Date().toISOString(),
    portal,
    event,
    duration_ms: durationMs,
    ...(status === undefined ? {} : { status }),
  };
  try {
    const key = "techbridge_auth_audit";
    const existing = JSON.parse(sessionStorage.getItem(key) ?? "[]");
    const events = Array.isArray(existing) ? existing : [];
    sessionStorage.setItem(key, JSON.stringify([...events.slice(-49), entry]));
  } catch {
    // Diagnostics must never block authentication.
  }
  if (event === "refresh_failure" || event === "refresh_timeout") {
    console.warn("[TechBridge auth audit]", entry);
  } else if (import.meta.env.DEV) {
    console.info("[TechBridge auth audit]", entry);
  }
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 12_000,
) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) throw new AuthTimeoutError();
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function redirectToPortalAuth(portal: AuthAuditEvent["portal"]) {
  if (typeof window === "undefined") return;
  const authPath = `/${portal}`;
  if (window.location.pathname.replace(/\/+$/, "") === authPath) return;
  window.location.assign(authPath);
}
