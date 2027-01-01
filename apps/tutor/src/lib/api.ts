import { startApiRequestTimer } from "../../../api-timing";
import {
  updateSupabaseUserMetadata,
  updateSupabaseUserProfile,
  uploadProfileImageToStorage,
  uploadTutorCvToStorage,
} from "../../../supabase-storage";
import { getApiBaseUrl } from "../../../api-base";
import {
  getUserFacingConnectionErrorMessage,
  getUserFacingErrorMessage,
} from "../../../error-messages";
import { getSupabaseConfig as getSharedSupabaseConfig } from "../../../supabase-config";
import type { CertificateTemplateId } from "../../../student/src/lib/certificate-designs";
import type { CertificateBranding } from "../../../student/src/lib/certificate-designs";
import type { LessonComment } from "../../../student/src/lib/api";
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

export type Course = {
  id: string;
  slug: string;
  title: string;
  instructor: string;
  instructorTitle?: string;
  category: string;
  level: string;
  duration: string;
  students: number;
  rating: number;
  reviews: number;
  certificate: boolean;
  price: string;
  image: string;
  thumbnail?: string | null;
  color: string;
  description: string;
  summary?: string;
  language?: string;
  modules: number;
  lessons: number;
  outcomes?: string[];
  requirements?: string[];
  status?: string;
  progress?: number;
};

export type ApiCourse = Course & { raw: Record<string, unknown> };

export type CourseCategory = {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
};

export type WeeklyPlanTask = {
  id: string;
  title: string;
  module_id?: string;
  lesson_id?: string;
};

export type WeeklyPlanWeek = {
  week_number: number;
  title: string;
  focus: string;
  tasks: WeeklyPlanTask[];
};

export type TutorLearningEnrollment = {
  id: string;
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  status: string;
  startsAt: string;
  expiresAt: string;
};

export type TutorLearningQuiz = {
  id: string;
  title: string;
  objectives: string;
  durationMinutes: number;
  attemptSessionId: string;
  startedAt: string;
  questions: Array<{
    id: string;
    question: string;
    answers: string[];
  }>;
};

export type TutorForumDiscussion = {
  id: string;
  title: string;
  forum_id?: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
  profile_image?: string | null;
  raw?: unknown;
};

export type TutorForumPost = {
  id: string;
  discussion_id?: string;
  user_id?: string;
  body: string;
  parent_id?: string | null;
  created_at?: string;
  raw?: unknown;
};

export type ForumDiscussion = TutorForumDiscussion;
export type ForumPost = TutorForumPost;

export type TutorCourseForum = {
  id: string;
  course_id?: string;
  raw?: unknown;
};

export type TutorCourseInstructor = {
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

export type TutorCourseRatingSummary = {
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

type ApiRecord = Record<string, unknown>;

function asApiRecord(value: unknown): ApiRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as ApiRecord)
    : {};
}

export async function createTutorQuiz(
  lessonId: string,
  data: {
    title: string;
    objectives: string;
    duration_minutes: number;
    xp_value: number;
  },
) {
  return apiRequest<any>(`/lessons/${encodeURIComponent(lessonId)}/quizzes/`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function createTutorQuizQuestion(
  quizId: string,
  data: { question: string; question_no: number },
) {
  return apiRequest<any>(`/quizzes/${encodeURIComponent(quizId)}/questions/`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function setTutorQuizQuestionOptions(
  questionId: string,
  data: { answers: string[]; correct_answer: string },
) {
  return apiRequest<any>(`/questions/${encodeURIComponent(questionId)}/options/`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export async function deleteTutorQuiz(quizId: string) {
  return apiRequest<any>(`/quizzes/${encodeURIComponent(quizId)}/`, {
    method: "DELETE",
  });
}

function getApiRecords(payload: unknown, ...collectionKeys: string[]): ApiRecord[] {
  if (Array.isArray(payload)) return payload.map(asApiRecord);
  const response = asApiRecord(payload);
  for (const key of collectionKeys) {
    const records = response[key];
    if (Array.isArray(records)) return records.map(asApiRecord);
  }
  return [];
}

export type TutorProfile = {
  id: string;
  username: string;
  email: string;
  full_name: string;
  first_name: string;
  last_name: string;
  headline: string;
  bio: string;
  expertise: string;
  experience: string;
  momo_number: string;
  momo_provider: string;
  bank_name: string;
  bank_account: string;
  bank_account_name: string;
  phone: string;
  website: string;
  linkedin: string;
  twitter: string;
  youtube: string;
};

const API_BASE = getApiBaseUrl();
const SUPABASE_MEDIA_URL =
  "https://egnysfimxsjlfxsbtnez.supabase.co/storage/v1/object/public/media";
const SUPABASE_THUMBNAIL_BUCKET = "Course_Thumbnails";
const SUPABASE_THUMBNAIL_PREFIX = `https://egnysfimxsjlfxsbtnez.supabase.co/storage/v1/object/public/${SUPABASE_THUMBNAIL_BUCKET}/courses/thumbnails/`;

type SupabaseAuthUser = {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
};

type SupabaseSession = {
  access_token: string;
  refresh_token: string;
  user: SupabaseAuthUser;
};

type SupabaseSignUpResponse = {
  access_token?: string;
  refresh_token?: string;
  user?: SupabaseAuthUser;
};

function isSupabaseAuthUser(
  value: SupabaseSignUpResponse | SupabaseAuthUser,
): value is SupabaseAuthUser {
  return (
    typeof value === "object" && value !== null && "id" in value && typeof value.id === "string"
  );
}

function getSupabaseConfig() {
  return getSharedSupabaseConfig();
}

function normalizeSession(session: SupabaseSession) {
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

export function resolveTutorMedia(value: unknown, folder: "audio" | "pdf" | "ppt" | "thumbnails") {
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
  if (folder === "thumbnails") {
    const legacyThumbnail = media.match(
      /^https?:\/\/[^/]+\/storage\/v1\/(?:object\/public\/media|s3\/media)\/courses\/thumbnails\/(.+)$/i,
    );
    if (legacyThumbnail) return `${SUPABASE_THUMBNAIL_PREFIX}${legacyThumbnail[1]}`;
    if (media.startsWith(SUPABASE_THUMBNAIL_PREFIX)) return media;
  }
  if (/^https?:\/\/[^/]+\/storage\/v1\/s3\/media\//i.test(media)) {
    return media.replace(/\/storage\/v1\/s3\/media\//i, "/storage/v1/object/public/media/");
  }
  if (/^(?:https?:|blob:|data:)/i.test(media)) return media;
  const filename = media.split(/[?#]/, 1)[0].replace(/\\/g, "/").split("/").pop();
  if (!filename) return "";
  let decodedFilename = filename;
  try {
    decodedFilename = decodeURIComponent(filename);
  } catch {
    decodedFilename = filename;
  }
  if (folder === "thumbnails")
    return `${SUPABASE_THUMBNAIL_PREFIX}${encodeURIComponent(decodedFilename)}`;
  return `${SUPABASE_MEDIA_URL}/courses/${folder}/${encodeURIComponent(decodedFilename)}`;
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
      throw new Error("Your tutor session has expired. Please sign in again.");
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

export async function uploadPptPresentation(file: File): Promise<string> {
  return uploadCourseLessonFile(file);
}

export async function uploadCourseLessonFile(file: File): Promise<string> {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mimeTypes: Record<string, string> = {
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  };
  const contentType = mimeTypes[extension];
  if (!contentType) throw new Error("Choose a PPT, PPTX, DOC, or DOCX file.");
  if (file.size > 100 * 1024 * 1024) throw new Error("Course files must be 100 MB or smaller.");

  let session = readSession();
  if (session?.refresh && (!session.access || isAccessTokenExpired(session.access))) {
    const refreshResult = await refreshToken();
    if (refreshResult === "rejected") {
      clearStoredSession();
      throw new Error("Your tutor session has expired. Please sign in again.");
    }
    if (refreshResult === "unavailable") throw createAuthRefreshUnavailableError();
    session = readSession();
  }
  if (!session?.access || isAccessTokenExpired(session.access)) {
    if (session?.access || session?.refresh) clearStoredSession();
    throw new Error("Please sign in again before uploading a presentation.");
  }

  const { url, anonKey } = getSupabaseConfig();
  const safeName =
    file.name
      .split(/[\\/]/)
      .pop()
      ?.replace(/[^a-zA-Z0-9._-]/g, "-") || `course-file.${extension}`;
  const mediaFolder = extension === "ppt" || extension === "pptx" ? "ppt" : "documents";
  const objectPath = `courses/${mediaFolder}/${crypto.randomUUID()}-${safeName}`;
  const encodedPath = objectPath.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(`${url}/storage/v1/object/media/${encodedPath}`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${session.access}`,
      "Content-Type": contentType,
      "Cache-Control": "max-age=3600",
    },
    body: file,
  });
  if (!response.ok) {
    let detail = "";
    try {
      const payload = await response.json();
      detail =
        (typeof payload?.message === "string" && payload.message) ||
        (typeof payload?.error === "string" && payload.error) ||
        (typeof payload?.error_description === "string" && payload.error_description) ||
        "";
    } catch {}
    throw new Error(
      detail
        ? `Course file upload failed (${response.status}): ${detail}`
        : `Course file upload failed (${response.status}). The media bucket or upload policy may not be available.`,
    );
  }
  return `${url}/storage/v1/object/public/media/${encodedPath}`;
}

function toLessonType(rawType: string | undefined | null): string {
  const type = String(rawType ?? "video").toLowerCase();
  if (type === "article" || type === "reading") return "text";
  if (type === "project" || type === "live") return "assignment";
  return ["text", "video", "audio", "document", "assignment", "quiz"].includes(type)
    ? type
    : "video";
}

// The DB stores lesson duration as an integer number of seconds. The builder
// UI (and handleSave's parser) work in a human string like "15 min" / "1h 30m".
// Without this conversion, editing an existing course shows the raw seconds
// value (e.g. "900") in the Duration field.
function formatDurationSeconds(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes <= 0) return "0 min";
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

function formatCourseDuration(value: unknown, fallback: string) {
  const duration = String(value ?? "").trim();
  if (!duration) return fallback;
  const seconds = Number(duration);
  if (!Number.isFinite(seconds)) return duration;
  return seconds > 0 ? formatDurationSeconds(seconds) : fallback;
}

function getStorageKey() {
  return "bridge_skills_tutor_session";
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
  const [pathname, query] = path.split("?", 2);
  const normalizedPath = pathname.replace(/\/+$/, "/");
  if (normalizedPath === "/courses/" && query) return false;
  return (
    normalizedPath === "/health/" ||
    normalizedPath === "/categories/" ||
    normalizedPath === "/certificate-branding/" ||
    normalizedPath === "/courses/"
  );
}

// Cheap, synchronous, no-network check for whether a session is present.
// Use this to decide whether it's worth calling an authenticated endpoint
// at all (e.g. on app boot) instead of firing the request and catching the
// guaranteed 401 when the user is simply logged out.
export function hasStoredSession(): boolean {
  return Boolean(readSession()?.access);
}

export function getStoredSession() {
  return readSession();
}

export function clearStoredSession() {
  writeSession(null);
  redirectToPortalAuth("tutor");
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
  auditAuthEvent("tutor", "refresh_start", 0);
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
        "tutor",
        "refresh_failure",
        Math.round(performance.now() - startedAt),
        refreshResponse.status,
      );
      return isRefreshTokenRejectedStatus(refreshResponse.status) ? "rejected" : "unavailable";
    }
    const data = (await refreshResponse.json()) as SupabaseSession;
    if (data?.access_token) {
      writeSession(normalizeSession(data));
      auditAuthEvent("tutor", "refresh_success", Math.round(performance.now() - startedAt));
      return "success";
    }
    auditAuthEvent("tutor", "refresh_failure", Math.round(performance.now() - startedAt));
    return "unavailable";
  } catch (error) {
    if (error instanceof AuthTimeoutError) {
      auditAuthEvent("tutor", "refresh_timeout", Math.round(performance.now() - startedAt));
    } else {
      auditAuthEvent("tutor", "refresh_failure", Math.round(performance.now() - startedAt));
    }
    return "unavailable";
  }
}

async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  retried = false,
  transientRetry = 0,
): Promise<T> {
  const headers = new Headers(init.headers);
  const method = (init.method ?? "GET").toUpperCase();
  const publicRequest = isPublicApiRequest(method, path);
  let session = readSession();

  if (session?.refresh && isAccessTokenExpired(session.access)) {
    const refreshResult = await refreshToken();
    if (refreshResult === "rejected") {
      if (publicRequest) writeSession(null);
      else clearStoredSession();
      session = null;
    } else if (refreshResult === "unavailable" && !publicRequest) {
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
        ? "Your tutor session has expired. Please sign in again."
        : "Please sign in to access tutor data.";
      const authError = new Error(message) as Error & { status?: number };
      authError.status = 401;
      throw authError;
    }
  }

  if (session?.access && !isAccessTokenExpired(session.access)) {
    headers.set("Authorization", `Bearer ${session.access}`);
  }

  if (!headers.has("Content-Type") && init.body && typeof init.body === "string") {
    headers.set("Content-Type", "application/json");
  }

  const url = `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
  const logTiming = startApiRequestTimer("tutor", method, path);

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
    });
  } catch (error) {
    logTiming("network-error");
    if (method === "GET" && transientRetry === 0) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      return apiRequest<T>(path, init, retried, transientRetry + 1);
    }
    console.error(`API connection failed for ${method} ${path}:`, error);
    const reportError = new Error(
      `${method} ${path.split("?")[0]} failed to connect: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("techbridge-api-error", { detail: reportError }));
    }
    throw new Error(getUserFacingConnectionErrorMessage());
  }
  logTiming(response.status);

  if (!response.ok) {
    if (method === "GET" && transientRetry === 0 && [502, 503, 504].includes(response.status)) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      return apiRequest<T>(path, init, retried, transientRetry + 1);
    }

    if (response.status === 401 && !retried) {
      const refreshResult = await refreshToken();
      if (refreshResult === "success") {
        return apiRequest<T>(path, init, true);
      }
      if (refreshResult === "rejected") {
        clearStoredSession();
        const authError = new Error(
          "Your tutor session has expired. Please sign in again.",
        ) as Error & { status?: number };
        authError.status = 401;
        throw authError;
      }
      throw createAuthRefreshUnavailableError();
    }

    // Read the body exactly once, as text - a Response's body stream can only
    // be consumed a single time. Trying response.json() and, on failure,
    // falling back to response.text() throws ("body stream already read")
    // because the failed .json() call already consumed the stream. That
    // secondary TypeError was masking the real error detail from the server
    // (e.g. an HTML 500 page, which isn't valid JSON).
    let detail = "Request failed";
    try {
      const rawText = await response.text();
      try {
        const payload = JSON.parse(rawText);
        const rawDetail =
          typeof payload === "string"
            ? payload
            : (payload?.error ?? payload?.detail ?? payload?.message ?? payload);
        detail = typeof rawDetail === "string" ? rawDetail : JSON.stringify(rawDetail);
      } catch {
        // Not JSON (e.g. an HTML error page) - fall back to the raw text.
        const exceptionValue = rawText
          .match(/<pre class="exception_value">([\s\S]*?)<\/pre>/i)?.[1]
          ?.replace(/<[^>]+>/g, "")
          .replace(/&quot;/g, '"')
          .replace(/&#x27;|&#39;/g, "'")
          .replace(/&amp;/g, "&")
          .trim();
        detail = exceptionValue || rawText || detail;
      }
    } catch {
      // Body couldn't be read at all - keep the default message.
    }
    const isReadOnlyMediaFailure = /read-only file system|var\/task\/media/i.test(detail);
    const isPayloadTooLarge =
      response.status === 413 ||
      /content too large|request entity too large|payload too large/i.test(detail);
    const isLessonCommentsSetupError =
      response.status === 503 && /^Lesson comments are not enabled in the database\./i.test(detail);
    const message = isReadOnlyMediaFailure
      ? "Uploads are temporarily unavailable. Please try again later."
      : isPayloadTooLarge
        ? "This file is too large to upload. Choose a smaller file and try again."
        : isLessonCommentsSetupError
          ? detail
          : getUserFacingErrorMessage(detail, response.status);
    if (message !== detail) {
      console.error(`API request failed for ${method} ${path} (${response.status}).`);
    }
    const httpError = new Error(message) as Error & { status?: number };
    httpError.status = response.status;
    if (response.status >= 500 && typeof window !== "undefined") {
      const reportDetail = /^\s*(?:<|\{|\[)/.test(detail)
        ? "The server returned a non-JSON error response."
        : detail;
      const reportError = new Error(
        `${method} ${path.split("?")[0]} failed with HTTP ${response.status}: ${reportDetail.slice(0, 1000)}`,
      );
      reportError.name = "ApiRequestError";
      window.dispatchEvent(new CustomEvent("techbridge-api-error", { detail: reportError }));
    }
    throw httpError;
  }

  if (response.status === 204) return null as T;
  return (await response.json()) as T;
}

export async function submitClientErrorReport(error: Error): Promise<void> {
  await apiRequest("/errors/", {
    method: "POST",
    body: JSON.stringify({
      application: "tutor",
      message: error.message,
      stack: error.stack ?? "",
      pathname: window.location.pathname,
    }),
  });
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

export async function register(payload: {
  email: string;
  password: string;
  first_name: string;
  second_name: string;
}) {
  const email = payload.email.trim();
  const firstName = payload.first_name.trim();
  const secondName = payload.second_name.trim();
  if (!email || !payload.password || !firstName || !secondName) {
    throw new Error("Email, password, first name, and second name are required.");
  }

  const redirectTo = encodeURIComponent(getConfirmationRedirectUrl());
  const data = await supabaseAuthRequest<SupabaseSignUpResponse | SupabaseAuthUser>(
    `/signup?redirect_to=${redirectTo}`,
    {
      email,
      password: payload.password,
      data: {
        first_name: firstName,
        second_name: secondName,
        role: "Tutor",
      },
    },
  );

  return isSupabaseAuthUser(data) ? { user: data } : data;
}

export async function completeSignupEmailConfirmation(hash: string, search: string) {
  const confirmedSession = await verifySignupConfirmation(hash, search);
  const session = normalizeSession(confirmedSession);
  writeSession(session, true);
  return session;
}

export function resendSignupEmail(email: string) {
  return resendSignupConfirmation(email);
}

// Rest of your api.ts functions remain the same...

export async function logout() {
  writeSession(null);
}

function countEmbeddedLessons(modules: unknown[]) {
  return modules.reduce<number>((count, module) => {
    if (typeof module !== "object" || module === null || !("lessons" in module)) return count;
    return count + (Array.isArray(module.lessons) ? module.lessons.length : 0);
  }, 0);
}

function normalizeCourses(payload: any): ApiCourse[] {
  const list = Array.isArray(payload) ? payload : (payload?.results ?? []);
  return list.map((item: any) => {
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
    const category =
      item?.category?.name ??
      item?.category_name ??
      (typeof item?.category === "string" ? item.category : undefined) ??
      "General";
    const title = String(item?.title ?? "");
    const price = Number(item?.price ?? 0);
    const currency = String(item?.currency ?? "").toUpperCase();
    return {
      id: String(item?.id ?? item?.slug ?? ""),
      slug: String(item?.slug ?? ""),
      title,
      instructor: item?.instructor?.full_name ?? "Instructor",
      instructorTitle: item?.instructor?.headline ?? "Course instructor",
      category: String(category),
      level: String(item?.level ?? "Fundamental"),
      duration: "",
      students: 0,
      rating: 0,
      reviews: 0,
      certificate: Boolean(
        item?.certificate ?? item?.certificate_enabled ?? item?.has_certificate ?? false,
      ),
      price: price > 0 ? `${currency ? `${currency} ` : ""}${price.toLocaleString()}` : "Free",
      status: String(item?.status ?? "Published"),
      image: title.toLowerCase().includes("network")
        ? "network"
        : title.toLowerCase().includes("security")
          ? "security"
          : "code",
      thumbnail:
        resolveTutorMedia(
          item?.thumbnail ?? item?.thumbnail_url ?? item?.cover_image ?? item?.image,
          "thumbnails",
        ) || null,
      color: "#15803D",
      description: String(item?.description ?? item?.summary ?? "").trim(),
      summary: String(item?.summary ?? "").trim() || undefined,
      modules: Number(item?.total_modules ?? item?.module_count ?? item?.modules_count) || rawModules.length,
      lessons,
      raw: item,
    };
  });
}

export async function getCourses(): Promise<ApiCourse[]> {
  const [coursePayload, enrollmentPayload] = await Promise.all([
    apiRequest<any>("/courses/"),
    apiRequest<any>("/enrollments/").catch(() => null),
  ]);
  const courses = normalizeCourses(coursePayload);
  const records = getApiRecords(
    enrollmentPayload,
    "results",
    "enrollments",
    "students",
    "data",
  );
  const learnerIdsByCourse = new Map<string, Set<string>>();
  for (const record of records) {
    const course = asApiRecord(record.course);
    const courseId = String(record.course_id ?? course.id ?? "").trim();
    if (!courseId) continue;
    const status = String(record.status ?? "active").toLowerCase();
    if (["expired", "cancelled", "dropped"].includes(status)) continue;
    const user = asApiRecord(record.user);
    const learnerId = String(record.user_id ?? record.student_id ?? user.id ?? "").trim();
    if (!learnerId) continue;
    if (!learnerIdsByCourse.has(courseId)) learnerIdsByCourse.set(courseId, new Set());
    learnerIdsByCourse.get(courseId)!.add(learnerId);
  }
  return courses.map((course) => {
    const count = learnerIdsByCourse.get(course.id)?.size;
    return count === undefined ? course : { ...course, students: count };
  });
}

export async function getTutorCourses(): Promise<ApiCourse[]> {
  const statuses = encodeURIComponent("Draft|Pending Approval|Published|Cancelled");
  return normalizeCourses(await apiRequest<any>(`/courses/?status=${statuses}`));
}

export async function getTutorCourseInstructor(courseId: string): Promise<TutorCourseInstructor> {
  const payload = await apiRequest<{ instructor?: TutorCourseInstructor }>(
    `/courses/${encodeURIComponent(courseId)}/instructor/`,
  );
  if (!payload.instructor) {
    throw new Error("The API did not return instructor details for this course.");
  }
  const instructor = payload.instructor;
  return {
    ...instructor,
    avatar: instructor.avatar ?? instructor.avatar_url ?? instructor.profile_picture ?? null,
  };
}

export async function getTutorCourseRating(courseId: string): Promise<TutorCourseRatingSummary> {
  const response = asApiRecord(
    await apiRequest<unknown>(`/courses/${encodeURIComponent(courseId)}/`),
  );
  const course = asApiRecord(response.course ?? response);
  const notes = Array.isArray(course.rating_notes)
    ? course.rating_notes.map((value) => {
        const note = asApiRecord(value);
        return {
          rating: Number(note.rating ?? 0),
          note: String(note.note ?? ""),
          created_at: String(note.created_at ?? ""),
        };
      })
    : [];
  return {
    avg_rating: Number(course.avg_rating ?? course.rating ?? 0),
    total_reviews: Number(course.total_reviews ?? course.reviews ?? 0),
    my_rating: null,
    my_note: null,
    can_rate: false,
    notes,
  };
}

export async function submitTutorCourseRating(
  _courseId: string,
  _rating: number,
  _note?: string,
): Promise<TutorCourseRatingSummary> {
  throw new Error("Course ratings can only be submitted by students.");
}

export async function getTutorLearningEnrollments(): Promise<TutorLearningEnrollment[]> {
  const tutorId = String(readSession()?.user?.id ?? "").trim();
  if (!tutorId) throw new Error("Sign in to load your learning courses.");

  const payload = await apiRequest<unknown>("/enrollments/");
  const records = getApiRecords(payload, "results");
  return records
    .filter((record) => String(record.status ?? "").toLowerCase() !== "withdrawn")
    .filter((record) => {
      const user = asApiRecord(record.user);
      return String(record.user_id ?? user.id ?? "") === tutorId;
    })
    .map((record) => {
      const course = asApiRecord(record.course);
      return {
        id: String(record.id ?? ""),
        courseId: String(record.course_id ?? course.id ?? ""),
        courseTitle: String(course.title ?? record.course_title ?? ""),
        courseSlug: String(course.slug ?? record.course_slug ?? ""),
        status: String(record.status ?? "Active"),
        startsAt: String(record.starts_at ?? record.enrolled_at ?? ""),
        expiresAt: String(record.expires_at ?? ""),
      };
    })
    .filter((enrollment) => Boolean(enrollment.courseId));
}

export async function getTutorLearningProgressByCourse(): Promise<Record<string, number>> {
  const response = asApiRecord(await apiRequest<unknown>("/analytics/student/"));
  const analytics = asApiRecord(response.analytics ?? response);
  const records = getApiRecords(analytics.course_progress);
  return Object.fromEntries(
    records.flatMap((record) => {
      const courseId = String(record.course_id ?? asApiRecord(record.course).id ?? "").trim();
      if (!courseId) return [];
      const progress = Number(record.completion_percent);
      return [[courseId, Number.isFinite(progress) ? Math.min(100, Math.max(0, progress)) : 0]];
    }),
  );
}

export async function enrollAsTutorLearner(courseId: string) {
  return apiRequest<unknown>("/enrollments/", {
    method: "POST",
    body: JSON.stringify({ course_id: courseId }),
  });
}

export async function withdrawTutorFromCourse(enrollmentId: string) {
  return apiRequest<{ enrollment: unknown }>(
    `/enrollments/${encodeURIComponent(enrollmentId)}/withdraw/`,
    { method: "POST" },
  );
}

export async function getTutorLessonProgress(): Promise<string[]> {
  const payload = await apiRequest<unknown>("/lesson-progress/");
  const records = getApiRecords(payload, "results", "progress");
  return records
    .filter((record) => Boolean(record.completed_at ?? record.completed))
    .map((record) => String(record.lesson_id ?? asApiRecord(record.lesson).id ?? ""))
    .filter(Boolean);
}

export async function completeTutorLearnerLesson(lessonId: string) {
  return apiRequest<unknown>(`/lessons/${encodeURIComponent(lessonId)}/complete/`, {
    method: "POST",
  });
}

export async function getTutorLessonComments(lessonId: string): Promise<LessonComment[]> {
  const payload = await apiRequest<{ results?: LessonComment[] }>(
    `/lessons/${encodeURIComponent(lessonId)}/comments/`,
  );
  if (!Array.isArray(payload?.results)) {
    throw new Error("The API returned an invalid lesson comments response.");
  }
  return payload.results;
}

export async function postTutorLessonComment(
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

export async function getTutorLessonQuizzes(lessonId: string) {
  const payload = await apiRequest<unknown>(`/lessons/${encodeURIComponent(lessonId)}/quizzes/`);
  return getApiRecords(payload, "results", "quizzes")
    .map((quiz) => ({
      id: String(quiz.id ?? ""),
      title: String(quiz.title ?? quiz.objectives ?? "Course quiz"),
      objectives: String(quiz.objectives ?? ""),
      lessonId: String(quiz.lesson_id ?? lessonId),
      durationMinutes: Number(quiz.duration_minutes ?? 10),
      xpValue: Number(quiz.xp_value ?? 0),
    }))
    .filter((quiz) => Boolean(quiz.id));
}

export async function getTutorQuizQuestions(quizId: string) {
  const payload = await apiRequest<unknown>(`/quizzes/${encodeURIComponent(quizId)}/questions/`);
  return getApiRecords(payload, "results", "questions");
}

export async function getTutorLearningQuiz(quizId: string): Promise<TutorLearningQuiz> {
  const [quizPayload, questionsPayload] = await Promise.all([
    apiRequest<unknown>(`/quizzes/${encodeURIComponent(quizId)}/`),
    apiRequest<unknown>(`/quizzes/${encodeURIComponent(quizId)}/questions/`),
  ]);
  const quizResponse = asApiRecord(quizPayload);
  const quiz = asApiRecord(quizResponse.quiz ?? quizResponse);
  const questions = getApiRecords(questionsPayload, "results", "questions");
  const sessionPayload = await apiRequest<unknown>(
    `/quizzes/${encodeURIComponent(quizId)}/attempts/start/`,
    { method: "POST" },
  );
  const sessionResponse = asApiRecord(sessionPayload);
  const attemptSession = asApiRecord(sessionResponse.attempt_session ?? sessionResponse);
  const attemptSessionId = String(attemptSession.id ?? "");
  const startedAt = String(attemptSession.started_at ?? "");
  if (!attemptSessionId || !startedAt) {
    throw new Error("The API did not return a timed quiz attempt session.");
  }
  return {
    id: String(quiz.id ?? quizId),
    title: String(quiz.title ?? quiz.objectives ?? "Course quiz"),
    objectives: String(quiz.objectives ?? ""),
    durationMinutes: Number(attemptSession.duration_minutes ?? quiz.duration_minutes ?? 10),
    attemptSessionId,
    startedAt,
    questions: questions
      .map((question) => ({
        id: String(question.id ?? ""),
        question: String(question.question ?? ""),
        answers: Array.isArray(question.answers)
          ? question.answers.map((answer) => String(answer))
          : [],
      }))
      .filter((question) => Boolean(question.id && question.question && question.answers.length)),
  };
}

export async function submitTutorLearningQuiz(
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

export async function getTutorModuleResourceUrl(moduleId: string, path: string): Promise<string> {
  const payload = await apiRequest<{ signed_url?: string }>(
    `/modules/${encodeURIComponent(moduleId)}/resources/signed-url/`,
    {
      method: "POST",
      body: JSON.stringify({ path }),
    },
  );
  if (!payload?.signed_url) {
    throw new Error("The API did not return a signed learning resource URL.");
  }
  return payload.signed_url;
}

export async function getPublishedTutorCourses(tutorId: string) {
  const normalizedTutorId = tutorId.trim();
  if (!normalizedTutorId) throw new Error("A tutor ID is required to load tutor courses.");

  const courses = await getCourses();
  return courses.filter((course) => {
    const raw = course.raw;
    const instructor = raw?.instructor ?? raw?.tutor;
    const instructorId =
      raw?.instructor_id ??
      raw?.tutor_id ??
      (typeof instructor === "object" && instructor !== null
        ? (instructor as Record<string, unknown>).id
        : instructor);
    const status = String(raw?.status ?? "").toLowerCase();
    return (
      status === "published" && instructorId != null && String(instructorId) === normalizedTutorId
    );
  });
}

export async function getStudents() {
  const normalizeStudent = (item: any, index: number, fallbackCourse: any = {}) => {
    const user =
      item?.user ??
      item?.student ??
      item?.learner ??
      item?.profile ??
      item?.user_detail ??
      item ??
      {};
    const course = item?.course ?? item?.course_detail ?? item?.course_data ?? fallbackCourse ?? {};
    const progressValue =
      typeof item?.progress === "object"
        ? (item.progress?.percentage ??
          item.progress?.progress ??
          item.progress?.completion_percentage)
        : (item?.progress ?? item?.completion_percentage ?? item?.completion);
    const enrolledAt = item?.enrolled_at ?? item?.created_at ?? item?.joined_at;
    return {
      id: item?.id ?? user?.id ?? `student-${index}`,
      name:
        user?.full_name ||
        [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
        user?.username ||
        user?.email ||
        "Student",
      email: user?.email || "",
      avatar: user?.avatar ?? user?.profile_picture ?? null,
      course:
        course?.title ||
        item?.course_title ||
        item?.course_name ||
        fallbackCourse?.title ||
        "Course",
      courseSlug: course?.slug || item?.course_slug || fallbackCourse?.slug,
      progress: Math.min(100, Math.max(0, Number(progressValue ?? 0))),
      grade:
        item?.grade ??
        item?.final_grade ??
        (item?.completion_timing === "early"
          ? "Early completion"
          : item?.completion_timing === "on_time"
            ? "On-time completion"
            : item?.completion_timing === "late"
              ? "Late completion"
              : "—"),
      status: item?.status ?? "active",
      enrolled: enrolledAt
        ? new Date(enrolledAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
        : "Recently",
      raw: item,
    };
  };

  let enrollmentStudents: any[] = [];
  try {
    const payload = await apiRequest<any>("/enrollments/");
    const list = Array.isArray(payload)
      ? payload
      : (payload?.results ?? payload?.enrollments ?? payload?.students ?? payload?.data ?? []);
    enrollmentStudents = list.map((item: any, index: number) => normalizeStudent(item, index));
  } catch {
    enrollmentStudents = [];
  }
  if (enrollmentStudents.length > 0) return enrollmentStudents;

  try {
    const tutorStudentsPayload = await apiRequest<any>("/tutor/students/");
    const tutorStudents = Array.isArray(tutorStudentsPayload)
      ? tutorStudentsPayload
      : (tutorStudentsPayload?.results ??
        tutorStudentsPayload?.students ??
        tutorStudentsPayload?.data ??
        []);
    if (tutorStudents.length > 0) {
      return tutorStudents.map((item: any, index: number) =>
        normalizeStudent(
          {
            ...item,
            id: item?.user_id ?? item?.id,
            user: {
              id: item?.user_id,
              first_name: item?.first_name,
              last_name: item?.second_name,
              second_name: item?.second_name,
              email: item?.email,
              avatar: item?.avatar,
            },
            course: item?.course ?? item?.course_detail,
            progress: item?.progress ?? item?.completion_percentage ?? 0,
          },
          index,
        ),
      );
    }
  } catch {
    // Fall through to course-embedded enrollment data.
  }

  try {
    const courses = await getCourses();
    const embeddedStudents = courses.flatMap((course: any) => {
      const raw = course?.raw ?? {};
      const records = Array.isArray(course?.students)
        ? course.students
        : Array.isArray(raw.enrollments)
          ? raw.enrollments
          : Array.isArray(raw.students)
            ? raw.students
            : Array.isArray(raw.learners)
              ? raw.learners
              : Array.isArray(raw.enrolled_students)
                ? raw.enrolled_students
                : Array.isArray(raw.participants)
                  ? raw.participants
                  : [];

      return records.length > 0
        ? records.map((item: any, idx: number) => normalizeStudent(item, idx, course))
        : [];
    });

    const deduped = embeddedStudents.filter(
      (student: any, index: number, arr: any[]) =>
        arr.findIndex((entry: any) => entry.id === student.id) === index,
    );
    return deduped.map((student: any, index: number) => ({
      ...student,
      id: student.id || `student-${index}`,
    }));
  } catch {
    return [];
  }
}

export async function getTutorAnalytics() {
  const payload = await apiRequest<any>("/analytics/tutor/");
  return payload?.analytics ?? payload;
}

export async function getCourseCategories(): Promise<CourseCategory[]> {
  const payload = await apiRequest<CourseCategory[] | { results?: CourseCategory[] }>(
    "/categories/",
  );
  const categories = Array.isArray(payload) ? payload : (payload.results ?? []);
  return categories.map((category) => ({ ...category, id: String(category.id) }));
}

export type CourseWritePayload = {
  title: string;
  slug: string;
  summary: string;
  description: string;
  language?: string;
  level: "General" | "Fundamental" | "Intermediate" | "Advanced";
  status?: "Draft" | "Pending Approval" | "Published" | "Cancelled";
  category_id?: string | null;
  price?: number;
  currency?: string | null;
  thumbnail_url?: string | null;
  outcomes?: string[];
  requirements?: string[];
  certificate?: boolean;
  certificate_price?: number;
  certificate_template?: CertificateTemplateId;
  timeframe_days?: number;
  weekly_plan?: WeeklyPlanWeek[];
};

export async function createCourse(course: CourseWritePayload) {
  return await apiRequest<any>("/courses/", {
    method: "POST",
    body: JSON.stringify(course),
  });
}

export async function patchCourse(courseId: string, data: Partial<CourseWritePayload>) {
  if (data.status === "Published") {
    return await apiRequest<any>(`/courses/${encodeURIComponent(courseId)}/reviews/`, {
      method: "POST",
      body: JSON.stringify({ action: "submit" }),
    });
  }
  return await apiRequest<any>(`/courses/${encodeURIComponent(courseId)}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export type CourseReviewRecord = {
  id: string;
  reviewer_id: string | null;
  action: "submitted" | "approved" | "changes_requested";
  rubric: Record<string, boolean>;
  feedback: string | null;
  created_at: string;
};

export async function getCourseReviewHistory(courseId: string): Promise<CourseReviewRecord[]> {
  const payload = await apiRequest<{ results?: CourseReviewRecord[] }>(
    `/courses/${encodeURIComponent(courseId)}/reviews/`,
  );
  if (!Array.isArray(payload.results)) {
    throw new Error("The API did not return course review history.");
  }
  return payload.results;
}

export async function deleteCourse(
  courseId: string,
): Promise<{ deleted: boolean; course_id: string }> {
  return apiRequest<{ deleted: boolean; course_id: string }>(
    `/courses/${encodeURIComponent(courseId)}/`,
    {
      method: "DELETE",
    },
  );
}

export async function getCourse(slug: string) {
  const payload = await apiRequest<any>(`/courses/${encodeURIComponent(slug)}/`);
  return payload?.course ?? payload;
}

export async function getCourseLessons(courseSlug: string) {
  const modules = await getCourseModules(courseSlug);
  return modules.flatMap((module: any) => module.lessons ?? []);
}

export async function getProfile() {
  const response = await apiRequest<{ profile: any }>("/me/");
  const profile = response.profile;
  const metadata = readSession()?.user?.metadata ?? {};
  const sessionUser = readSession()?.user;
  return {
    ...profile,
    id: sessionUser?.id ?? profile?.id ?? profile?.user_id ?? null,
    first_name: profile?.first_name ?? metadata.first_name,
    second_name: profile?.second_name ?? metadata.second_name,
    email: readSession()?.user?.email ?? profile?.email,
    phone: metadata.phone ?? profile?.phone,
    country: metadata.country ?? profile?.country,
    date_of_birth: metadata.date_of_birth ?? profile?.date_of_birth,
    bio: profile?.bio ?? metadata.bio,
    area_of_expertise: profile?.area_of_expertise ?? metadata.area_of_expertise ?? "",
    academic_credentials: profile?.academic_credentials ?? metadata.academic_credentials ?? "",
    cv_url: profile?.cv_url ?? metadata.cv_url ?? "",
    avatar: readSession()?.user?.avatar ?? profile?.avatar ?? null,
  };
}

async function getProfileSession() {
  let session = readSession();
  if (session?.refresh && (!session.access || isAccessTokenExpired(session.access))) {
    const refreshResult = await refreshToken();
    if (refreshResult === "rejected") {
      clearStoredSession();
      throw new Error("Your tutor session has expired. Please sign in again.");
    }
    if (refreshResult === "unavailable") throw createAuthRefreshUnavailableError();
    session = readSession();
  }
  if (!session?.access || isAccessTokenExpired(session.access)) {
    if (session?.access || session?.refresh) clearStoredSession();
    throw new Error(
      session
        ? "Your tutor session has expired. Please sign in again."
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

export async function uploadTutorCv(file: File): Promise<string> {
  const session = await getProfileSession();
  const { url, anonKey } = getSupabaseConfig();
  return uploadTutorCvToStorage({
    file,
    userId: String(session.user?.id ?? ""),
    supabaseUrl: url,
    anonKey,
    accessToken: session.access,
  });
}

export async function getTutorCvDownloadUrl(): Promise<string> {
  const payload = await apiRequest<{ download_url?: string }>("/me/tutor-cv/");
  if (!payload.download_url) {
    throw new Error("The API did not return a secure CV download URL.");
  }
  return payload.download_url;
}

export async function removeTutorCv(): Promise<void> {
  await apiRequest<{ removed?: boolean }>("/me/tutor-cv/", { method: "DELETE" });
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

  const publicTutorFields = [
    "first_name",
    "second_name",
    "bio",
    "area_of_expertise",
    "academic_credentials",
    "cv_url",
  ];
  if (publicTutorFields.includes(field)) {
    await apiRequest("/me/tutor-profile/", {
      method: "PATCH",
      body: JSON.stringify({ [field]: value }),
    });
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

export async function getMyCertificates() {
  const payload = await apiRequest<any>("/certificates/");
  return (
    Array.isArray(payload)
      ? payload
      : (payload?.results ?? payload?.certificates ?? payload?.data ?? [])
  ) as any[];
}

export async function getCertificateBranding(): Promise<CertificateBranding> {
  const response = await apiRequest<{ branding: CertificateBranding }>("/certificate-branding/");
  return response.branding;
}

export async function getTutorStudents(courseIds: string[]) {
  const allowedCourseIds = new Set(courseIds.map((id) => id.trim()).filter(Boolean));
  if (allowedCourseIds.size === 0) return [];

  const payload = await apiRequest<unknown>("/tutor/students/");
  const records = getApiRecords(payload, "results", "enrollments", "students", "data");
  return records.filter((record) => {
    const course = asApiRecord(record.course ?? record.course_detail ?? record.course_data);
    const courseReference = record.course_id ?? course.id ?? record.enrolled_course_id ?? "";
    const courseId =
      typeof courseReference === "object" && courseReference !== null
        ? String(asApiRecord(courseReference).id ?? "")
        : String(courseReference);
    return allowedCourseIds.has(courseId);
  });
}

export async function issueCertificate(data: { user_id: string; course_id: string }) {
  return apiRequest<any>("/certificates/", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getQuizzesForCourse(courseId: string) {
  const modules = await getCourseModules(courseId);
  const quizGroups = await Promise.all(
    modules.flatMap((module: any) =>
      (module.lessons ?? []).map(async (lesson: any) => {
        const payload = await apiRequest<any>(`/lessons/${encodeURIComponent(lesson.id)}/quizzes/`);
        const quizzes = Array.isArray(payload)
          ? payload
          : (payload?.results ?? payload?.quizzes ?? []);
        return quizzes.map((quiz: any) => ({ ...quiz, module_title: module.title }));
      }),
    ),
  );
  return quizGroups.flat();
}

export async function getQuizAttempts(quizId: string) {
  const payload = await apiRequest<any>(`/quizzes/${encodeURIComponent(quizId)}/attempts/`);
  return (
    Array.isArray(payload) ? payload : (payload?.results ?? payload?.attempts ?? [])
  ) as any[];
}

export async function getModuleAssignments(moduleId: string) {
  const payload = await apiRequest<any>(`/modules/${encodeURIComponent(moduleId)}/assignments/`);
  return Array.isArray(payload) ? payload : (payload?.results ?? payload?.assignments ?? []);
}

export async function createModuleAssignment(
  moduleId: string,
  data: {
    title: string;
    questions: string;
    total_score?: number | null;
    pass_mark?: number;
    lesson_id?: string | null;
  },
) {
  return apiRequest<any>(`/modules/${encodeURIComponent(moduleId)}/assignments/`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateAssignment(
  assignmentId: string,
  data: {
    title?: string;
    questions?: string;
    total_score?: number | null;
    pass_mark?: number;
    module_id?: string;
    lesson_id?: string | null;
  },
) {
  return apiRequest<unknown>(`/assignments/${encodeURIComponent(assignmentId)}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function getAssignmentSubmissions(assignmentId: string) {
  const payload = await apiRequest<any>(
    `/assignments/${encodeURIComponent(assignmentId)}/submissions/`,
  );
  return Array.isArray(payload) ? payload : (payload?.results ?? payload?.submissions ?? []);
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

export async function reviewAssignmentSubmission(submissionId: string, data: { score: number }) {
  return apiRequest<any>(`/assignment-submissions/${encodeURIComponent(submissionId)}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function getNotifications() {
  try {
    const payload = await apiRequest<any>("/notifications/");
    return (Array.isArray(payload) ? payload : (payload?.results ?? [])) as any[];
  } catch {
    return [];
  }
}

export async function getCourseForum(courseId: string) {
  try {
    const payload = await apiRequest<any>(`/courses/${encodeURIComponent(courseId)}/forum/`);
    const forum = payload?.forum ?? payload;
    const id = String(forum?.id ?? forum?.forum_id ?? "");
    if (!id) return null;
    return {
      id,
      course_id: forum?.course_id ? String(forum.course_id) : courseId,
      raw: forum,
    } satisfies TutorCourseForum;
  } catch (error) {
    if (error instanceof Error && "status" in error && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function createCourseForum(courseId: string): Promise<TutorCourseForum> {
  const payload = await apiRequest<any>(`/courses/${encodeURIComponent(courseId)}/forum/`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  const forum = payload?.forum ?? payload;
  const id = String(forum?.id ?? forum?.forum_id ?? "");
  if (!id) throw new Error("The API did not return the created course forum.");
  return {
    id,
    course_id: forum?.course_id ? String(forum.course_id) : courseId,
    raw: forum,
  };
}

export async function getForumDiscussions(forumId: string): Promise<TutorForumDiscussion[]> {
  const payload = await apiRequest<any>(`/forums/${encodeURIComponent(forumId)}/discussions/`);
  const list = Array.isArray(payload) ? payload : (payload?.results ?? payload?.discussions ?? []);
  if (!Array.isArray(list)) throw new Error("The API did not return course forum discussions.");
  return list.map((item: any) => ({
    id: String(item?.id ?? ""),
    title: String(item?.title ?? "Discussion"),
    forum_id: item?.forum_id ? String(item.forum_id) : undefined,
    created_by: item?.created_by ? String(item.created_by?.id ?? item.created_by) : undefined,
    created_at: item?.created_at,
    updated_at: item?.updated_at,
    profile_image: item?.profile_image ?? null,
    raw: item,
  }));
}

export async function createForumDiscussion(forumId: string, title: string) {
  return apiRequest<any>(`/forums/${encodeURIComponent(forumId)}/discussions/`, {
    method: "POST",
    body: JSON.stringify({ title }),
  });
}

export async function getForumDiscussion(discussionId: string): Promise<TutorForumDiscussion> {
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
    created_by: item?.created_by ? String(item.created_by?.id ?? item.created_by) : undefined,
    created_at: item?.created_at,
    updated_at: item?.updated_at,
    profile_image: item?.profile_image ?? null,
    raw: item,
  };
}

export async function getDiscussionPosts(discussionId: string): Promise<TutorForumPost[]> {
  const payload = await apiRequest<any>(`/discussions/${encodeURIComponent(discussionId)}/posts/`);
  const list = Array.isArray(payload) ? payload : (payload?.results ?? payload?.posts ?? []);
  if (!Array.isArray(list)) throw new Error("The API did not return discussion posts.");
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

export async function getAIProviders() {
  try {
    return await apiRequest<any>("/ai/providers/");
  } catch {
    return null;
  }
}

export async function generateCourseTitle(prompt: string) {
  try {
    return await apiRequest<any>("/ai/course/title/", {
      method: "POST",
      body: JSON.stringify({ prompt }),
    });
  } catch {
    return null;
  }
}

export async function generateCourseDescription(prompt: string) {
  try {
    return await apiRequest<any>("/ai/course/desc/", {
      method: "POST",
      body: JSON.stringify({ prompt }),
    });
  } catch {
    return null;
  }
}

export async function getCourseModules(courseId: string) {
  const modulePayload = await apiRequest<any>(`/courses/${encodeURIComponent(courseId)}/modules/`);
  const moduleItems = Array.isArray(modulePayload)
    ? modulePayload
    : (modulePayload?.results ?? modulePayload?.modules ?? []);
  return Promise.all(
    moduleItems.map(async (module: any, index: number) => {
      const moduleId = String(module?.id ?? "");
      let lessonItems = module?.lessons;
      if (!Array.isArray(lessonItems)) {
        const lessonPayload = await apiRequest<any>(
          `/modules/${encodeURIComponent(moduleId)}/lessons/`,
        );
        lessonItems = Array.isArray(lessonPayload)
          ? lessonPayload
          : (lessonPayload?.results ?? lessonPayload?.lessons ?? []);
      }
      return {
        ...module,
        id: moduleId,
        title: String(module?.title ?? `Module ${index + 1}`),
        description: String(module?.description ?? ""),
        module_order: Number(module?.position ?? index + 1),
        _persisted: true,
        lessons: lessonItems.map((lesson: any, lessonIndex: number) => ({
          ...lesson,
          id: String(lesson?.id ?? ""),
          title: String(lesson?.title ?? `Lesson ${lessonIndex + 1}`),
          type: String(lesson?.type ?? "Video"),
          position: Number(lesson?.position ?? lessonIndex + 1),
          contentUrl: String(lesson?.content_url ?? ""),
          notesText: typeof lesson?.notes?.text === "string" ? lesson.notes.text : "",
          xpReward: Number(lesson?.xp_value ?? 0),
          _persisted: true,
        })),
      };
    }),
  );
}

export async function createTutorModule(courseId: string, data: Record<string, any>) {
  return await apiRequest<any>(`/courses/${encodeURIComponent(courseId)}/modules/`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateTutorModule(moduleId: string, data: Record<string, any>) {
  return await apiRequest<any>(`/modules/${encodeURIComponent(moduleId)}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function deleteTutorModule(moduleId: string) {
  return await apiRequest<void>(`/modules/${encodeURIComponent(moduleId)}/`, {
    method: "DELETE",
  });
}

export async function createTutorLesson(moduleId: string, data: Record<string, any>) {
  return await apiRequest<any>(`/modules/${encodeURIComponent(moduleId)}/lessons/`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updateTutorLesson(lessonId: string, data: Record<string, any>) {
  return await apiRequest<any>(`/lessons/${encodeURIComponent(lessonId)}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function deleteTutorLesson(lessonId: string) {
  return await apiRequest<void>(`/lessons/${encodeURIComponent(lessonId)}/`, {
    method: "DELETE",
  });
}

export type TutorPaymentDestination = {
  configured: boolean;
  settlement_method: "merchant" | "mobile_money" | "bank" | null;
  masked_last_four: string | null;
};

export async function getTutorPaymentDestination() {
  return apiRequest<{ destination: TutorPaymentDestination }>("/tutor/payment-destination/");
}

export async function saveTutorPaymentDestination(
  payload:
    | { settlement_method: "merchant"; merchant_account_no: string }
    | { settlement_method: "mobile_money"; phone_number: string }
    | {
        settlement_method: "bank";
        bank_code: string;
        account_number: string;
        account_name: string;
      },
) {
  return apiRequest<{
    destination: TutorPaymentDestination;
    cleanup_pending: boolean;
  }>("/tutor/payment-destination/", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
