import {
  updateSupabaseUserMetadata,
  updateSupabaseUserProfile,
  uploadProfileImageToStorage,
} from "../../../supabase-storage";
import { startApiRequestTimer } from "../../../api-timing";
import type { CertificateTemplateId } from "./certificate-designs";
import type { CertificateBranding } from "./certificate-designs";
import { getApiBaseUrl } from "../../../api-base";
import {
  getUserFacingConnectionErrorMessage,
  getUserFacingErrorMessage,
} from "../../../error-messages";
import { getSupabaseConfig as getSharedSupabaseConfig } from "../../../supabase-config";
import {
  getConfirmationRedirectUrl,
  resendSignupConfirmation,
  verifySignupConfirmation,
} from "../../../supabase-email-confirmation";
import {
  auditAuthEvent,
  createAuthRefreshUnavailableError,
  isRefreshTokenRejectedStatus,
  AuthTimeoutError,
  fetchWithTimeout,
  redirectToPortalAuth,
  type AuthRefreshResult,
} from "../../../auth-resilience";

const API_BASE = getApiBaseUrl();

const SUPABASE_MEDIA_URL =
  "https://egnysfimxsjlfxsbtnez.supabase.co/storage/v1/object/public/media";
export function resolveCourseMedia(value: unknown, folder: "audio" | "pdf" | "ppt") {
  const media =
    typeof value === "string"
      ? value.trim()
      : typeof value === "object" && value !== null
        ? String(
            (value as { url?: unknown; path?: unknown; file?: unknown; name?: unknown }).url ??
              (value as { path?: unknown }).path ??
              (value as { file?: unknown }).file ??
              (value as { name?: unknown }).name ??
              "",
          ).trim()
        : "";
  if (!media) return "";
  if (/^https?:\/\/[^/]+\/storage\/v1\/s3\/media\//i.test(media)) {
    return media.replace(/\/storage\/v1\/s3\/media\//i, "/storage/v1/object/public/media/");
  }
  if (/^https?:\/\/[^/]+\/storage\/v1\/object\/public\/media\//i.test(media)) return media;
  if (/^https?:\/\//i.test(media) && !/\/media\//i.test(media)) return media;
  const filename = media.split(/[?#]/, 1)[0].replace(/\\/g, "/").split("/").pop();
  if (!filename) return "";
  let decodedFilename = filename;
  try {
    decodedFilename = decodeURIComponent(filename);
  } catch {
    decodedFilename = filename;
  }
  return `${SUPABASE_MEDIA_URL}/courses/${folder}/${encodeURIComponent(decodedFilename)}`;
}

export function resolveTutorAvatar(value: unknown): string | null {
  const record =
    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  const avatar = (
    typeof value === "string"
      ? value
      : String(record?.url ?? record?.path ?? record?.file ?? record?.name ?? "")
  ).trim();
  if (!avatar) return null;
  if (/^(?:blob:|data:image\/)/i.test(avatar)) return avatar;
  if (/^https?:\/\//i.test(avatar)) {
    const legacyStoragePath = avatar.match(
      /^https?:\/\/[^/]+\/storage\/v1\/s3\/(?:Profile_Images|profile-images)\/(.+)$/i,
    );
    if (!legacyStoragePath) return avatar;
    try {
      const { url } = getSupabaseConfig();
      return `${url}/storage/v1/object/public/Profile_Images/${legacyStoragePath[1]}`;
    } catch (error) {
      console.error("Could not resolve tutor profile photo URL:", error);
      return null;
    }
  }
  if (/^\/?(?:media|api\/)/i.test(avatar)) {
    const origin = API_BASE.startsWith("/")
      ? typeof window === "undefined"
        ? ""
        : window.location.origin
      : new URL(API_BASE).origin;
    return `${origin}/${avatar.replace(/^\/+/, "")}`;
  }

  const imagePath = avatar
    .replace(/^\/+/, "")
    .replace(/^storage\/v1\/object\/public\/Profile_Images\//i, "")
    .replace(/^Profile_Images\//i, "");
  const encodedPath = imagePath.split("/").map(encodeURIComponent).join("/");
  if (!encodedPath) return null;
  try {
    const { url } = getSupabaseConfig();
    return `${url}/storage/v1/object/public/Profile_Images/${encodedPath}`;
  } catch (error) {
    console.error("Could not resolve tutor profile photo URL:", error);
    return null;
  }
}

function firstTutorAvatarValue(...values: unknown[]) {
  return values.find((value) =>
    typeof value === "string"
      ? Boolean(value.trim())
      : typeof value === "object" && value !== null,
  );
}

type ApiEnvelope<T> = {
  count?: number;
  next?: string | null;
  previous?: string | null;
  results?: T[];
};

type SupabaseSession = {
  access_token: string;
  refresh_token: string;
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
  };
};

function getSupabaseConfig() {
  return getSharedSupabaseConfig();
}

function normalizeSession(session: SupabaseSession): AuthSession {
  const metadata = session.user?.user_metadata ?? {};
  const firstName = String(metadata.first_name ?? "");
  const lastName = String(metadata.second_name ?? "");
  return {
    access: session.access_token,
    refresh: session.refresh_token,
    user: {
      id: session.user.id,
      username: session.user.email ?? "",
      email: session.user.email ?? "",
      first_name: firstName,
      last_name: lastName,
      full_name: [firstName, lastName].filter(Boolean).join(" "),
      avatar: typeof metadata.avatar_url === "string" ? metadata.avatar_url : undefined,
      metadata,
    },
  };
}

async function supabaseAuthRequest<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const { url, anonKey } = getSupabaseConfig();
  const response = await fetch(`${url}/auth/v1${path}`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const message =
      payload?.msg ?? payload?.message ?? payload?.error_description ?? payload?.error;
    const error = new Error(getUserFacingErrorMessage(message, response.status)) as Error & {
      status?: number;
    };
    error.status = response.status;
    throw error;
  }
  return (await response.json()) as T;
}

export type AuthUser = {
  id: string;
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  role?: string;
  avatar?: string | null;
  metadata?: Record<string, unknown>;
  xp?: number;
  level?: number;
  streak_days?: number;
  courses_completed?: number;
  is_super_admin?: boolean;
};

export type AuthSession = {
  access: string;
  refresh: string;
  user: AuthUser;
};

export type Course = {
  id: string;
  slug: string;
  title: string;
  instructor: string;
  instructorTitle: string;
  category: string;
  level?: "General" | "Beginner" | "Intermediate" | "Advanced";
  duration: string;
  timeframeDays?: number;
  students: number;
  rating: number;
  reviews: number;
  certificate: boolean;
  certificateTemplateId?: CertificateTemplateId;
  price: string;
  image: string;
  thumbnail?: string | null;
  color: string;
  description: string;
  summary?: string;
  progress?: number;
  modules: number;
  lessons: number;
  language?: string;
  instructorBio?: string;
  instructorAvatar?: string | null;
  learningOutcomes?: string[];
  requirements?: string[];
  subtitles?: number;
  introVideoUrl?: string;
  createdAt?: string;
  raw?: Record<string, unknown>;
};

export type CourseInstructor = {
  id: string;
  full_name?: string;
  name?: string;
  first_name?: string;
  second_name?: string;
  headline?: string;
  bio?: string;
  area_of_expertise?: string;
  academic_credentials?: string;
  cv_url?: string | null;
  country?: string;
  socials?: Record<string, unknown>;
  avatar?: string | null;
  avatar_url?: string | null;
  profile_picture?: string | null;
};

export type CourseCategory = {
  id: string;
  name: string;
  slug?: string;
  parent_id?: string | null;
};

export type LearningPathCourse = {
  id: string;
  title: string;
  slug: string;
  summary: string;
  level: string;
};

export type LearningPath = {
  id: string;
  slug: string;
  title: string;
  description: string;
  summary: string;
  category: string;
  duration: string;
  level: string;
  featured: boolean;
  skills: string[];
  position: number;
  courses: LearningPathCourse[];
  course_count: number;
};

export type Certificate = {
  id: string;
  title: string;
  issued: string;
  credentialId: string;
  instructor: string;
  number?: string;
  courseId?: string;
  userId?: string;
  courseSlug?: string;
  certificateTemplateId?: CertificateTemplateId;
  userName?: string;
  issuedAt?: string;
  isValid?: boolean;
  verifyCount?: number;
  lastVerifiedAt?: string | null;
  pdfUrl?: string | null;
  coursePrice?: number;
  certificatePrice?: number;
  certificatePaid?: boolean;
};

export type QuizChoice = {
  id: string;
  label: string;
  value?: string;
  raw?: any;
};

export type QuizQuestion = {
  id: string;
  prompt: string;
  type: string;
  choices: QuizChoice[];
  raw?: any;
};

export type Quiz = {
  id: string;
  title: string;
  description?: string;
  durationMinutes: number;
  attemptSessionId?: string;
  startedAt?: string;
  questions: QuizQuestion[];
  raw?: any;
};

export type BlogPost = {
  id: string;
  title: string;
  summary: string;
  publishedAt?: string;
  slug?: string;
  raw?: any;
};

export type Assignment = {
  id: string;
  title: string;
  course: string;
  due: string;
  status: string;
  type: string;
  raw?: any;
};

function getStorageKey() {
  return "bridge_skills_student_session";
}

function readSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.localStorage.getItem(getStorageKey()) ??
      window.sessionStorage.getItem(getStorageKey());
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

function writeSession(session: AuthSession | null, keepSignedIn?: boolean) {
  if (typeof window === "undefined") return;
  if (session) {
    const persist = keepSignedIn ?? window.localStorage.getItem(getStorageKey()) !== null;
    const storage = persist ? window.localStorage : window.sessionStorage;
    const otherStorage = persist ? window.sessionStorage : window.localStorage;
    storage.setItem(getStorageKey(), JSON.stringify(session));
    otherStorage.removeItem(getStorageKey());
  } else {
    window.localStorage.removeItem(getStorageKey());
    window.sessionStorage.removeItem(getStorageKey());
  }
}

let refreshInFlight: Promise<AuthRefreshResult> | null = null;

function isPublicApiRequest(method: string, path: string) {
  if (method !== "GET") return false;
  const normalizedPath = path.split("?", 1)[0].replace(/\/+$/, "/");
  return (
    normalizedPath === "/health/" ||
    normalizedPath === "/categories/" ||
    normalizedPath === "/certificate-branding/" ||
    normalizedPath === "/features/learning-paths/" ||
    /^\/features\/learning-paths\/[^/]+\/$/.test(normalizedPath) ||
    normalizedPath === "/courses/" ||
    /^\/courses\/[a-zA-Z0-9_-]+\/$/.test(normalizedPath) ||
    /^\/courses\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/rating\/$/i.test(
      normalizedPath,
    ) ||
    /^\/courses\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/$/i.test(normalizedPath) ||
    /^\/courses\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/instructor\/$/i.test(
      normalizedPath,
    ) ||
    /^\/courses\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/modules\/$/i.test(normalizedPath) ||
    /^\/modules\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/lessons\/$/i.test(normalizedPath)
  );
}

export function getStoredSession() {
  return readSession();
}

export function clearStoredSession() {
  writeSession(null);
  redirectToPortalAuth("student");
}

export function isAccessTokenExpired(token: string | undefined) {
  if (!token) return true;
  try {
    const payload = token.split(".")[1];
    if (!payload) return true;
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(
      atob(normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=")),
    );
    return typeof decoded?.exp === "number" && decoded.exp * 1000 <= Date.now() + 30_000;
  } catch {
    return true;
  }
}

async function refreshToken(): Promise<AuthRefreshResult> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = refreshTokenInternal();
  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

async function refreshTokenInternal(): Promise<AuthRefreshResult> {
  const session = readSession();
  if (!session?.refresh) return "rejected";

  const startedAt = performance.now();
  auditAuthEvent("student", "refresh_start", 0);
  try {
    const { url, anonKey } = getSupabaseConfig();
    const refreshResponse = await fetchWithTimeout(
      `${url}/auth/v1/token?grant_type=refresh_token`,
      {
        method: "POST",
        headers: {
          apikey: anonKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refresh_token: session.refresh }),
      },
    );

    if (!refreshResponse.ok) {
      auditAuthEvent(
        "student",
        "refresh_failure",
        Math.round(performance.now() - startedAt),
        refreshResponse.status,
      );
      return isRefreshTokenRejectedStatus(refreshResponse.status) ? "rejected" : "unavailable";
    }

    const data = (await refreshResponse.json()) as SupabaseSession;
    if (data?.access_token) {
      writeSession(normalizeSession(data));
      auditAuthEvent("student", "refresh_success", Math.round(performance.now() - startedAt));
      return "success";
    }
    auditAuthEvent("student", "refresh_failure", Math.round(performance.now() - startedAt));
    return "unavailable";
  } catch (error) {
    if (error instanceof AuthTimeoutError) {
      auditAuthEvent("student", "refresh_timeout", Math.round(performance.now() - startedAt));
    } else {
      auditAuthEvent("student", "refresh_failure", Math.round(performance.now() - startedAt));
    }
    return "unavailable";
  }
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  retried = false,
): Promise<T> {
  const headers = new Headers(init.headers);
  const method = (init.method ?? "GET").toUpperCase();
  const publicRequest = isPublicApiRequest(method, path);
  let session = readSession();

  if (!publicRequest && session?.refresh && isAccessTokenExpired(session.access)) {
    const refreshResult = await refreshToken();
    if (refreshResult === "rejected") {
      clearStoredSession();
      session = null;
    } else if (refreshResult === "unavailable") {
      throw createAuthRefreshUnavailableError();
    } else {
      session = readSession();
    }
  }

  if (!session?.access || isAccessTokenExpired(session.access)) {
    const hadSession = Boolean(session?.access || session?.refresh);
    if (hadSession && !publicRequest) clearStoredSession();
    if (!publicRequest) {
      const message = hadSession
        ? "Your student session has expired. Please sign in again."
        : "Please sign in to access student data.";
      const authError = new Error(message) as Error & { status?: number };
      authError.status = 401;
      throw authError;
    }
  }

  const allowsOptionalAuth = /^\/courses\/[0-9a-f-]{36}\/rating\/$/i.test(
    path.split("?", 1)[0].replace(/\/+$/, "/"),
  );
  if (publicRequest && !allowsOptionalAuth) {
    headers.delete("Authorization");
  } else if (session?.access && !isAccessTokenExpired(session.access)) {
    headers.set("Authorization", `Bearer ${session.access}`);
  }

  if (!headers.has("Content-Type") && init.body && typeof init.body === "string") {
    headers.set("Content-Type", "application/json");
  }

  const url = `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
  const logTiming = startApiRequestTimer("student", method, path);

  try {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers,
      });
    } catch (error) {
      logTiming("network-error");
      console.error(`API connection failed for ${method} ${path}:`, error);
      throw new Error(getUserFacingConnectionErrorMessage());
    }
    logTiming(response.status);

    if (!response.ok) {
      if (response.status === 401 && !retried) {
        const refreshResult = await refreshToken();
        if (refreshResult === "success") {
          return apiRequest<T>(path, init, true);
        }
        if (refreshResult === "rejected") {
          clearStoredSession();
          const authError = new Error(
            "Your student session has expired. Please sign in again.",
          ) as Error & { status?: number };
          authError.status = 401;
          throw authError;
        }
        throw createAuthRefreshUnavailableError();
      }

      let detail = `Request failed with ${response.status}`;
      const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
      if (contentType.includes("text/html")) {
        detail = `The server returned an unexpected error (${response.status}). Please try again later.`;
      } else {
        try {
          const payload = await response.clone().json();
          detail =
            typeof payload === "string"
              ? payload
              : (payload?.detail ?? payload?.message ?? payload?.error ?? JSON.stringify(payload));
        } catch {
          try {
            detail = await response.clone().text();
          } catch {
            detail = `Request failed with ${response.status}`;
          }
        }
      }
      const requestError = new Error(
        getUserFacingErrorMessage(detail, response.status),
      ) as Error & { status?: number };
      requestError.status = response.status;
      throw requestError;
    }

    if (shouldInvalidateEnrollmentsCache(method, path)) invalidateMyEnrollmentsCache();

    if (response.status === 204) {
      return null as T;
    }

    return (await response.json()) as T;
  } catch (error) {
    const status = (error as { status?: number })?.status;
    console.error(`API Request failed for ${path}:`, error);
    throw error;
  }
}

export async function submitClientErrorReport(error: Error): Promise<void> {
  await apiRequest("/errors/", {
    method: "POST",
    body: JSON.stringify({
      application: "student",
      message: error.message,
      stack: error.stack ?? "",
      pathname: window.location.pathname,
    }),
  });
}

const profileRequests = new Map<string, Promise<any>>();

export function getProfile() {
  const session = readSession();
  const userId = String(session?.user?.id ?? "");
  const pending = profileRequests.get(userId);
  if (pending) return pending;

  const request = (async () => {
    const response = await apiRequest<{ profile: any }>("/me/");
    const profile = response.profile;
    const metadata = session?.user?.metadata ?? {};

    return {
      ...profile,
      first_name: metadata.first_name ?? profile?.first_name,
      second_name: metadata.second_name ?? profile?.second_name,
      email: session?.user?.email ?? profile?.email,
      phone: metadata.phone ?? profile?.phone,
      country: metadata.country ?? profile?.country,
      date_of_birth: metadata.date_of_birth ?? profile?.date_of_birth,
      bio: metadata.bio ?? profile?.bio,
      avatar: session?.user?.avatar ?? profile?.avatar ?? null,
    };
  })();
  profileRequests.set(userId, request);
  const clearRequest = () => {
    if (profileRequests.get(userId) === request) profileRequests.delete(userId);
  };
  void request.then(clearRequest, clearRequest);
  return request;
}

async function getProfileSession() {
  let session = readSession();
  if (session?.refresh && (!session.access || isAccessTokenExpired(session.access))) {
    const refreshResult = await refreshToken();
    if (refreshResult === "rejected") {
      clearStoredSession();
      throw new Error("Your student session has expired. Please sign in again.");
    }
    if (refreshResult === "unavailable") throw createAuthRefreshUnavailableError();
    session = readSession();
  }
  if (!session?.access || isAccessTokenExpired(session.access)) {
    if (session?.access || session?.refresh) clearStoredSession();
    throw new Error(
      session
        ? "Your student session has expired. Please sign in again."
        : "Please sign in to upload a profile photo.",
    );
  }
  return session;
}

export async function uploadProfileImage(file: File): Promise<string> {
  const session = await getProfileSession();
  const { url, anonKey } = getSupabaseConfig();
  return uploadProfileImageToStorage({
    file,
    userId: session.user.id,
    supabaseUrl: url,
    anonKey,
    accessToken: session.access,
  });
}

export async function updateProfileAvatar(avatarUrl: string): Promise<string> {
  const session = await getProfileSession();
  const { url, anonKey } = getSupabaseConfig();
  const metadata = await updateSupabaseUserMetadata({
    metadata: { avatar_url: avatarUrl },
    supabaseUrl: url,
    anonKey,
    accessToken: session.access,
  });
  const avatar = metadata.avatar_url;
  if (typeof avatar !== "string" || !avatar) {
    throw new Error("Supabase Auth did not confirm the profile photo URL.");
  }
  session.user.avatar = avatar;
  writeSession(session);
  return avatar;
}

export async function updateProfileField(
  field: string,
  value: string,
): Promise<{ emailPending: boolean }> {
  const session = await getProfileSession();
  if (field === "email") {
    const result = await apiRequest<{
      profile?: { email?: string | null };
      email_change_pending?: boolean;
    }>("/me/", {
      method: "PATCH",
      body: JSON.stringify({ email: value }),
    });
    if (!result.profile) {
      throw new Error("The API did not return the updated profile.");
    }
    const emailPending = Boolean(result.email_change_pending);
    if (!emailPending) {
      if (typeof result.profile.email !== "string") {
        throw new Error("The API did not return the updated email address.");
      }
      session.user.email = result.profile.email;
      writeSession(session);
    }
    return { emailPending };
  }

  const { url, anonKey } = getSupabaseConfig();
  const result = await updateSupabaseUserProfile({
    metadata: { [field]: value },
    supabaseUrl: url,
    anonKey,
    accessToken: session.access,
  });
  session.user.metadata = { ...(session.user.metadata ?? {}), ...result.metadata };
  if (result.email) session.user.email = result.email;
  if (field === "first_name") session.user.first_name = value;
  if (field === "second_name") session.user.last_name = value;
  writeSession(session);
  return { emailPending: false };
}

export async function patchProfile(data: Record<string, any>) {
  try {
    return await apiRequest<any>("/auth/me/", {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  } catch {
    return null;
  }
}

export async function login(email: string, password: string, keepSignedIn = true) {
  const cleanEmail = email.trim();
  if (!cleanEmail || !password) {
    throw new Error("Email and password are required");
  }
  const data = await supabaseAuthRequest<SupabaseSession>("/token?grant_type=password", {
    email: cleanEmail,
    password,
  });
  if (!data.access_token) throw new Error("Sign-in succeeded without an access token.");
  const session = normalizeSession(data);
  writeSession(session, keepSignedIn);
  return session;
}

export async function logout() {
  writeSession(null);
}

export async function register(
  payload: {
    email: string;
    password: string;
    first_name: string;
    second_name: string;
  },
  keepSignedIn = true,
  returnTo?: string,
) {
  const email = payload.email.trim();
  const firstName = payload.first_name.trim();
  const secondName = payload.second_name.trim();
  if (!email || !payload.password || !firstName || !secondName) {
    throw new Error("Email, password, first name, and second name are required.");
  }

  const redirectTo = encodeURIComponent(getConfirmationRedirectUrl(returnTo));
  const data = await supabaseAuthRequest<
    SupabaseSession | { user?: SupabaseSession["user"]; access_token?: string }
  >(`/signup?redirect_to=${redirectTo}`, {
    email,
    password: payload.password,
    data: {
      first_name: firstName,
      second_name: secondName,
    },
  });
  if ("access_token" in data && data.access_token) {
    const session = normalizeSession(data as SupabaseSession);
    writeSession(session, keepSignedIn);
    return session;
  }
  return data;
}

export async function completeSignupEmailConfirmation(hash: string, search: string) {
  const confirmedSession = await verifySignupConfirmation(hash, search);
  const session = normalizeSession(confirmedSession);
  writeSession(session, true);
  return session;
}

export function resendSignupEmail(email: string, returnTo?: string) {
  return resendSignupConfirmation(email, returnTo);
}

function titleCase(value: string) {
  const lower = (value || "").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function formatCourseDuration(value: unknown) {
  const duration = String(value ?? "").trim();
  if (!duration) return "";
  const seconds = Number(duration);
  if (!Number.isFinite(seconds)) return duration;
  if (seconds <= 0) return "";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

function normalizeLevel(value: string | undefined) {
  const level = (value || "beginner").toLowerCase();
  if (level === "general") return "General" as const;
  if (level === "advanced") return "Advanced" as const;
  if (level === "intermediate") return "Intermediate" as const;
  return "Beginner" as const;
}

function deriveThumbVariant(title: string, category: string) {
  const text = `${title} ${category}`.toLowerCase();
  if (text.includes("security") || text.includes("hacking")) return "security";
  if (text.includes("cloud") || text.includes("network")) return "network";
  if (text.includes("design") || text.includes("product")) return "design";
  if (text.includes("ai") || text.includes("machine") || text.includes("learning")) return "ai";
  if (text.includes("code") || text.includes("software") || text.includes("typescript"))
    return "code";
  return "code";
}

function deriveColor(category: string) {
  const name = category?.toLowerCase() ?? "";
  if (name.includes("cloud")) return "#1F6E5C";
  if (name.includes("security")) return "#0D2922";
  if (name.includes("ai") || name.includes("machine")) return "#D4A24E";
  if (name.includes("design")) return "#587267";
  return "#15803D";
}

function normalizeCourseList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value
    .map((entry) => {
      if (typeof entry === "string") return entry.trim();
      if (typeof entry === "object" && entry !== null) {
        const item = entry as { label?: unknown; title?: unknown; description?: unknown };
        return String(item.label ?? item.title ?? item.description ?? "").trim();
      }
      return String(entry ?? "").trim();
    })
    .filter(Boolean);
}

function countEmbeddedLessons(modules: unknown[]) {
  return modules.reduce<number>((count, module) => {
    if (typeof module !== "object" || module === null || !("lessons" in module)) return count;
    return count + (Array.isArray(module.lessons) ? module.lessons.length : 0);
  }, 0);
}

function normalizeCourse(item: any): Course {
  const categoryRelation = Array.isArray(item?.categories)
    ? item.categories[0]
    : item?.categories;
  const category =
    categoryRelation?.name ??
    item?.category?.name ??
    item?.category_name ??
    (typeof item?.category === "string" ? item.category : undefined) ??
    "General";
  const instructorRecord =
    typeof item?.instructor === "object" && item.instructor !== null ? item.instructor : {};
  const instructorProfile =
    typeof instructorRecord?.profile === "object" && instructorRecord.profile !== null
      ? instructorRecord.profile
      : {};
  const instructorNameParts = [
    item?.instructor_first_name ?? instructorRecord?.first_name,
    item?.instructor_second_name ?? instructorRecord?.second_name ?? instructorRecord?.last_name,
  ]
    .filter((part): part is string => typeof part === "string" && Boolean(part.trim()))
    .map((part) => part.trim());
  const instructor =
    instructorRecord?.full_name ??
    instructorRecord?.name ??
    item?.instructor_full_name ??
    item?.instructor_name ??
    (instructorNameParts.length ? instructorNameParts.join(" ") : undefined) ??
    instructorRecord?.username ??
    (typeof item?.instructor === "string" ? item.instructor : "Instructor");
  const instructorDisplayName =
    /^(?:by\s+)?(?:course\s+)?(?:instructor|tutor)$/i.test(String(instructor).trim())
      ? "Tutor"
      : String(instructor).trim();
  const instructorTitle =
    instructorRecord?.headline ?? instructorRecord?.role ?? item?.instructor_title;
  const rawModules = Array.isArray(item?.modules)
    ? item.modules
    : Array.isArray(item?.sections)
      ? item.sections
      : [];
  const embeddedLessonCount = Array.isArray(item?.lessons)
    ? item.lessons.length
    : countEmbeddedLessons(rawModules);
  const reportedLessonValue =
    item?.total_lessons ??
    item?.lesson_count ??
    item?.lessons_count ??
    item?.number_of_lessons ??
    item?.lessons;
  const reportedLessonCount = Array.isArray(reportedLessonValue)
    ? 0
    : Number(reportedLessonValue);
  const lessons = Math.max(
    0,
    Number.isFinite(reportedLessonCount) ? reportedLessonCount : 0,
    embeddedLessonCount,
  );
  const moduleCount =
    Number(
      item?.total_modules ??
        item?.module_count ??
        item?.sections_count ??
        item?.modules_count ??
        rawModules.length,
    ) || 0;
  const students =
    Number(
      item?.total_students ??
        item?.students_count ??
        item?.student_count ??
        item?.students ??
        item?.students_enrolled ??
        item?.enrolled_students ??
        item?.enrollment_count ??
        0,
    ) || 0;
  const rating = Number(item?.avg_rating ?? item?.rating ?? 0) || 0;
  const reviews = Number(item?.total_reviews ?? item?.reviews ?? 0) || 0;
  const currency = String(item?.currency ?? item?.price_currency ?? "").toUpperCase();
  const rawPriceValue = item?.price ?? item?.amount;
  const rawPriceText = String(rawPriceValue ?? "").trim();
  const rawPrice =
    rawPriceValue == null || rawPriceText === "" ? Number.NaN : Number(rawPriceValue);
  const explicitlyFree =
    String(item?.pricing ?? "").toLowerCase() === "free" ||
    item?.is_free === true ||
    rawPriceText.toLowerCase() === "free";
  const price =
    explicitlyFree || (Number.isFinite(rawPrice) && rawPrice === 0)
      ? "Free"
      : Number.isFinite(rawPrice) && rawPrice > 0
        ? `${currency ? `${currency} ` : ""}${rawPrice.toLocaleString()}`
        : "";

  const introVideoUrl =
    item?.intro_video_url ??
    item?.video_url ??
    item?.youtube_url ??
    item?.course_video_url ??
    item?.preview_video_url;
  const progressValue =
    item?.progress ?? item?.progress_percentage ?? item?.completion_percentage ?? item?.completion;
  const timeframeDaysValue = Number(item?.timeframe_days);
  const timeframeDays =
    Number.isFinite(timeframeDaysValue) && timeframeDaysValue > 0
      ? timeframeDaysValue
      : undefined;
  const courseDuration =
    timeframeDays !== undefined
      ? `${timeframeDays} ${timeframeDays === 1 ? "day" : "days"}`
      : formatCourseDuration(
          item?.duration ??
            item?.duration_seconds ??
            item?.course_duration ??
            item?.total_duration ??
            item?.timeframe,
        );

  return {
    id: item?.id ?? item?.slug ?? `${item?.title ?? "course"}-${Math.random()}`,
    slug:
      item?.slug ??
      item?.title
        ?.toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") ??
      "course",
    title: item?.title ?? "",
    instructor: instructorDisplayName || "Tutor",
    instructorTitle: instructorTitle ?? "Course instructor",
    category: String(category),
    level: item?.level ? normalizeLevel(item?.level) : undefined,
    duration: courseDuration,
    timeframeDays,
    students,
    rating,
    reviews,
    certificate: Boolean(item?.has_certificate ?? false),
    certificateTemplateId:
      item?.certificate_template ??
      item?.certificate_template_id ??
      item?.certificateTemplate ??
      undefined,
    price,
    image: deriveThumbVariant(item?.title ?? "", category ?? ""),
    thumbnail:
      item?.thumbnail_url ??
      item?.thumbnail_url_resolved ??
      item?.thumbnail ??
      item?.cover_image ??
      item?.image ??
      null,
    color: deriveColor(category ?? ""),
    description: String(item?.description ?? "").trim() || String(item?.subtitle ?? "").trim(),
    summary: String(item?.summary ?? "").trim() || undefined,
    modules: Math.max(0, moduleCount),
    lessons,
    language: String(item?.language ?? item?.course_language ?? "English").trim() || "English",
    subtitles: Number(item?.subtitle_count ?? item?.subtitles ?? 0) || undefined,
    instructorBio:
      instructorRecord?.bio ?? item?.instructor_bio ?? item?.instructor_description ?? undefined,
    instructorAvatar: resolveTutorAvatar(
      firstTutorAvatarValue(
        instructorRecord?.avatar,
        instructorRecord?.avatar_url,
        instructorRecord?.profile_picture,
        instructorRecord?.profile_image,
        instructorProfile?.avatar,
        instructorProfile?.avatar_url,
        instructorProfile?.profile_picture,
        item?.instructor_avatar,
        item?.instructor_avatar_url,
      ),
    ),
    learningOutcomes: normalizeCourseList(item?.learning_outcomes ?? item?.outcomes),
    requirements: normalizeCourseList(item?.requirements),
    introVideoUrl: introVideoUrl ? String(introVideoUrl) : undefined,
    createdAt: item?.created_at ? String(item.created_at) : undefined,
    progress:
      progressValue === undefined || progressValue === null
        ? undefined
        : normalizeProgress(progressValue),
    raw: item,
  };
}

function normalizeProgress(value: unknown): number {
  if (typeof value === "number" || typeof value === "string") {
    const progress = Number(value);
    return Number.isFinite(progress) ? Math.min(100, Math.max(0, progress)) : 0;
  }
  if (!value || typeof value !== "object") return 0;

  const progress = value as Record<string, unknown>;
  const percentage =
    progress.percentage ??
    progress.progress_percentage ??
    progress.completion_percentage ??
    progress.completed_percentage ??
    progress.percent ??
    progress.progress ??
    progress.completion;
  if (percentage !== undefined && percentage !== null) return normalizeProgress(percentage);

  const completed = Number(
    progress.completed_lessons ?? progress.lessons_completed ?? progress.completed,
  );
  const total = Number(progress.total_lessons ?? progress.lessons_total ?? progress.total);
  if (Number.isFinite(completed) && Number.isFinite(total) && total > 0) {
    return Math.min(100, Math.max(0, (completed / total) * 100));
  }
  return 0;
}

function normalizeQuizChoice(choice: any): QuizChoice {
  if (choice == null) {
    return { id: String(Math.random()), label: "Unknown", raw: choice };
  }

  const label =
    typeof choice === "string"
      ? choice
      : (choice?.label ?? choice?.text ?? choice?.name ?? String(choice));
  const id =
    typeof choice === "string"
      ? choice
      : (choice?.id?.toString() ?? choice?.value?.toString() ?? label);

  return {
    id,
    label,
    value: choice?.value ?? choice?.id,
    raw: choice,
  };
}

function normalizeQuizQuestion(item: any): QuizQuestion {
  const choices = Array.isArray(item?.answers)
    ? item.answers.map(normalizeQuizChoice)
    : Array.isArray(item?.choices)
      ? item.choices.map(normalizeQuizChoice)
      : Array.isArray(item?.options)
        ? item.options.map(normalizeQuizChoice)
        : [];

  return {
    id: item?.id?.toString() ?? item?.question?.toString() ?? `question-${Math.random()}`,
    prompt: item?.question ?? item?.prompt ?? item?.text ?? "Question",
    type: item?.type ?? (choices.length ? "multiple_choice" : "open_ended"),
    choices,
    raw: item,
  };
}

function normalizeQuiz(item: any): Quiz {
  return {
    id: item?.id?.toString() ?? item?.slug ?? `${item?.title ?? "quiz"}-${Math.random()}`,
    title: item?.title ?? item?.name ?? "Quick check",
    description: item?.description ?? item?.summary ?? "",
    durationMinutes: Number(item?.duration_minutes ?? item?.durationMinutes ?? 10),
    attemptSessionId: item?.attempt_session_id ?? item?.attemptSessionId,
    startedAt: item?.started_at ?? item?.startedAt,
    questions: Array.isArray(item?.questions) ? item.questions.map(normalizeQuizQuestion) : [],
    raw: item,
  };
}

function normalizeBlogPost(item: any): BlogPost {
  return {
    id: item?.id?.toString() ?? item?.slug ?? `${item?.title ?? "post"}-${Math.random()}`,
    title: item?.title ?? item?.headline ?? "Blog post",
    summary: item?.summary ?? item?.excerpt ?? item?.description ?? "",
    publishedAt: item?.published_at ?? item?.date ?? item?.created_at,
    slug: item?.slug,
    raw: item,
  };
}

function normalizeAssignment(item: any): Assignment {
  return {
    id: item?.id?.toString() ?? `${item?.title ?? "assignment"}-${Math.random()}`,
    title: item?.title ?? item?.name ?? "Assignment",
    course: item?.course?.title ?? item?.course ?? item?.course_name ?? "Course",
    due: item?.due_date ?? item?.due ?? item?.deadline ?? "TBD",
    status: item?.status ?? item?.state ?? "Pending",
    type: item?.type ?? item?.assignment_type ?? "Task",
    raw: item,
  };
}

// ===================== COURSE FUNCTIONS =====================

const COURSE_CATALOG_CACHE_TTL_MS = 5 * 60_000;
const ENROLLMENTS_CACHE_TTL_MS = 5 * 60_000;
const courseListRequests = new Map<string, Promise<Course[]>>();
const courseListCache = new Map<string, { courses: Course[]; expiresAt: number }>();
let categoriesRequest: Promise<CourseCategory[]> | null = null;
let categoriesCache: { categories: CourseCategory[]; expiresAt: number } | null = null;
const enrollmentsPayloadRequests = new Map<string, Promise<ApiEnvelope<any> | any>>();
const enrollmentsPayloadCache = new Map<
  string,
  { payload: ApiEnvelope<any> | any; expiresAt: number }
>();
const enrollmentPayloadVersions = new Map<string, number>();
const courseCatalogStatsRequests = new Map<
  string,
  Promise<{ lessonCount: number; duration: string }>
>();
const courseCatalogStatsCache = new Map<
  string,
  { stats: { lessonCount: number; duration: string }; expiresAt: number }
>();

function shouldInvalidateEnrollmentsCache(method: string, path: string): boolean {
  if (method === "GET") return false;
  const normalizedPath = path.split("?", 1)[0].replace(/\/+$/, "/");
  return (
    normalizedPath === "/enrollments/" ||
    /^\/enrollments\/[^/]+\/withdraw\/$/.test(normalizedPath) ||
    /^\/enrollments\/[^/]+\/tasks\/[^/]+\/$/.test(normalizedPath) ||
    /^\/lessons\/[^/]+\/complete\/$/.test(normalizedPath) ||
    /^\/quizzes\/[^/]+\/attempts\/$/.test(normalizedPath) ||
    /^\/assignments\/[^/]+\/submissions\/$/.test(normalizedPath) ||
    /^\/payments\/[^/]+\/$/.test(normalizedPath)
  );
}

function invalidateMyEnrollmentsCache(): void {
  const userId = String(readSession()?.user?.id ?? "");
  if (!userId) return;
  enrollmentPayloadVersions.set(userId, (enrollmentPayloadVersions.get(userId) ?? 0) + 1);
  enrollmentsPayloadCache.delete(userId);
  enrollmentsPayloadRequests.delete(userId);
}

function getCourseLearnerCounts(enrollmentPayload: unknown): Map<string, number> {
  const enrollmentRecords = Array.isArray(enrollmentPayload)
    ? enrollmentPayload
    : ((enrollmentPayload as any)?.results ??
      (enrollmentPayload as any)?.enrollments ??
      (enrollmentPayload as any)?.data ??
      []);
  const learnerIdsByCourse = new Map<string, Set<string>>();
  for (const enrollment of enrollmentRecords as any[]) {
    if (enrollment?.withdrawn_at) continue;
    const course = enrollment?.course;
    const courseId = String(
      enrollment?.course_id ??
        (typeof course === "object" ? course?.id : "") ??
        enrollment?.enrolled_course_id ??
        "",
    );
    if (!courseId) continue;
    const status = String(enrollment?.status ?? "active").toLowerCase();
    if (["expired", "cancelled", "dropped", "withdrawn"].includes(status)) continue;
    const user = enrollment?.user;
    const learnerId = String(
      enrollment?.user_id ??
        (typeof user === "object" ? user?.id : "") ??
        enrollment?.student_id ??
        "",
    );
    if (!learnerId) continue;
    if (!learnerIdsByCourse.has(courseId)) learnerIdsByCourse.set(courseId, new Set());
    learnerIdsByCourse.get(courseId)!.add(learnerId);
  }
  return new Map(
    [...learnerIdsByCourse].map(([courseId, learnerIds]) => [courseId, learnerIds.size]),
  );
}

export function getCourses(query?: string | URLSearchParams): Promise<Course[]> {
  const queryString = query ? `?${String(query).replace(/^\?/, "")}` : "";
  return (async () => {
    const [payload, enrollmentPayload] = await Promise.all([
      apiRequest<ApiEnvelope<any> | any>(`/courses/${queryString}`),
      apiRequest<ApiEnvelope<any> | any>(`/enrollments/`).catch(() => null),
    ]);
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    const learnerCountsByCourse = getCourseLearnerCounts(enrollmentPayload);
    return (list as any[])
      .filter((item) => String(item?.status ?? "").toLowerCase() !== "withdrawn")
      .map((item) => {
      const course = normalizeCourse(item);
      const count = learnerCountsByCourse.get(course.id);
      return count !== undefined ? { ...course, students: count } : course;
    });
  })();
}

export function getCategories(): Promise<CourseCategory[]> {
  if (categoriesCache && categoriesCache.expiresAt > Date.now())
    return Promise.resolve(categoriesCache.categories);
  if (!categoriesRequest) {
    categoriesRequest = (async () => {
      const payload = await apiRequest<ApiEnvelope<unknown> | unknown[]>("/categories/");
      const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
      return list.flatMap((value) => {
        if (typeof value !== "object" || value === null) return [];
        const category = value as Record<string, unknown>;
        if (typeof category.name !== "string" || !category.name.trim()) return [];
        return [
          {
            id: String(category.id ?? category.slug ?? category.name),
            name: category.name.trim(),
            slug: typeof category.slug === "string" ? category.slug : undefined,
            parent_id: typeof category.parent_id === "string" ? category.parent_id : null,
          },
        ];
      });
    })()
      .then((categories) => {
        categoriesCache = {
          categories,
          expiresAt: Date.now() + COURSE_CATALOG_CACHE_TTL_MS,
        };
        return categories;
      })
      .finally(() => {
        categoriesRequest = null;
        });
  }
  return categoriesRequest;
}

export async function getCourse(courseId: string): Promise<Course> {
  const [payload, enrollmentPayload] = await Promise.all([
    apiRequest<any>(`/courses/${encodeURIComponent(courseId)}/`),
    getStoredSession()?.access ? apiRequest<any>("/enrollments/").catch(() => null) : null,
  ]);
  const course = normalizeCourse(payload?.course ?? payload);
  const learnerCount = getCourseLearnerCounts(enrollmentPayload).get(course.id);
  return learnerCount === undefined ? course : { ...course, students: learnerCount };
}

export async function getCourseInstructor(courseId: string): Promise<CourseInstructor> {
  const payload = await apiRequest<{ instructor?: CourseInstructor }>(
    `/courses/${encodeURIComponent(courseId)}/instructor/`,
  );
  if (!payload.instructor) {
    throw new Error("The API did not return instructor details for this course.");
  }
  const instructor = payload.instructor;
  const instructorRecord = instructor as CourseInstructor & Record<string, unknown>;
  const profile =
    typeof instructorRecord.profile === "object" && instructorRecord.profile !== null
      ? (instructorRecord.profile as Record<string, unknown>)
      : {};
  const user =
    typeof instructorRecord.user === "object" && instructorRecord.user !== null
      ? (instructorRecord.user as Record<string, unknown>)
      : {};
  const avatar = resolveTutorAvatar(
    firstTutorAvatarValue(
      instructor.avatar,
      instructor.avatar_url,
      instructor.profile_picture,
      instructorRecord.profile_image,
      profile.avatar,
      profile.avatar_url,
      profile.profile_picture,
      user.avatar,
      user.avatar_url,
      user.profile_picture,
    ),
  );
  return {
    ...instructor,
    avatar,
  };
}

// ===================== ENROLLMENT FUNCTIONS =====================

export type StudentWeeklyPlanWeek = {
  week_number: number;
  title: string;
  focus: string;
  tasks: {
    id: string;
    title: string;
    module_id?: string;
    lesson_id?: string;
  }[];
};

export type StudentEnrollment = {
  id: string;
  course: Course | null;
  status: string;
  progress?: number;
  enrolledAt?: string;
  attemptNumber?: number;
  timeframeDays?: number;
  weeklyPlanTotalWeeks?: number;
  originalDeadlineAt?: string;
  completionDurationDays?: number | null;
  completionTiming?: "early" | "on_time" | "late" | null;
  expiresAt?: string;
  completedAt?: string | null;
  weeklyPlan: StudentWeeklyPlanWeek[];
  completedTaskIds: string[];
};

export type StudentClassmate = {
  user_id: string;
  full_name: string;
  avatar: string | null;
  xp_total: number;
  rank: number;
  is_me: boolean;
};

export type StudentClassroom = {
  course_id: string;
  course_title: string;
  members: StudentClassmate[];
};

export async function getMyEnrollments(availableCourses?: Course[] | Promise<Course[]>) {
  const [payload, courses] = await Promise.all([
    getEnrollmentPayload(),
    availableCourses ? Promise.resolve(availableCourses) : getCourses(),
  ]);
  const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
  return (list as any[])
    .filter((item) => {
      const status = String(item?.status ?? "").trim().toLowerCase();
      return status !== "withdrawn" && !item?.withdrawn_at;
    })
    .map((item) => {
    const rawCourse =
      item?.course ?? item?.course_detail ?? item?.course_data ?? item?.enrolled_course;
    const courseData = rawCourse && typeof rawCourse === "object" ? rawCourse : null;
    const courseId =
      item?.course_id ?? (typeof rawCourse === "string" ? rawCourse : courseData?.id);
    const listedCourse = courses.find((candidate) => candidate.id === courseId);
    const course = courseData
      ? normalizeCourse({
          ...(listedCourse?.raw ?? {}),
          ...courseData,
          thumbnail_url:
            courseData.thumbnail_url ??
            courseData.thumbnail_url_resolved ??
            courseData.thumbnail ??
            listedCourse?.thumbnail,
        })
      : (listedCourse ?? null);
    const progressValue =
      item?.progress ??
      item?.progress_percentage ??
      item?.completion_percentage ??
      item?.completion ??
      courseData?.progress ??
      courseData?.progress_percentage ??
      courseData?.completion_percentage;
    return {
      id: String(item?.id ?? ""),
      course,
      status: item?.status ?? "Active",
      progress:
        progressValue === undefined || progressValue === null
          ? undefined
          : normalizeProgress(progressValue),
      enrolledAt: item?.starts_at ?? item?.enrolled_at ?? item?.created_at,
      attemptNumber: Number(item?.attempt_number ?? 1),
      timeframeDays: Number(item?.timeframe_days ?? 30),
      weeklyPlanTotalWeeks: Number(item?.weekly_plan_total_weeks ?? item?.weekly_plan?.length ?? 0),
      originalDeadlineAt: item?.original_deadline_at,
      completionDurationDays:
        item?.completion_duration_days == null ? null : Number(item.completion_duration_days),
      completionTiming: item?.completion_timing ?? null,
      expiresAt: item?.expires_at,
      completedAt: item?.completed_at ?? null,
      weeklyPlan: Array.isArray(item?.weekly_plan) ? item.weekly_plan : [],
      completedTaskIds: Array.isArray(item?.completed_task_ids)
        ? item.completed_task_ids.map(String)
        : [],
    } satisfies StudentEnrollment;
    });
}

function getEnrollmentPayload(): Promise<ApiEnvelope<any> | any> {
  const userId = String(readSession()?.user?.id ?? "");
  if (!userId) return apiRequest<ApiEnvelope<any> | any>("/enrollments/");

  const cached = enrollmentsPayloadCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.payload);
  if (cached) enrollmentsPayloadCache.delete(userId);

  const pending = enrollmentsPayloadRequests.get(userId);
  if (pending) return pending;

  const version = enrollmentPayloadVersions.get(userId) ?? 0;
  const request = apiRequest<ApiEnvelope<any> | any>("/enrollments/")
    .then((payload) => {
      if ((enrollmentPayloadVersions.get(userId) ?? 0) === version) {
        enrollmentsPayloadCache.set(userId, {
          payload,
          expiresAt: Date.now() + ENROLLMENTS_CACHE_TTL_MS,
        });
      }
      return payload;
    })
    .finally(() => {
      if (enrollmentsPayloadRequests.get(userId) === request)
        enrollmentsPayloadRequests.delete(userId);
    });
  enrollmentsPayloadRequests.set(userId, request);
  return request;
}

export async function setWeeklyTaskProgress(
  enrollmentId: string,
  taskId: string,
  completed: boolean,
) {
  return await apiRequest<{ task_progress: unknown }>(
    `/enrollments/${encodeURIComponent(enrollmentId)}/tasks/${encodeURIComponent(taskId)}/`,
    {
      method: "PATCH",
      body: JSON.stringify({ completed }),
    },
  );
}

export async function checkCourseEnrollment(courseSlug: string) {
  try {
    return await apiRequest<any>(`/enrollments/${courseSlug}/check/`);
  } catch {
    return null;
  }
}

// ===================== CERTIFICATE FUNCTIONS =====================

export async function getMyCertificates(): Promise<Certificate[]> {
  const payload = await apiRequest<ApiEnvelope<any> | any>("/certificates/");
  const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
  return (list as any[]).map((item, index) => ({
    id: String(item?.id ?? `${index}`),
    title:
      item?.course_title ??
      item?.course?.title ??
      (item?.course_id ? `Course ${String(item.course_id).slice(0, 8)}` : "Course certificate"),
    issued: item?.issued_at
      ? new Date(item.issued_at).toLocaleDateString("en-US", { month: "short", year: "numeric" })
      : "Recent",
    credentialId: String(item?.id ?? `${index}`),
    instructor: "TechBridge Skills Hub",
    courseSlug: item?.course_slug ?? item?.course?.slug ?? undefined,
    certificateTemplateId:
      item?.certificate_template ??
      item?.course?.certificate_template ??
      item?.course?.certificate_template_id ??
      item?.course?.certificateTemplate ??
      undefined,
    userName:
      item?.user_name ??
      item?.student_name ??
      item?.user?.full_name ??
      [item?.user?.first_name, item?.user?.second_name].filter(Boolean).join(" ") ??
      undefined,
    issuedAt: item?.issued_at ?? undefined,
    courseId: String(item?.course_id ?? item?.course?.id ?? ""),
    userId: String(item?.user_id ?? item?.user?.id ?? ""),
    coursePrice: Number(item?.course_price ?? 0),
    certificatePrice: Number(item?.certificate_price ?? 0),
    certificatePaid: Boolean(item?.certificate_paid),
  }));
}

export async function checkCertificateDownloadAccess(certificateId: string) {
  return apiRequest<{ allowed: boolean; included: boolean }>(
    `/certificates/${encodeURIComponent(certificateId)}/download-access/`,
  );
}

export function getCertificateQrUrl(certificateId: string): string {
  const apiBase =
    API_BASE.startsWith("/") && typeof window !== "undefined"
      ? `${window.location.origin}${API_BASE}`
      : API_BASE;
  return `${apiBase}/certificates/${encodeURIComponent(certificateId)}/qr/`;
}

export async function getCertificateBranding(): Promise<CertificateBranding> {
  const response = await apiRequest<{ branding: CertificateBranding }>("/certificate-branding/");
  return response.branding;
}

// ===================== WISHLIST FUNCTIONS =====================

export async function getWishlistCourses(): Promise<Course[]> {
  const payload = await apiRequest<ApiEnvelope<any> | any>("/courses/wishlist/");
  const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
  return (list as any[]).map((item) => normalizeCourse(item?.course ?? item));
}

// ===================== FEATURES FUNCTIONS =====================

export async function getLearningPaths(): Promise<LearningPath[]> {
  const payload = await apiRequest<ApiEnvelope<LearningPath> | LearningPath[]>(
    "/features/learning-paths/",
  );
  return Array.isArray(payload) ? payload : (payload.results ?? []);
}

export async function getLearningPath(slug: string): Promise<LearningPath> {
  const payload = await apiRequest<{ path: LearningPath }>(
    `/features/learning-paths/${encodeURIComponent(slug)}/`,
  );
  return payload.path;
}

export async function getJobs(type?: string) {
  const query = type ? `?type=${encodeURIComponent(type)}` : "";
  const payload = await apiRequest<ApiEnvelope<any> | any>(`/features/jobs/${query}`);
  return (Array.isArray(payload) ? payload : (payload?.results ?? [])) as any[];
}

export async function getScholarships() {
  const payload = await apiRequest<ApiEnvelope<any> | any>("/features/scholarships/");
  return (Array.isArray(payload) ? payload : (payload?.results ?? [])) as any[];
}

// ===================== BLOG FUNCTIONS =====================

export async function getBlogPosts(query?: string | URLSearchParams): Promise<BlogPost[]> {
  try {
    const queryText = query ? String(query).replace(/^\?/, "") : "";
    const payload = await apiRequest<ApiEnvelope<any> | any>(
      `/blog/${queryText ? `?${queryText}` : ""}`,
    );
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    return (list as any[]).map(normalizeBlogPost);
  } catch {
    return [];
  }
}

export async function getBlogPost(slug: string): Promise<BlogPost> {
  const payload = await apiRequest<any>(`/blog/${encodeURIComponent(slug)}/`);
  return normalizeBlogPost(payload);
}

// ===================== ASSIGNMENT FUNCTIONS =====================

export async function getAssignments(): Promise<Assignment[]> {
  const payload = await apiRequest<ApiEnvelope<any> | any>("/assignments/");
  const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
  return (list as any[]).map(normalizeAssignment);
}

// ===================== NOTIFICATION FUNCTIONS =====================

export async function getNotifications() {
  const payload = await apiRequest<ApiEnvelope<any> | any>("/notifications/");
  return (Array.isArray(payload) ? payload : (payload?.results ?? [])) as any[];
}

export async function markNotificationsRead() {
  return await apiRequest<any>("/notifications/read/", { method: "POST" });
}

// ===================== GAMIFICATION FUNCTIONS =====================

export async function getGamificationSummary() {
  return apiRequest<any>("/gamification/badges/mine/");
}

export async function getLeaderboard() {
  const payload = await apiRequest<any>("/gamification/leaderboard/");
  const leaderboard = Array.isArray(payload)
    ? payload
    : (payload?.results ?? payload?.leaderboard ?? payload?.users ?? []);
  return Array.isArray(leaderboard) ? leaderboard : [];
}

// ===================== QUIZ FUNCTIONS =====================

export async function getQuizzesForCourse(courseSlug: string): Promise<Quiz[]> {
  const modules = await getCourseModules(courseSlug);
  const lessonQuizzes = await Promise.all(
    modules.flatMap((module: any) =>
      (module.lessons ?? []).map((lesson: any) => getQuizzesForLesson(lesson.id)),
    ),
  );
  return lessonQuizzes.flat();
}

export async function getQuizzesForLesson(lessonId: string): Promise<Quiz[]> {
  const payload = await apiRequest<any>(`/lessons/${encodeURIComponent(lessonId)}/quizzes/`);
  const list = Array.isArray(payload) ? payload : (payload?.results ?? payload?.quizzes ?? []);
  return list.map((quiz: any) => normalizeQuiz(quiz));
}

export async function getQuiz(quizId: string): Promise<Quiz | null> {
  const [detailPayload, questionsPayload] = await Promise.all([
    apiRequest<any>(`/quizzes/${encodeURIComponent(quizId)}/`),
    apiRequest<any>(`/quizzes/${encodeURIComponent(quizId)}/questions/`),
  ]);
  const detail = detailPayload?.quiz ?? detailPayload;
  const questions = Array.isArray(questionsPayload)
    ? questionsPayload
    : (questionsPayload?.results ?? questionsPayload?.questions ?? []);
  const sessionPayload = await apiRequest<any>(
    `/quizzes/${encodeURIComponent(quizId)}/attempts/start/`,
    { method: "POST" },
  );
  const attemptSession = sessionPayload?.attempt_session ?? sessionPayload;
  const attemptSessionId = String(attemptSession?.id ?? "");
  const startedAt = String(attemptSession?.started_at ?? "");
  if (!attemptSessionId || !startedAt) {
    throw new Error("The API did not return a timed quiz attempt session.");
  }
  return normalizeQuiz({
    ...detail,
    questions,
    attempt_session_id: attemptSessionId,
    started_at: startedAt,
    duration_minutes: attemptSession?.duration_minutes ?? detail?.duration_minutes,
  });
}

export async function submitQuizAnswers(
  quizId: string,
  answers: Record<string, unknown>,
  attemptSessionId: string,
) {
  const payload = await apiRequest<any>(`/quizzes/${encodeURIComponent(quizId)}/attempts/`, {
    method: "POST",
    body: JSON.stringify({ answers, attempt_session_id: attemptSessionId }),
  });
  return payload?.attempt ?? payload;
}

export async function getQuizAttempts(quizId: string) {
  const payload = await apiRequest<any>(`/quizzes/${encodeURIComponent(quizId)}/attempts/`);
  return Array.isArray(payload) ? payload : (payload?.results ?? payload?.attempts ?? []);
}

// ===================== PAYMENT FUNCTIONS =====================

export async function getPaymentHistory() {
  const payload = await apiRequest<any>("/payments/history/");
  return (Array.isArray(payload) ? payload : (payload?.results ?? [])) as any[];
}

export async function initiatePayment(provider: "makypay", payload: Record<string, unknown>) {
  return apiRequest<any>(`/payments/${provider}/`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getPaymentStatus(reference: string) {
  return apiRequest<any>(`/payments/${encodeURIComponent(reference)}/status/`);
}

export type ForumDiscussion = {
  id: string;
  title: string;
  forum_id?: string;
  profile_image?: string | null;
  created_at?: string;
  updated_at?: string;
  created_by?: string;
  raw?: unknown;
};

export type CourseForum = {
  id: string;
  course_id?: string;
  raw?: unknown;
};

export type ForumPost = {
  id: string;
  discussion_id?: string;
  user_id?: string;
  body: string;
  parent_id?: string | null;
  created_at?: string;
  raw?: unknown;
};

export async function getCourseForum(courseId: string): Promise<CourseForum> {
  const payload = await apiRequest<any>(`/courses/${encodeURIComponent(courseId)}/forum/`);
  const forum = payload?.forum ?? payload;
  const id = String(forum?.id ?? forum?.forum_id ?? "");
  if (!id) throw new Error("The API did not return a forum for this course.");
  return {
    id,
    course_id: forum?.course_id ? String(forum.course_id) : courseId,
    raw: forum,
  };
}

export async function getForumDiscussions(forumId: string): Promise<ForumDiscussion[]> {
  const payload = await apiRequest<any>(`/forums/${encodeURIComponent(forumId)}/discussions/`);
  const list = Array.isArray(payload) ? payload : (payload?.results ?? payload?.discussions ?? []);
  return list.map((item: any) => ({
    id: String(item?.id ?? ""),
    title: String(item?.title ?? "Discussion"),
    forum_id: item?.forum_id ? String(item.forum_id) : undefined,
    profile_image: item?.profile_image ?? null,
    created_at: item?.created_at,
    updated_at: item?.updated_at,
    created_by: item?.created_by ? String(item.created_by) : undefined,
    raw: item,
  }));
}

export async function createForumDiscussion(forumId: string, title: string) {
  return apiRequest<any>(`/forums/${encodeURIComponent(forumId)}/discussions/`, {
    method: "POST",
    body: JSON.stringify({ title }),
  });
}

export async function getForumDiscussion(discussionId: string): Promise<ForumDiscussion> {
  const payload = await apiRequest<any>(`/discussions/${encodeURIComponent(discussionId)}/`);
  const item = payload?.discussion ?? payload;
  const id = String(item?.id ?? "");
  if (!id) throw new Error("The API did not return this discussion.");
  return {
    id,
    title: String(item?.title ?? "Discussion"),
    forum_id: item?.forum_id
      ? String(item.forum_id)
      : item?.forum?.id
        ? String(item.forum.id)
        : undefined,
    profile_image: item?.profile_image ?? null,
    created_at: item?.created_at,
    updated_at: item?.updated_at,
    created_by: item?.created_by ? String(item.created_by?.id ?? item.created_by) : undefined,
    raw: item,
  };
}

export async function getDiscussionPosts(discussionId: string): Promise<ForumPost[]> {
  const payload = await apiRequest<any>(`/discussions/${encodeURIComponent(discussionId)}/posts/`);
  const list = Array.isArray(payload) ? payload : (payload?.results ?? payload?.posts ?? []);
  return list.map((item: any) => ({
    id: String(item?.id ?? ""),
    discussion_id: item?.discussion_id ? String(item.discussion_id) : undefined,
    user_id: item?.user_id
      ? String(item.user_id?.id ?? item.user_id)
      : item?.user?.id
        ? String(item.user.id)
        : undefined,
    body: String(item?.body ?? item?.content ?? ""),
    parent_id: item?.parent_id ? String(item.parent_id) : null,
    created_at: item?.created_at,
    raw: item,
  }));
}

export async function createDiscussionPost(discussionId: string, body: string, parentId?: string) {
  return apiRequest<any>(`/discussions/${encodeURIComponent(discussionId)}/posts/`, {
    method: "POST",
    body: JSON.stringify(parentId ? { body, parent_id: parentId } : { body }),
  });
}

export async function updateForumDiscussion(discussionId: string, title: string) {
  return apiRequest<any>(`/discussions/${encodeURIComponent(discussionId)}/`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  });
}

export async function deleteForumDiscussion(discussionId: string) {
  return apiRequest<any>(`/discussions/${encodeURIComponent(discussionId)}/`, {
    method: "DELETE",
  });
}

export async function updateDiscussionPost(postId: string, body: string) {
  return apiRequest<any>(`/posts/${encodeURIComponent(postId)}/`, {
    method: "PATCH",
    body: JSON.stringify({ body }),
  });
}

export async function deleteDiscussionPost(postId: string) {
  return apiRequest<any>(`/posts/${encodeURIComponent(postId)}/`, {
    method: "DELETE",
  });
}

// ===================== LESSON FUNCTIONS =====================

export type LessonComment = {
  id: string;
  description: string;
  user_id: string;
  lesson_id: string;
  created_at: string;
  updated_at: string;
};

export async function getLessonComments(lessonId: string): Promise<LessonComment[]> {
  const payload = await apiRequest<{ results?: LessonComment[] }>(
    `/lessons/${encodeURIComponent(lessonId)}/comments/`,
  );
  if (!Array.isArray(payload?.results)) {
    throw new Error("The API returned an invalid lesson comments response.");
  }
  return payload.results;
}

export async function postLessonComment(
  lessonId: string,
  description: string,
): Promise<LessonComment> {
  const payload = await apiRequest<{ comment?: LessonComment }>(
    `/lessons/${encodeURIComponent(lessonId)}/comments/`,
    {
      method: "POST",
      body: JSON.stringify({ description }),
    },
  );
  if (!payload?.comment) {
    throw new Error("The API did not return the saved lesson comment.");
  }
  return payload.comment;
}

export async function markLessonComplete(lessonId: string) {
  return apiRequest<any>(`/lessons/${encodeURIComponent(lessonId)}/complete/`, {
    method: "POST",
  });
}

export async function getLessonProgress() {
  const payload = await apiRequest<any>("/lesson-progress/");
  return Array.isArray(payload) ? payload : (payload?.results ?? payload?.progress ?? []);
}

// ===================== USER FUNCTIONS =====================

export async function getMeStats() {
  return getStudentAnalytics();
}

export async function getStudentAnalytics() {
  const payload = await apiRequest<any>("/analytics/student/");
  return payload?.analytics ?? payload;
}

export async function getStudentClassrooms(): Promise<StudentClassroom[]> {
  const payload = await apiRequest<{ courses?: StudentClassroom[] }>(
    "/analytics/student/classmates/",
  );
  if (!Array.isArray(payload?.courses)) {
    throw new Error("The API returned an invalid classmates response.");
  }
  return payload.courses;
}

export async function getStudentXp() {
  const payload = await apiRequest<any>("/xp/");
  return {
    events: Array.isArray(payload) ? payload : (payload?.results ?? []),
    totalPoints: Number(payload?.total_points ?? 0),
  };
}

export async function getModuleAssignments(moduleId: string) {
  const payload = await apiRequest<any>(`/modules/${encodeURIComponent(moduleId)}/assignments/`);
  return Array.isArray(payload) ? payload : (payload?.results ?? payload?.assignments ?? []);
}

export async function getAssignmentSubmissions(assignmentId: string) {
  const payload = await apiRequest<any>(
    `/assignments/${encodeURIComponent(assignmentId)}/submissions/`,
  );
  return Array.isArray(payload) ? payload : (payload?.results ?? payload?.submissions ?? []);
}

export async function submitAssignment(assignmentId: string, uploadUrl: string) {
  return apiRequest<any>(`/assignments/${encodeURIComponent(assignmentId)}/submissions/`, {
    method: "POST",
    body: JSON.stringify({ upload_url: uploadUrl }),
  });
}

export async function uploadAssignmentSubmission(assignmentId: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<any>(`/assignments/${encodeURIComponent(assignmentId)}/submissions/`, {
    method: "POST",
    body: formData,
  });
}

export async function getAssignmentSubmissionDownloadUrl(submissionId: string): Promise<string> {
  const payload = await apiRequest<{ download_url?: string }>(
    `/assignment-submissions/${encodeURIComponent(submissionId)}/download/`,
  );
  if (!payload?.download_url) {
    throw new Error("The API did not return a submission download URL.");
  }
  return payload.download_url;
}

export async function getMe() {
  return getProfile();
}

// ===================== COURSE MODULES =====================

function readApiItems(payload: any, key: string) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.results)) return payload.results;
  return Array.isArray(payload?.[key]) ? payload[key] : [];
}

export async function getCourseModules(courseId: string) {
  const payload = await apiRequest<any>(`/courses/${encodeURIComponent(courseId)}/modules/`);
  const modules = readApiItems(payload, "modules");
  return Promise.all(
    modules.map(async (module: any, index: number) => {
      const moduleId = String(module?.id ?? "");
      const lessonRecords = Array.isArray(module?.lessons)
        ? module.lessons
        : moduleId
          ? readApiItems(
              await apiRequest<any>(`/modules/${encodeURIComponent(moduleId)}/lessons/`),
              "lessons",
            )
          : [];
      const lessons = lessonRecords.map(
        (lesson: any, lessonIndex: number) => {
          const type = String(lesson?.type ?? "Video").toLowerCase();
          const contentUrl = String(lesson?.content_url ?? "");
          return {
            ...lesson,
            id: String(lesson?.id ?? ""),
            title: lesson?.title ?? `Lesson ${lessonIndex + 1}`,
            type: type === "pdf" || type === "ppt" || type === "word" ? "document" : type,
            lesson_order: Number(lesson?.position ?? lessonIndex + 1),
            video_url: type === "video" ? contentUrl : "",
            audio_file: type === "audio" ? contentUrl : "",
            pdf_file: type === "pdf" ? contentUrl : "",
            ppt_file: type === "ppt" ? contentUrl : "",
            word_file: type === "word" ? contentUrl : "",
            content: typeof lesson?.notes?.text === "string" ? lesson.notes.text : "",
            description:
              typeof lesson?.notes?.description === "string" ? lesson.notes.description : "",
            xp_value: Number(lesson?.xp_value ?? 0),
            completed: Boolean(lesson?.completed_at ?? lesson?.completed),
          };
        },
      );
      return {
        ...module,
        id: moduleId,
        title: module?.title ?? `Module ${index + 1}`,
        module_order: Number(module?.position ?? index + 1),
        lessons,
      };
    }),
  );
}

function lessonDurationSeconds(lesson: any): number {
  const seconds = Number(lesson?.duration_seconds);
  if (Number.isFinite(seconds) && seconds > 0) return seconds;
  const minutes = Number(lesson?.duration_minutes);
  if (Number.isFinite(minutes) && minutes > 0) return minutes * 60;
  const hours = Number(lesson?.duration_hours);
  if (Number.isFinite(hours) && hours > 0) return hours * 3600;

  const value = String(lesson?.duration ?? "").trim();
  const numericValue = Number(value);
  if (Number.isFinite(numericValue) && numericValue > 0) return numericValue;

  let totalSeconds = 0;
  const parts = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m)/gi;
  let match: RegExpExecArray | null;
  while ((match = parts.exec(value)) !== null) {
    const amount = Number(match[1]);
    totalSeconds += amount * (/^(h|hr|hrs|hour|hours)$/i.test(match[2]) ? 3600 : 60);
  }
  return totalSeconds;
}

export function getCourseCatalogStats(
  courseId: string,
): Promise<{ lessonCount: number; duration: string }> {
  const cached = courseCatalogStatsCache.get(courseId);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.stats);
  if (cached) courseCatalogStatsCache.delete(courseId);

  const pending = courseCatalogStatsRequests.get(courseId);
  if (pending) return pending;

  const request = (async () => {
    const modules = await getCourseModules(courseId);
    const lessons = modules.flatMap((module: any) => module.lessons ?? []);
    const durationSeconds = lessons.reduce(
      (total: number, lesson: any) => total + lessonDurationSeconds(lesson),
      0,
    );
    return {
      lessonCount: lessons.length,
      duration: formatCourseDuration(durationSeconds),
    };
  })().then((stats) => {
    courseCatalogStatsCache.set(courseId, {
      stats,
      expiresAt: Date.now() + COURSE_CATALOG_CACHE_TTL_MS,
    });
    return stats;
  });
  courseCatalogStatsRequests.set(courseId, request);
  void request.then(
    () => {
      if (courseCatalogStatsRequests.get(courseId) === request)
        courseCatalogStatsRequests.delete(courseId);
    },
    () => {
      if (courseCatalogStatsRequests.get(courseId) === request)
        courseCatalogStatsRequests.delete(courseId);
    },
  );
  return request;
}

// ===================== ENROLLMENT PROGRESS =====================

export async function getEnrollmentProgress(enrollmentId: string) {
  try {
    return await apiRequest<any>(`/enrollments/${enrollmentId}/progress/`);
  } catch {
    return null;
  }
}

// ===================== COURSE RATINGS =====================

export type CourseRatingSummary = {
  avg_rating: number;
  total_reviews: number;
  my_rating: number | null;
  my_note: string | null;
  can_rate: boolean;
  notes: Array<{
    rating: number;
    note: string;
    created_at: string;
  }>;
};

export async function getCourseRating(courseId: string): Promise<CourseRatingSummary> {
  return apiRequest<CourseRatingSummary>(`/courses/${encodeURIComponent(courseId)}/rating/`);
}

export async function submitCourseRating(
  courseId: string,
  rating: number,
  note?: string,
): Promise<CourseRatingSummary> {
  return apiRequest<CourseRatingSummary>(`/courses/${encodeURIComponent(courseId)}/rating/`, {
    method: "POST",
    body: JSON.stringify({ rating, note }),
  });
}

// ===================== WISHLIST MANAGEMENT =====================

export async function addToWishlist(courseSlug: string) {
  try {
    const response = await apiRequest<any>(`/courses/${courseSlug}/wishlist/`, {
      method: "POST",
    });
    return response ?? { success: true };
  } catch {
    return null;
  }
}

export async function removeFromWishlist(courseSlug: string) {
  try {
    const response = await apiRequest<any>(`/courses/${courseSlug}/wishlist/`, {
      method: "POST",
    });
    return response ?? { success: true };
  } catch {
    return null;
  }
}

// ===================== ENROLLMENT MANAGEMENT =====================

export async function enrollInCourse(courseSlug: string) {
  return apiRequest<any>("/enrollments/", {
    method: "POST",
    body: JSON.stringify({ course_id: courseSlug }),
  });
}

export async function withdrawFromCourse(enrollmentId: string) {
  return apiRequest<{ enrollment: unknown }>(
    `/enrollments/${encodeURIComponent(enrollmentId)}/withdraw/`,
    { method: "POST" },
  );
}

// ===================== CERTIFICATE DOWNLOAD =====================

export async function downloadCertificate(certificateId: string) {
  try {
    const response = await apiRequest<any>(`/certificates/${certificateId}/download/`, {
      method: "GET",
    });
    return response;
  } catch {
    return null;
  }
}

export function sortCourseModules<
  T extends {
    title?: unknown;
    name?: unknown;
    module_order?: unknown;
    order?: unknown;
    position?: unknown;
    sequence?: unknown;
    module_number?: unknown;
  },
>(modules: T[]) {
  return modules
    .map((module, index) => ({ module, index }))
    .sort((left, right) => {
      const getPriority = (value: T) => {
        const title = String(value.title ?? value.name ?? "").toLowerCase();
        if (/\b(introduction|intro|welcome|get started)\b/.test(title)) return 0;
        if (/\b(conclusion|summary|final|wrap[- ]?up)\b/.test(title))
          return Number.MAX_SAFE_INTEGER;
        return null;
      };
      const leftPriority = getPriority(left.module);
      const rightPriority = getPriority(right.module);
      if (leftPriority !== null || rightPriority !== null)
        return (leftPriority ?? 1) - (rightPriority ?? 1);
      const leftOrder = Number(
        left.module.module_order ??
          left.module.order ??
          left.module.position ??
          left.module.sequence ??
          left.module.module_number,
      );
      const rightOrder = Number(
        right.module.module_order ??
          right.module.order ??
          right.module.position ??
          right.module.sequence ??
          right.module.module_number,
      );
      return (
        (Number.isFinite(leftOrder) ? leftOrder : left.index) -
        (Number.isFinite(rightOrder) ? rightOrder : right.index)
      );
    })
    .map(({ module }) => module);
}

const LOCAL_WISHLIST_KEY = "bridge-student-wishlist";

export function getLocalWishlistCourses(): Course[] {
  if (typeof window === "undefined") return [];
  try {
    const saved = JSON.parse(window.localStorage.getItem(LOCAL_WISHLIST_KEY) ?? "[]");
    return Array.isArray(saved) ? (saved as Course[]) : [];
  } catch {
    return [];
  }
}

export function getSavedLiveCourses(availableCourses: Course[]): Course[] {
  const savedKeys = new Set(
    getLocalWishlistCourses()
      .flatMap((course) => [course.id, course.slug])
      .filter(Boolean),
  );
  return availableCourses.filter(
    (course) => savedKeys.has(course.id) || savedKeys.has(course.slug),
  );
}

export function toggleLocalWishlist(course: Course) {
  const current = getLocalWishlistCourses();
  const exists = current.some((item) => item.slug === course.slug);
  const next = exists ? current.filter((item) => item.slug !== course.slug) : [...current, course];
  if (typeof window !== "undefined") {
    window.localStorage.setItem(LOCAL_WISHLIST_KEY, JSON.stringify(next));
  }
  return !exists;
}

export function removeLocalWishlist(courseSlug: string) {
  const next = getLocalWishlistCourses().filter((item) => item.slug !== courseSlug);
  if (typeof window !== "undefined") {
    window.localStorage.setItem(LOCAL_WISHLIST_KEY, JSON.stringify(next));
  }
}
