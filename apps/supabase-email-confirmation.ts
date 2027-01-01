import { getSupabaseConfig } from "./supabase-config";

type SupabaseAuthUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: Record<string, unknown>;
};

export type SupabaseConfirmedSession = {
  access_token: string;
  refresh_token: string;
  user: SupabaseAuthUser;
};

function getConfirmationRedirectUrl(returnTo?: string) {
  if (typeof window === "undefined") {
    throw new Error("Email confirmation is only available in the browser.");
  }
  const url = new URL("/verify-email", window.location.origin);
  if (returnTo) url.searchParams.set("returnTo", returnTo);
  return url.toString();
}

async function throwAuthResponseError(response: Response) {
  const payload = await response.json().catch(() => null);
  const message =
    payload?.msg ??
    payload?.message ??
    payload?.error_description ??
    payload?.error ??
    `Supabase Auth request failed (${response.status}).`;
  throw new Error(typeof message === "string" ? message : "Supabase Auth request failed.");
}

export async function resendSignupConfirmation(email: string, returnTo?: string) {
  const { url, anonKey } = getSupabaseConfig();
  const redirectTo = encodeURIComponent(getConfirmationRedirectUrl(returnTo));
  const response = await fetch(`${url}/auth/v1/resend?redirect_to=${redirectTo}`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ type: "signup", email: email.trim() }),
  });
  if (!response.ok) await throwAuthResponseError(response);
}

export async function verifySignupConfirmation(hash: string, search: string) {
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
  const searchParams = new URLSearchParams(search.replace(/^\?/, ""));
  const getParam = (key: string) => hashParams.get(key) ?? searchParams.get(key);
  const errorDescription = getParam("error_description") ?? getParam("error");

  if (typeof window !== "undefined") {
    window.history.replaceState(null, document.title, window.location.pathname);
  }
  if (errorDescription) {
    throw new Error(errorDescription);
  }
  if (getParam("type") !== "signup") {
    throw new Error("This is not a valid sign-up confirmation link.");
  }

  const accessToken = getParam("access_token");
  const refreshToken = getParam("refresh_token");
  if (!accessToken || !refreshToken) {
    throw new Error("The confirmation link is incomplete or has expired.");
  }

  const { url, anonKey } = getSupabaseConfig();
  const response = await fetch(`${url}/auth/v1/user`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!response.ok) await throwAuthResponseError(response);

  const user = (await response.json()) as SupabaseAuthUser;
  if (!user || typeof user.id !== "string" || !(user.email_confirmed_at || user.confirmed_at)) {
    throw new Error("Supabase Auth did not return the verified account.");
  }
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    user,
  } satisfies SupabaseConfirmedSession;
}

export { getConfirmationRedirectUrl };
