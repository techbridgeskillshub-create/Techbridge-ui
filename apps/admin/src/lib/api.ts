import { startApiRequestTimer } from "../../../api-timing";
import { updateSupabaseUserMetadata, uploadProfileImageToStorage } from "../../../supabase-storage";
import { getApiBaseUrl } from "../../../api-base";
import {
  getUserFacingConnectionErrorMessage,
  getUserFacingErrorMessage,
} from "../../../error-messages";
import { getSupabaseConfig as getSharedSupabaseConfig } from "../../../supabase-config";
import {
  getConfirmationRedirectUrl,
  resendSignupConfirmation,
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
import { resolveCourseThumbnail } from "@/components/course-thumb";

// api.ts - Admin portal API client (enhanced, auth-safe version)

export type Course = {
  id: string;
  slug: string;
  title: string;
  instructor: string;
  category: string;
  level?: string;
  duration: string;
  students: number;
  rating?: number;
  reviews?: number;
  certificate?: boolean;
  price?: string;
  image: string;
  thumbnail?: string | null;
  color: string;
  description: string;
  summary?: string;
  progress?: number;
  modules: number;
  lessons?: number;
};

export type Tutor = {
  id: string;
  name: string;
  specialty: string;
  students: number;
  courses: number;
  rating: number;
  status: string;
};

export type User = {
  id: string;
  full_name: string;
  username: string;
  email: string;
  role: string;
  first_name?: string;
  last_name?: string;
  created_at?: string;
  is_verified?: boolean;
  avatar?: string;
};

export type CourseDetail = {
  id: string;
  slug: string;
  title: string;
  description: string;
  instructor: string;
  instructor_id?: string;
  category: string;
  category_id?: string;
  level: string;
  duration: string;
  total_students: number;
  students: number;
  total_lessons: number;
  modules: number;
  lessons: number;
  avg_rating: number;
  rating: number;
  reviews: number;
  pricing: "free" | "paid";
  is_paid: boolean;
  price: number;
  amount: number;
  status: "published" | "draft" | "archived";
  is_published: boolean;
  image: string;
  thumbnail?: string | null;
  color: string;
  certificate: boolean;
  created_at: string;
  updated_at: string;
};

export type DashboardStats = {
  users: {
    total: number;
    students: number;
    instructors: number;
    admins: number;
  };
  courses: {
    total: number;
    published: number;
    draft: number;
    archived: number;
  };
  enrollments: {
    total: number;
    active: number;
    completed: number;
    dropped: number;
  };
  certificates: number;
  blog_posts: number;
  revenue?: {
    total: number;
    monthly: number;
    yearly: number;
  };
};

export type DailyActivity = {
  date: string;
  day?: string;
  new_users: number;
  count?: number;
  new_enrollments?: number;
  active_users?: number;
};

export type AdminLmsAnalytics = {
  statistics: {
    users: { total: number; students: number; tutors: number; admins: number };
    courses: { total: number; published: number; draft: number; cancelled: number };
    enrollments: { total: number; active: number; completed: number };
    lessons_completed: number;
    quiz_attempts: number;
    quizzes_passed: number;
    quiz_pass_rate_percent: number;
    xp_awarded: number;
    certificates_issued: number;
    discussions: number;
    forum_posts: number;
    course_ratings: { average: number; total: number };
  };
  analytics: {
    monthly_activity: Array<{
      month: string;
      new_users: number;
      new_enrollments: number;
      quiz_attempts: number;
      certificates_issued: number;
    }>;
  };
};

export type AdminAnalyticsPage<T> = {
  total: number;
  limit: number;
  offset: number;
  results: T[];
};

export type AdminDirectoryUser = {
  id: string;
  first_name: string;
  second_name: string;
  email: string | null;
  role: "Student" | "Tutor" | "Admin";
  created_at: string;
  avatar: string | null;
  bio: string | null;
};

export type AdminSignupRequest = {
  id: string;
  first_name: string;
  second_name: string;
  email: string | null;
  created_at: string;
};

export type AdminCertificate = {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string | null;
  course_id: string;
  course_title: string;
  issued_at: string;
};

export type AdminCertificateBranding = {
  company_slogan: string;
  logo_url: string | null;
  signature_url: string | null;
  signatory_name: string;
  signatory_title: string;
};

export type AdminAtRiskLearner = {
  enrollment_id: string;
  user_id: string;
  learner_name: string;
  email: string;
  learner_role: string;
  course_id: string;
  course_title: string;
  instructor_id: string | null;
  instructor_name: string;
  instructor_email: string | null;
  attempt_number: number;
  risk_reason: "expired" | "expiring_soon" | "inactive" | "low_progress";
  lessons_completed: number;
  lessons_total: number;
  progress_percent: number;
  last_activity_at: string | null;
  expires_at: string | null;
  days_until_expiry: number | null;
};

export type AdminCourseHealth = {
  course_id: string;
  title: string;
  slug: string;
  status: string;
  instructor_id: string | null;
  instructor_name: string;
  instructor_email: string | null;
  lessons_total: number;
  learners_enrolled: number;
  active_enrollments: number;
  completed_enrollments: number;
  expired_enrollments: number;
  completion_rate_percent: number;
  average_progress_percent: number;
  quiz_attempts: number;
  quizzes_passed: number;
  quiz_pass_rate_percent: number;
  pending_submissions: number;
  discussions: number;
  forum_posts: number;
  average_rating: number;
  total_ratings: number;
};

export type AdminPendingWork = {
  submission_id: string;
  user_id: string;
  learner_name: string;
  learner_email: string;
  course_id: string;
  course_title: string;
  module_id: string;
  module_title: string;
  assignment_id: string | null;
  submitted_at: string;
  days_waiting: number;
  priority: "normal" | "due" | "urgent";
  instructor_id: string | null;
  instructor_name: string;
  instructor_email: string | null;
};

export type AdminXpAction =
  | "lesson_completion"
  | "course_completion"
  | "discussion_post"
  | "lesson_comment"
  | "assignment_review"
  | "quiz_completion";

export type AdminXpSetting = {
  action: AdminXpAction;
  points: number;
};

const API_BASE = getApiBaseUrl();
const SUPABASE_THUMBNAIL_BUCKET = "Course_Thumbnails";
const ADMIN_GET_CACHE_TTL_MS = 15_000;
const ADMIN_GET_CACHE_MAX_ENTRIES = 50;
const adminGetCache = new Map<string, { expiresAt: number; value: unknown }>();
const adminGetRequests = new Map<string, Promise<unknown>>();

function isCacheableAdminGet(path: string) {
  const endpoint = path.split("?", 1)[0].replace(/\/+$/, "/");
  return (
    endpoint === "/courses/" ||
    endpoint.startsWith("/admin/users/") ||
    endpoint.startsWith("/admin/certificates/") ||
    endpoint.startsWith("/analytics/admin/")
  );
}

function clearAdminGetCache() {
  adminGetCache.clear();
  adminGetRequests.clear();
}

type SupabaseAuthUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

type SupabaseAuthSession = {
  access_token: string;
  refresh_token: string;
  user: SupabaseAuthUser;
};

function formatTotalDuration(totalSeconds: number, fallback: string) {
  if (!totalSeconds) return fallback;
  const totalMinutes = Math.round(totalSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

function formatCourseDuration(value: unknown, fallback: string) {
  const duration = String(value ?? "").trim();
  if (!duration) return fallback;
  const seconds = Number(duration);
  return Number.isFinite(seconds) && seconds > 0
    ? formatTotalDuration(seconds, fallback)
    : Number.isFinite(seconds)
      ? fallback
      : duration;
}

function lessonDurationSeconds(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, value);
  const text = String(value ?? "")
    .trim()
    .toLowerCase();
  const hours = Number(text.match(/(\d+(?:\.\d+)?)\s*h/)?.[1] ?? 0);
  const minutes = Number(text.match(/(\d+(?:\.\d+)?)\s*m/)?.[1] ?? 0);
  if (hours || minutes) return hours * 3600 + minutes * 60;
  const numeric = Number(text);
  return Number.isFinite(numeric) ? Math.max(0, numeric) : 0;
}

async function getCourseDuration(slug: string, fallback: string) {
  try {
    const payload = await apiRequest<any>(`/lessons/admin/course/${slug}/`);
    const lessons = Array.isArray(payload)
      ? payload
      : (payload?.results ?? payload?.lessons ?? payload?.data ?? []);
    const totalSeconds = lessons.reduce(
      (sum: number, lesson: any) => sum + lessonDurationSeconds(lesson?.duration),
      0,
    );
    return lessons.length > 0 ? formatTotalDuration(totalSeconds, "0 min") : fallback;
  } catch {
    return fallback;
  }
}

function getStorageKey() {
  return "bridge_skills_admin_session";
}

function readSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      window.localStorage.getItem(getStorageKey()) ??
      window.sessionStorage.getItem(getStorageKey());
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeSession(session: any | null, keepSignedIn?: boolean) {
  if (typeof window === "undefined") return;
  clearAdminGetCache();
  if (session) {
    const persist =
      keepSignedIn ??
      (window.localStorage.getItem(getStorageKey()) !== null ||
        window.sessionStorage.getItem(getStorageKey()) === null);
    const storage = persist ? window.localStorage : window.sessionStorage;
    const otherStorage = persist ? window.sessionStorage : window.localStorage;
    storage.setItem(getStorageKey(), JSON.stringify(session));
    otherStorage.removeItem(getStorageKey());
  } else {
    window.localStorage.removeItem(getStorageKey());
    window.sessionStorage.removeItem(getStorageKey());
  }
}

function getSupabaseConfig() {
  return getSharedSupabaseConfig();
}

function normalizeSession(session: SupabaseAuthSession) {
  const metadata = session.user?.user_metadata ?? {};
  const firstName = String(metadata.first_name ?? "");
  const lastName = String(metadata.second_name ?? "");
  return {
    access: session.access_token,
    refresh: session.refresh_token,
    user: {
      id: session.user.id,
      email: session.user.email ?? "",
      first_name: firstName,
      last_name: lastName,
      full_name: [firstName, lastName].filter(Boolean).join(" "),
      avatar: typeof metadata.avatar_url === "string" ? metadata.avatar_url : undefined,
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

let refreshInFlight: Promise<AuthRefreshResult> | null = null;

export function getStoredSession() {
  return readSession();
}

export function clearStoredSession() {
  writeSession(null);
  redirectToPortalAuth("admin");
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

export async function uploadCourseThumbnail(file: File): Promise<string> {
  const mimeType = file.type.toLowerCase();
  const extension = file.name.toLowerCase().split(".").pop() ?? "";
  const supportedMimeTypes: Record<string, string> = {
    "image/webp": "image/webp",
    "image/png": "image/png",
    "image/jpeg": "image/jpeg",
    "image/jpg": "image/jpeg",
    "image/svg+xml": "image/svg+xml",
  };
  const supportedExtensions: Record<string, string> = {
    webp: "image/webp",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    svg: "image/svg+xml",
  };
  const contentType = supportedMimeTypes[mimeType] ?? supportedExtensions[extension];
  if (!contentType) {
    throw new Error("Use a WebP, PNG, JPG, or SVG image for the course thumbnail.");
  }

  let session = readSession();
  if (session?.refresh && (!session.access || isAccessTokenExpired(session.access))) {
    const refreshResult = await refreshToken();
    if (refreshResult === "rejected") {
      clearStoredSession();
      throw new Error("Your admin session has expired. Please sign in again.");
    }
    if (refreshResult === "unavailable") throw createAuthRefreshUnavailableError();
    session = readSession();
  }
  if (!session?.access || isAccessTokenExpired(session.access)) {
    if (session?.access || session?.refresh) clearStoredSession();
    throw new Error("Please sign in again before uploading a thumbnail.");
  }

  const { url, anonKey } = getSupabaseConfig();
  const filename =
    file.name
      .split(/[\\/]/)
      .pop()
      ?.replace(/[^a-zA-Z0-9._-]/g, "-") || "thumbnail";
  const objectPath = `courses/thumbnails/${crypto.randomUUID()}-${filename}`;
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  let response: Response;
  try {
    response = await fetch(`${url}/storage/v1/object/${SUPABASE_THUMBNAIL_BUCKET}/${encodedPath}`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${session.access}`,
        "Content-Type": contentType,
        "Cache-Control": "max-age=3600",
      },
      body: file,
    });
  } catch (error) {
    console.error("Course thumbnail upload could not connect to storage:", error);
    throw new Error(getUserFacingConnectionErrorMessage());
  }

  if (!response.ok) {
    let detail = `Storage upload failed (${response.status}).`;
    if (response.headers.get("content-type")?.toLowerCase().includes("application/json")) {
      try {
        const payload = await response.json();
        detail = payload?.message ?? payload?.error ?? payload?.error_description ?? detail;
        if (typeof detail !== "string") detail = JSON.stringify(detail);
      } catch {
        detail = `Storage upload failed (${response.status}).`;
      }
    }
    console.error(`Course thumbnail upload failed (${response.status}).`);
    throw new Error(getUserFacingErrorMessage(detail, response.status));
  }

  return `${url}/storage/v1/object/public/${SUPABASE_THUMBNAIL_BUCKET}/${encodedPath}`;
}

function isPublicApiRequest(method: string, path: string) {
  if (method !== "GET") return false;
  const normalizedPath = path.split("?", 1)[0].replace(/\/+$/, "/");
  return ["/health/", "/categories/", "/courses/"].includes(normalizedPath);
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
  auditAuthEvent("admin", "refresh_start", 0);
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
        "admin",
        "refresh_failure",
        Math.round(performance.now() - startedAt),
        refreshResponse.status,
      );
      return isRefreshTokenRejectedStatus(refreshResponse.status) ? "rejected" : "unavailable";
    }
    const data = (await refreshResponse.json()) as SupabaseAuthSession;
    if (data?.access_token) {
      writeSession(normalizeSession(data));
      auditAuthEvent("admin", "refresh_success", Math.round(performance.now() - startedAt));
      return "success";
    }
    auditAuthEvent("admin", "refresh_failure", Math.round(performance.now() - startedAt));
    return "unavailable";
  } catch (error) {
    if (error instanceof AuthTimeoutError) {
      auditAuthEvent("admin", "refresh_timeout", Math.round(performance.now() - startedAt));
    } else {
      auditAuthEvent("admin", "refresh_failure", Math.round(performance.now() - startedAt));
    }
    return "unavailable";
  }
}

/**
 * EXPORTED authenticated API request function.
 * Attaches the Authorization header automatically for non-public paths,
 * refreshes and retries once on 401, and safely reads the error body even
 * when JSON parsing fails (via response.clone()).
 */
export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  retried = false,
  skipCache = false,
): Promise<T> {
  const headers = new Headers(init.headers);
  const method = (init.method ?? "GET").toUpperCase();
  const isPublicRequest = isPublicApiRequest(method, path);
  let session = readSession();

  if (!isPublicRequest && session?.refresh && isAccessTokenExpired(session.access)) {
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

  if (!isPublicRequest && (!session?.access || isAccessTokenExpired(session.access))) {
    if (session?.access || session?.refresh) clearStoredSession();
    const authError = new Error(
      "Your admin session has expired. Please sign in again.",
    ) as Error & { status?: number };
    authError.status = 401;
    throw authError;
  }

  if (session?.access && !isAccessTokenExpired(session.access)) {
    headers.set("Authorization", `Bearer ${session.access}`);
  }
  if (!headers.has("Content-Type") && init.body && typeof init.body === "string")
    headers.set("Content-Type", "application/json");

  if (!skipCache && method === "GET" && isCacheableAdminGet(path)) {
    const cacheKey = `${session?.access ?? "public"}:${path}`;
    const cached = adminGetCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value as T;
    if (cached) adminGetCache.delete(cacheKey);

    const pending = adminGetRequests.get(cacheKey);
    if (pending) return pending as Promise<T>;

    const request = apiRequest<T>(path, init, retried, true);
    adminGetRequests.set(cacheKey, request);
    try {
      const value = await request;
      adminGetCache.set(cacheKey, {
        expiresAt: Date.now() + ADMIN_GET_CACHE_TTL_MS,
        value,
      });
      while (adminGetCache.size > ADMIN_GET_CACHE_MAX_ENTRIES) {
        const oldestKey = adminGetCache.keys().next().value;
        if (oldestKey === undefined) break;
        adminGetCache.delete(oldestKey);
      }
      return value;
    } finally {
      adminGetRequests.delete(cacheKey);
    }
  }

  const logTiming = startApiRequestTimer("admin", method, path);
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path.startsWith("/") ? path : `/${path}`}`, {
      ...init,
      headers,
    });
  } catch (networkError) {
    logTiming("network-error");
    console.error(`Network error for ${path}:`, networkError);
    throw new Error(getUserFacingConnectionErrorMessage());
  }
  logTiming(response.status);

  if (!response.ok) {
    if (response.status === 401 && !retried && !isPublicRequest) {
      const refreshResult = await refreshToken();
      if (refreshResult === "success") {
        return apiRequest<T>(path, init, true, skipCache);
      }
      if (refreshResult === "rejected") {
        clearStoredSession();
        const authError = new Error(
          "Your admin session has expired. Please sign in again.",
        ) as Error & { status?: number };
        authError.status = 401;
        throw authError;
      }
      throw createAuthRefreshUnavailableError();
    }

    let detail = "Request failed";
    try {
      // clone() is required: once .json() or .text() consumes the body
      // stream, calling the other on the same response object will throw.
      const payload = await response.clone().json();
      detail =
        typeof payload === "string"
          ? payload
          : (payload?.error ?? payload?.detail ?? payload?.message ?? JSON.stringify(payload));
    } catch {
      try {
        detail = await response.clone().text();
      } catch {
        detail = `Request failed with ${response.status}`;
      }
    }
    const message = getUserFacingErrorMessage(detail, response.status);
    if (message !== detail) {
      console.error(`API request failed for ${method} ${path} (${response.status}).`);
    }
    const httpError = Object.assign(new Error(message), { status: response.status });
    throw httpError;
  }
  if (method !== "GET") clearAdminGetCache();
  if (response.status === 204) return null as T;
  return (await response.json()) as T;
}

/**
 * Decodes a JWT payload without verifying the signature (client-side only,
 * for reading claims like role/user_id). Never trust this for security
 * decisions server-side — it's just for UI branching.
 */
export function decodeJwt(token: string): any | null {
  try {
    const payload = token.split(".")[1];
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

export async function login(identifier: string, password: string, keepSignedIn = true) {
  const cleanEmail = identifier.trim();

  if (!cleanEmail || !password) {
    throw new Error("Email and password are required");
  }

  const data = await supabaseAuthRequest<SupabaseAuthSession>("/token?grant_type=password", {
    email: cleanEmail,
    password,
  });
  if (!data.access_token) {
    throw new Error("Sign-in succeeded without an access token.");
  }
  const session = normalizeSession(data);
  writeSession(session, keepSignedIn);
  return session;
}

export async function registerAdmin(payload: {
  email: string;
  password: string;
  first_name: string;
  second_name: string;
}): Promise<{ requiresEmailConfirmation: boolean }> {
  const email = payload.email.trim();
  const firstName = payload.first_name.trim();
  const secondName = payload.second_name.trim();
  if (!email || !payload.password || !firstName || !secondName) {
    throw new Error("Email, password, first name, and second name are required.");
  }

  const redirectTo = encodeURIComponent(getConfirmationRedirectUrl());
  const response = await supabaseAuthRequest<{ access_token?: string }>(
    `/signup?redirect_to=${redirectTo}`,
    {
      email,
      password: payload.password,
      data: {
        first_name: firstName,
        second_name: secondName,
        role: "Admin",
      },
    },
  );
  return { requiresEmailConfirmation: !response.access_token };
}

export function resendAdminSignupEmail(email: string) {
  return resendSignupConfirmation(email);
}

export async function getCurrentUser() {
  const response = await apiRequest<any>("/me/");
  const profile = response?.profile ?? response;
  const firstName = profile?.first_name ?? "";
  const secondName = profile?.second_name ?? profile?.last_name ?? "";
  return {
    ...profile,
    full_name: profile?.full_name || [firstName, secondName].filter(Boolean).join(" "),
    avatar: readSession()?.user?.avatar ?? profile?.avatar ?? null,
  };
}

export async function updateLoginEmail(email: string): Promise<{
  emailPending: boolean;
  email: string;
}> {
  const result = await apiRequest<{
    profile?: { email?: string | null };
    email_change_pending?: boolean;
  }>("/me/", {
    method: "PATCH",
    body: JSON.stringify({ email }),
  });
  if (typeof result.profile?.email !== "string") {
    throw new Error("The API did not return the updated profile email.");
  }

  const emailPending = Boolean(result.email_change_pending);
  if (!emailPending) {
    const session = await getProfileSession();
    session.user.email = result.profile.email;
    writeSession(session);
  }
  return { emailPending, email: result.profile.email };
}

async function getProfileSession() {
  let session = readSession();
  if (session?.refresh && (!session.access || isAccessTokenExpired(session.access))) {
    const refreshResult = await refreshToken();
    if (refreshResult === "rejected") {
      clearStoredSession();
      throw new Error("Your admin session has expired. Please sign in again.");
    }
    if (refreshResult === "unavailable") throw createAuthRefreshUnavailableError();
    session = readSession();
  }
  if (!session?.access || isAccessTokenExpired(session.access)) {
    if (session?.access || session?.refresh) clearStoredSession();
    throw new Error(
      session
        ? "Your admin session has expired. Please sign in again."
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
    userId: String(session.user?.id ?? ""),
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

export async function getCurrentUserRole(_accessToken?: string): Promise<string | null> {
  const me = await getCurrentUser();
  return typeof me?.role === "string" ? me.role.toLowerCase() : null;
}

export async function getAdminLmsAnalytics(): Promise<AdminLmsAnalytics> {
  return apiRequest<AdminLmsAnalytics>("/analytics/admin/");
}

export type AdminPendingCourse = {
  id: string;
  title: string;
  instructor: string;
};

export async function getAdminPendingCourses(): Promise<AdminPendingCourse[]> {
  const payload = await apiRequest<unknown>("/courses/");
  const record =
    typeof payload === "object" && payload !== null && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null;
  const courses = Array.isArray(payload)
    ? payload
    : Array.isArray(record?.results)
      ? record.results
      : null;

  if (!courses) throw new Error("The API did not return the course list.");

  return courses.flatMap((value) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return [];
    const course = value as Record<string, unknown>;
    const status = String(course.status ?? "")
      .toLowerCase()
      .replace(/[_-]/g, " ")
      .trim();
    if (status !== "pending approval") return [];

    const id = String(course.id ?? "").trim();
    const title = String(course.title ?? "").trim();
    if (!id || !title) throw new Error("A pending course is missing its identifier or title.");

    const instructor =
      typeof course.instructor === "object" && course.instructor !== null
        ? String((course.instructor as Record<string, unknown>).full_name ?? "")
        : String(course.instructor_name ?? "");
    return [{ id, title, instructor: instructor.trim() }];
  });
}

export async function getAdminUsers(
  params: {
    role?: "admin" | "tutor" | "instructor" | "student";
    search?: string;
    limit?: number;
    offset?: number;
  } = {},
): Promise<AdminAnalyticsPage<AdminDirectoryUser>> {
  const query = new URLSearchParams();
  if (params.role) query.set("role", params.role);
  if (params.search) query.set("search", params.search);
  query.set("limit", String(params.limit ?? 50));
  query.set("offset", String(params.offset ?? 0));
  return apiRequest<AdminAnalyticsPage<AdminDirectoryUser>>(`/admin/users/?${query.toString()}`);
}

export async function getAdminSignupRequests(
  params: {
    limit?: number;
    offset?: number;
  } = {},
): Promise<AdminAnalyticsPage<AdminSignupRequest>> {
  const query = new URLSearchParams({
    limit: String(params.limit ?? 10),
    offset: String(params.offset ?? 0),
  });
  return apiRequest<AdminAnalyticsPage<AdminSignupRequest>>(
    `/admin/signup-requests/?${query.toString()}`,
  );
}

export async function approveAdminSignupRequest(userId: string) {
  return apiRequest<{
    user: Omit<AdminSignupRequest, "created_at"> & {
      role: "Admin";
      admin_signup_status: "approved";
    };
  }>(`/admin/signup-requests/${encodeURIComponent(userId)}/approve/`, {
    method: "POST",
  });
}

export async function getAdminCertificates(
  params: {
    limit?: number;
    offset?: number;
    certificate_id?: string;
  } = {},
): Promise<AdminAnalyticsPage<AdminCertificate>> {
  const query = new URLSearchParams();
  query.set("limit", String(params.limit ?? 50));
  query.set("offset", String(params.offset ?? 0));
  if (params.certificate_id) query.set("certificate_id", params.certificate_id);
  return apiRequest<AdminAnalyticsPage<AdminCertificate>>(
    `/admin/certificates/?${query.toString()}`,
  );
}

export function getAdminCertificateQrUrl(certificateId: string): string {
  return `${API_BASE.replace(/\/+$/, "")}/certificates/${encodeURIComponent(certificateId)}/qr/`;
}

export async function getCertificateBranding(): Promise<AdminCertificateBranding> {
  const response = await apiRequest<{ branding: AdminCertificateBranding }>(
    "/certificate-branding/",
  );
  return response.branding;
}

export async function saveCertificateBranding(
  branding: Pick<AdminCertificateBranding, "company_slogan" | "signatory_name" | "signatory_title">,
): Promise<AdminCertificateBranding> {
  const response = await apiRequest<{ branding: AdminCertificateBranding }>(
    "/certificate-branding/",
    { method: "PUT", body: JSON.stringify(branding) },
  );
  return response.branding;
}

export async function uploadCertificateBrandingAsset(
  assetType: "logo" | "signature",
  file: File,
): Promise<AdminCertificateBranding> {
  const body = new FormData();
  body.set("asset_type", assetType);
  body.set("file", file);
  const response = await apiRequest<{ branding: AdminCertificateBranding }>(
    "/admin/certificate-branding/assets/",
    { method: "POST", body },
  );
  return response.branding;
}

export async function getAdminAtRiskLearners(
  limit = 25,
  offset = 0,
  inactiveDays = 14,
): Promise<AdminAnalyticsPage<AdminAtRiskLearner>> {
  const query = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
    inactive_days: String(inactiveDays),
  });
  return apiRequest<AdminAnalyticsPage<AdminAtRiskLearner>>(
    `/analytics/admin/at-risk-learners/?${query.toString()}`,
  );
}

export async function getAdminCourseHealth(
  limit = 25,
  offset = 0,
): Promise<AdminAnalyticsPage<AdminCourseHealth>> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  return apiRequest<AdminAnalyticsPage<AdminCourseHealth>>(
    `/analytics/admin/courses/?${query.toString()}`,
  );
}

export async function getAdminPendingWork(
  limit = 25,
  offset = 0,
): Promise<AdminAnalyticsPage<AdminPendingWork>> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  return apiRequest<AdminAnalyticsPage<AdminPendingWork>>(
    `/analytics/admin/pending-work/?${query.toString()}`,
  );
}

export type AdminClientErrorReport = {
  id: string;
  user_id: string;
  application: "student" | "tutor" | "admin";
  message: string;
  stack: string | null;
  pathname: string;
  status: "new" | "triaged" | "resolved";
  created_at: string;
};

export async function submitClientErrorReport(error: Error): Promise<void> {
  await apiRequest("/errors/", {
    method: "POST",
    body: JSON.stringify({
      application: "admin",
      message: error.message,
      stack: error.stack ?? "",
      pathname: window.location.pathname,
    }),
  });
}

export async function getAdminClientErrorReports(): Promise<{
  results: AdminClientErrorReport[];
}> {
  return apiRequest("/admin/error-reports/");
}

export async function updateAdminClientErrorReportStatus(
  reportId: string,
  status: AdminClientErrorReport["status"],
): Promise<{ report: AdminClientErrorReport }> {
  return apiRequest(`/admin/error-reports/${encodeURIComponent(reportId)}/`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export type AdminAuditLog = {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
};

export type AdminAuditLogPage = {
  total: number;
  limit: number;
  offset: number;
  results: AdminAuditLog[];
};

export async function getAdminAuditLogs(
  limit = 50,
  offset = 0,
  entityType?: string,
): Promise<AdminAuditLogPage> {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (entityType) query.set("entity_type", entityType);
  return apiRequest<AdminAuditLogPage>(`/admin/audit-logs/?${query.toString()}`);
}

export async function getAdminXpSettings(): Promise<{ results: AdminXpSetting[] }> {
  return apiRequest<{ results: AdminXpSetting[] }>("/xp/settings/");
}

export async function updateAdminXpSettings(
  settings: Record<AdminXpAction, number>,
): Promise<{ results: AdminXpSetting[] }> {
  return apiRequest<{ results: AdminXpSetting[] }>("/xp/settings/", {
    method: "PUT",
    body: JSON.stringify({ settings }),
  });
}

export type AdminPaymentSettings = {
  commission_percent: number;
  updated_at: string;
};

export async function getAdminPaymentSettings() {
  return apiRequest<{ settings: AdminPaymentSettings }>("/admin/payments/settings/");
}

export async function updateAdminPaymentSettings(commissionPercent: number) {
  return apiRequest<{ settings: AdminPaymentSettings }>("/admin/payments/settings/", {
    method: "PUT",
    body: JSON.stringify({ commission_percent: commissionPercent }),
  });
}

export async function getAdminAssignmentTotalScore(assignmentId: string): Promise<number | null> {
  const response = await apiRequest<{ assignment?: { total_score?: number | null } }>(
    `/assignments/${encodeURIComponent(assignmentId)}/`,
  );
  return response.assignment?.total_score ?? null;
}

export async function gradeAdminAssignmentSubmission(submissionId: string, score: number) {
  return apiRequest<unknown>(`/assignment-submissions/${encodeURIComponent(submissionId)}/`, {
    method: "PATCH",
    body: JSON.stringify({ score }),
  });
}

export async function logout() {
  writeSession(null);
}

// ===================== ENHANCED API FUNCTIONS =====================

/**
 * Get dashboard statistics with proper typing and fallbacks
 */
export async function getDashboardStats(): Promise<DashboardStats> {
  try {
    const response = await apiRequest<any>("/analytics/stats/");
    const data = response?.data || response;

    return {
      users: {
        total: data?.users?.total || data?.learners || 0,
        students: data?.users?.students || data?.learners || 0,
        instructors: data?.users?.instructors || data?.tutors || 0,
        admins: data?.users?.admins || 0,
      },
      courses: {
        total: data?.courses?.total || data?.courses || 0,
        published: data?.courses?.published || 0,
        draft: data?.courses?.draft || 0,
        archived: data?.courses?.archived || 0,
      },
      enrollments: {
        total: data?.enrollments?.total || 0,
        active: data?.enrollments?.active || 0,
        completed: data?.enrollments?.completed || 0,
        dropped: data?.enrollments?.dropped || 0,
      },
      certificates: data?.certificates || 0,
      blog_posts: data?.blog_posts || 0,
      revenue: data?.revenue || undefined,
    };
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    return {
      users: { total: 0, students: 0, instructors: 0, admins: 0 },
      courses: { total: 0, published: 0, draft: 0, archived: 0 },
      enrollments: { total: 0, active: 0, completed: 0, dropped: 0 },
      certificates: 0,
      blog_posts: 0,
    };
  }
}

/**
 * Get daily activity data with proper formatting
 */
export async function getAnalyticsDailyActivity(): Promise<DailyActivity[]> {
  try {
    const response = await apiRequest<any>("/analytics/daily/");
    const data = Array.isArray(response) ? response : response?.data || response?.results || [];

    return data.map((item: any) => ({
      date: item?.date || item?.day || "",
      day: item?.day || item?.date || "",
      new_users: Number(item?.new_users || item?.count || 0),
      count: Number(item?.count || item?.new_users || 0),
      new_enrollments: Number(item?.new_enrollments || 0),
      active_users: Number(item?.active_users || 0),
    }));
  } catch (error) {
    console.error("Error fetching daily activity:", error);
    return [];
  }
}

/**
 * Get users with pagination and proper role mapping
 */
export async function getUsers(pageSize?: number, page: number = 1) {
  try {
    const url = pageSize ? `/users/?page_size=${pageSize}&page=${page}` : "/users/";
    const payload = await apiRequest<any>(url);
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    const total = payload?.count ?? list.length;

    return {
      results: list.map((item: any): User => ({
        id: item?.id || "",
        full_name: item?.full_name || item?.name || item?.username || "User",
        username: item?.username || "",
        email: item?.email || "",
        role: item?.role || item?.user_type || item?.type || "student",
        first_name: item?.first_name || "",
        last_name: item?.last_name || "",
        created_at: item?.created_at || "",
        is_verified: item?.is_verified || false,
        avatar: item?.avatar || "",
      })),
      total,
      page,
      pageSize: pageSize || list.length,
    };
  } catch (error) {
    console.error("Error fetching users:", error);
    return { results: [], total: 0, page: 1, pageSize: 0 };
  }
}

/**
 * Get recent users with enhanced data
 */
export async function getRecentUsers(
  pageSize: number = 6,
): Promise<{ results: User[]; total: number }> {
  try {
    const payload = await apiRequest<any>(`/users/?page_size=${pageSize}&ordering=-created_at`);
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    const total = payload?.count ?? list.length;

    return {
      results: list.map((item: any): User => ({
        id: item?.id || "",
        full_name: item?.full_name || item?.name || item?.username || "User",
        username: item?.username || "",
        email: item?.email || "",
        role: item?.role || item?.user_type || item?.type || "student",
        first_name: item?.first_name || "",
        last_name: item?.last_name || "",
        created_at: item?.created_at || "",
        is_verified: item?.is_verified || false,
        avatar: item?.avatar || "",
      })),
      total,
    };
  } catch (error) {
    console.error("Error fetching recent users:", error);
    return { results: [], total: 0 };
  }
}

/**
 * Get students (users with role student)
 */
export async function getStudents() {
  try {
    const payload = await apiRequest<any>("/users/?role=student");
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    return list.map((item: any): User => ({
      id: item?.id || "",
      full_name: item?.full_name || item?.name || item?.username || "Student",
      username: item?.username || "",
      email: item?.email || "",
      role: "student",
      first_name: item?.first_name || "",
      last_name: item?.last_name || "",
      created_at: item?.created_at || "",
      is_verified: item?.is_verified || false,
      avatar: item?.avatar || "",
    }));
  } catch (error) {
    console.error("Error fetching students:", error);
    return [];
  }
}

/**
 * Get instructors (users with role instructor)
 */
export async function getInstructors() {
  try {
    const payload = await apiRequest<any>("/users/?role=instructor");
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    return list.map((item: any): User => ({
      id: item?.id || "",
      full_name: item?.full_name || item?.name || item?.username || "Instructor",
      username: item?.username || "",
      email: item?.email || "",
      role: "instructor",
      first_name: item?.first_name || "",
      last_name: item?.last_name || "",
      created_at: item?.created_at || "",
      is_verified: item?.is_verified || false,
      avatar: item?.avatar || "",
    }));
  } catch (error) {
    console.error("Error fetching instructors:", error);
    return [];
  }
}

/**
 * Get courses with pagination and complete data
 */
export async function getCoursesWithPagination(pageSize: number = 5, page: number = 1) {
  try {
    const payload = await apiRequest<any>(
      `/courses/?page_size=${pageSize}&page=${page}&ordering=-total_students`,
    );
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    const total = payload?.count ?? list.length;

    return {
      results: await Promise.all(
        list.map(async (item: any): Promise<CourseDetail> => ({
          id: item?.id || item?.slug || "",
          slug: item?.slug || "",
          title: item?.title || "Untitled Course",
          description: item?.description || "",
          instructor: item?.instructor?.full_name || item?.instructor_name || "Instructor",
          instructor_id: item?.instructor?.id || "",
          category: item?.category?.name || item?.category_name || "General",
          category_id: item?.category?.id || "",
          level: item?.level || "All Levels",
          duration: formatCourseDuration(item?.duration, "0 hours"),
          total_students: Number(item?.total_students || item?.students || 0),
          students: Number(item?.students || item?.total_students || 0),
          total_lessons: Number(item?.total_lessons || item?.lessons || item?.modules || 0),
          modules: Number(item?.modules || item?.total_lessons || 0),
          lessons: Number(item?.lessons || item?.total_lessons || 0),
          avg_rating: Number(item?.avg_rating || item?.rating || 0),
          rating: Number(item?.rating || item?.avg_rating || 0),
          reviews: Number(item?.reviews || 0),
          pricing: item?.pricing === "paid" || (item?.price && item.price > 0) ? "paid" : "free",
          is_paid: item?.is_paid || (item?.price && item.price > 0) || false,
          price: Number(item?.price || item?.amount || 0),
          amount: Number(item?.amount || item?.price || 0),
          status: item?.status || (item?.is_published ? "published" : "draft"),
          is_published: item?.is_published || item?.status === "published",
          image: item?.image || "network",
          thumbnail: resolveCourseThumbnail(
            typeof (item?.thumbnail_url ?? item?.thumbnail ?? item?.cover_image) === "string"
              ? item?.thumbnail_url ?? item?.thumbnail ?? item?.cover_image
              : null,
          ),
          color: item?.color || "#1F6E5C",
          certificate: item?.certificate || false,
          created_at: item?.created_at || "",
          updated_at: item?.updated_at || "",
        })),
      ),
      total,
      page,
      pageSize,
    };
  } catch (error) {
    console.error("Error fetching courses:", error);
    return { results: [], total: 0, page: 1, pageSize };
  }
}

/**
 * Get all courses (simplified version)
 */
export async function getCourses() {
  try {
    const payload = await apiRequest<any>("/courses/");
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    return list.map((item: any): Course => ({
      id: item?.id || item?.slug || "",
      slug: item?.slug || "",
      title: item?.title || "Untitled Course",
      instructor: item?.instructor?.full_name || item?.instructor_name || "Instructor",
      category: item?.category?.name || item?.category_name || "General",
      level: item?.level || "All Levels",
      duration: formatCourseDuration(item?.duration, "0 hours"),
      students: Number(item?.total_students || item?.students || 0),
      rating: Number(item?.avg_rating || item?.rating || 0),
      reviews: Number(item?.reviews || 0),
      certificate: item?.certificate || false,
      price: item?.price || "Free",
      image: item?.image || "network",
      thumbnail: resolveCourseThumbnail(
        typeof (item?.thumbnail_url ?? item?.thumbnail ?? item?.cover_image) === "string"
          ? item?.thumbnail_url ?? item?.thumbnail ?? item?.cover_image
          : null,
      ),
      color: item?.color || "#1F6E5C",
      description: item?.description || "",
      summary: item?.summary || "",
      progress: item?.progress || 0,
      modules:
        Number(item?.total_modules ?? item?.module_count ?? item?.modules_count) ||
        (Array.isArray(item?.modules) ? item.modules.length : 0),
      lessons:
        Number(
          item?.total_lessons ??
            item?.lesson_count ??
            item?.lessons_count ??
            item?.number_of_lessons ??
            (Array.isArray(item?.lessons) ? item.lessons.length : item?.lessons),
        ) || 0,
    }));
  } catch (error) {
    console.error("Error fetching courses:", error);
    return [];
  }
}

/**
 * Get course by ID with full details
 */
export async function getCourseById(courseId: string): Promise<CourseDetail | null> {
  try {
    const payload = await apiRequest<any>(`/courses/${courseId}/`);
    const item = payload?.data || payload;

    if (!item) return null;

    return {
      id: item?.id || item?.slug || "",
      slug: item?.slug || "",
      title: item?.title || "Untitled Course",
      description: item?.description || "",
      instructor: item?.instructor?.full_name || item?.instructor_name || "Instructor",
      instructor_id: item?.instructor?.id || "",
      category: item?.category?.name || item?.category_name || "General",
      category_id: item?.category?.id || "",
      level: item?.level || "All Levels",
      duration: await getCourseDuration(item?.slug || item?.id, item?.duration || "0 hours"),
      total_students: Number(item?.total_students || item?.students || 0),
      students: Number(item?.students || item?.total_students || 0),
      total_lessons: Number(item?.total_lessons || item?.lessons || item?.modules || 0),
      modules: Number(item?.modules || item?.total_lessons || 0),
      lessons: Number(item?.lessons || item?.total_lessons || 0),
      avg_rating: Number(item?.avg_rating || item?.rating || 0),
      rating: Number(item?.rating || item?.avg_rating || 0),
      reviews: Number(item?.reviews || 0),
      pricing: item?.pricing === "paid" || (item?.price && item.price > 0) ? "paid" : "free",
      is_paid: item?.is_paid || (item?.price && item.price > 0) || false,
      price: Number(item?.price || item?.amount || 0),
      amount: Number(item?.amount || item?.price || 0),
      status: item?.status || (item?.is_published ? "published" : "draft"),
      is_published: item?.is_published || item?.status === "published",
      image: item?.image || "network",
      color: item?.color || "#1F6E5C",
      certificate: item?.certificate || false,
      created_at: item?.created_at || "",
      updated_at: item?.updated_at || "",
    };
  } catch (error) {
    console.error("Error fetching course:", error);
    return null;
  }
}

/**
 * Get tutors with their stats
 */
export async function getTutors(): Promise<Tutor[]> {
  try {
    const payload = await apiRequest<any>("/users/?role=instructor");
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    return list.map((item: any): Tutor => ({
      id: item?.id || "",
      name: item?.full_name || item?.name || item?.username || "Tutor",
      specialty: item?.headline || item?.specialty || "Instructor",
      students: Number(item?.total_students || item?.students || 0),
      courses: Number(item?.courses_count || item?.courses || 0),
      rating: Number(item?.avg_rating || item?.rating || 0),
      status: item?.is_verified ? "Verified" : "Pending",
    }));
  } catch (error) {
    console.error("Error fetching tutors:", error);
    return [];
  }
}

/**
 * Get categories with course counts
 */
export async function getCategories() {
  const payload = await apiRequest<any>("/categories/");
  const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
  const totalStudents =
    list.reduce((sum: number, cat: any) => sum + Number(cat?.total_students || 0), 0) || 1;

  return list.map((item: any) => ({
    id: item?.id || "",
    name: item?.name || "Uncategorized",
    slug: item?.slug || "",
    parent_id: item?.parent_id || null,
    students: Number(item?.total_students || 0),
    courses: Number(item?.courses_count || 0),
    percentage:
      totalStudents > 0 ? Math.round((Number(item?.total_students || 0) / totalStudents) * 100) : 0,
    color: item?.color || "#15803D",
  }));
}

/**
 * Get pending approvals
 */
export async function getPendingApprovals() {
  try {
    const payload = await apiRequest<any>("/approvals/pending/");
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    return list.map((item: any) => ({
      id: item?.id || "",
      title: item?.title || item?.name || "Item",
      submittedBy: item?.submitted_by?.full_name || item?.submitted_by || "User",
      type: item?.type || "General",
      timestamp: item?.created_at || item?.timestamp || new Date().toISOString(),
      status: item?.status || "pending",
    }));
  } catch (error) {
    console.error("Error fetching pending approvals:", error);
    return [];
  }
}

/**
 * Get admin notifications
 */
export async function getAdminNotifications() {
  try {
    const payload = await apiRequest<any>("/notifications/");
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    return list.map((item: any) => ({
      id: item?.id || "",
      title: item?.title || "Notification",
      message: item?.message || "",
      type: item?.type || "info",
      read: item?.read || false,
      created_at: item?.created_at || new Date().toISOString(),
      link: item?.link || "",
    }));
  } catch (error) {
    console.error("Error fetching notifications:", error);
    return [];
  }
}

/**
 * Get growth data for charts
 */
export async function getGrowthData(period: string = "30d") {
  try {
    const payload = await apiRequest<any>(`/analytics/growth/?period=${period}`);
    if (Array.isArray(payload)) return payload.map((v: any) => Number(v));
    if (payload?.data && Array.isArray(payload.data))
      return payload.data.map((v: any) => Number(v));
    return [];
  } catch (error) {
    console.error("Error fetching growth data:", error);
    return [];
  }
}

/**
 * Get revenue data
 */
export async function getRevenueData(period: string = "30d") {
  try {
    const payload = await apiRequest<any>(`/analytics/revenue/?period=${period}`);
    return payload?.data || payload || [];
  } catch (error) {
    console.error("Error fetching revenue data:", error);
    return [];
  }
}

/**
 * Search users with filters
 */
export async function searchUsers(query: string, role?: string) {
  try {
    const url = role
      ? `/users/?search=${encodeURIComponent(query)}&role=${role}`
      : `/users/?search=${encodeURIComponent(query)}`;
    const payload = await apiRequest<any>(url);
    const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
    return list.map((item: any): User => ({
      id: item?.id || "",
      full_name: item?.full_name || item?.name || item?.username || "User",
      username: item?.username || "",
      email: item?.email || "",
      role: item?.role || item?.user_type || item?.type || "student",
      first_name: item?.first_name || "",
      last_name: item?.last_name || "",
      created_at: item?.created_at || "",
      is_verified: item?.is_verified || false,
      avatar: item?.avatar || "",
    }));
  } catch (error) {
    console.error("Error searching users:", error);
    return [];
  }
}

/**
 * Utility function to get user role display name
 */
export function getRoleDisplayName(role: string): string {
  if (!role) return "Student";
  const roleLower = role.toLowerCase();
  if (roleLower === "admin") return "Admin";
  if (roleLower === "instructor" || roleLower === "tutor") return "Instructor";
  if (roleLower === "student" || roleLower === "learner") return "Student";
  return role.charAt(0).toUpperCase() + role.slice(1);
}

/**
 * Utility function to get role color
 */
export function getRoleColor(role: string): string {
  if (!role) return "green";
  const roleLower = role.toLowerCase();
  if (roleLower === "admin") return "purple";
  if (roleLower === "instructor" || roleLower === "tutor") return "blue";
  if (roleLower === "student" || roleLower === "learner") return "green";
  return "gray";
}

/**
 * Utility function to format price
 */
export function formatPrice(price: number, currency: string = "UGX"): string {
  if (!price || price <= 0) return "FREE";
  return `${currency} ${price.toLocaleString()}`;
}

/**
 * Utility function to check if course is paid
 */
export function isCoursePaid(course: any): boolean {
  return (
    course?.pricing === "paid" ||
    course?.is_paid === true ||
    (course?.price && Number(course.price) > 0) ||
    (course?.amount && Number(course.amount) > 0)
  );
}

/**
 * Utility function to get course price display
 */
export function getCoursePriceDisplay(course: any): {
  display: string;
  color: string;
  isFree: boolean;
} {
  const isPaid = isCoursePaid(course);

  if (isPaid) {
    const price = Number(course?.price || course?.amount || 0);
    if (price > 0) {
      return {
        display: formatPrice(price),
        color: "text-blue-600 dark:text-blue-400",
        isFree: false,
      };
    }
  }
  return {
    display: "FREE",
    color: "text-green-600 dark:text-green-400",
    isFree: true,
  };
}
