import {
  Check,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Volume2,
  Maximize,
  Settings,
  FileText,
  Download,
  ChevronDown,
  Minimize,
  VolumeX,
  FileSpreadsheet,
  ExternalLink,
  Lock,
  ChevronUp,
  List,
  X,
  Star,
  Clock,
} from "lucide-react";
import { lazy, Suspense, useEffect, useState, useMemo, useRef, type ReactNode } from "react";
import {
  getLocalStudyState,
  saveLocalLessonPosition,
  saveLocalStudyState,
} from "../lib/study-progress";
import type { Course, CourseRatingSummary, Quiz } from "../lib/api";
import { AudioPlayer } from "./audio-player";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Button } from "./ui/button";
import "../course-study.css";

const PdfViewer = lazy(() =>
  import("./pdf-viewer").then(({ PdfViewer }) => ({ default: PdfViewer })),
);
const PptViewer = lazy(() =>
  import("./ppt-viewer").then(({ PptViewer }) => ({ default: PptViewer })),
);

function getMockMediaUrl(value: unknown) {
  if (typeof value === "string") return value;
  if (typeof value !== "object" || value === null) return "";
  const media = value as { url?: unknown; path?: unknown; file?: unknown };
  return String(media.url ?? media.path ?? media.file ?? "");
}

function formatQuizDuration(minutes: number) {
  if (!Number.isFinite(minutes) || minutes <= 0) return "Time limit unavailable";
  let totalSeconds = Math.ceil(minutes * 60);
  const hours = Math.floor(totalSeconds / 3600);
  totalSeconds %= 3600;
  const remainingMinutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const parts = [
    hours ? `${hours} ${hours === 1 ? "hour" : "hours"}` : "",
    remainingMinutes ? `${remainingMinutes} ${remainingMinutes === 1 ? "minute" : "minutes"}` : "",
    seconds ? `${seconds} ${seconds === 1 ? "second" : "seconds"}` : "",
  ].filter(Boolean);
  return parts.join(" ") || "Less than a second";
}

function formatRemainingQuizTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "Time remaining unavailable";
  let remaining = Math.max(0, Math.ceil(seconds));
  const hours = Math.floor(remaining / 3600);
  remaining %= 3600;
  const minutes = Math.floor(remaining / 60);
  const remainingSeconds = remaining % 60;
  const parts = [
    hours ? `${hours} ${hours === 1 ? "hour" : "hours"}` : "",
    minutes ? `${minutes} ${minutes === 1 ? "minute" : "minutes"}` : "",
    remainingSeconds || (!hours && !minutes)
      ? `${remainingSeconds} ${remainingSeconds === 1 ? "second" : "seconds"}`
      : "",
  ].filter(Boolean);
  return parts.join(" ");
}

function getAssessmentPercentage(result: unknown) {
  if (!result || typeof result !== "object") return null;
  const record = result as Record<string, unknown>;
  const score = Number(record.score);
  const total = Number(
    record.total_qns ?? record.total_questions ?? record.total_score ?? record.max_score,
  );
  if (Number.isFinite(score) && Number.isFinite(total) && total > 0) {
    return (score / total) * 100;
  }
  const percentage = Number(record.percentage ?? record.score_percentage);
  return Number.isFinite(percentage) ? percentage : null;
}

function passedAssessment(result: unknown) {
  const percentage = getAssessmentPercentage(result);
  return percentage !== null && percentage >= 50;
}

function getPassingQuizIds(savedState: {
  completedQuizIds?: string[];
  quizResults?: Record<string, unknown>;
}) {
  return (savedState.completedQuizIds ?? []).filter((id) =>
    passedAssessment(savedState.quizResults?.[id]),
  );
}

export type CourseStudyPageApi = {
  getCourseRating: (courseId: string) => Promise<CourseRatingSummary>;
  submitCourseRating: (
    courseId: string,
    rating: number,
    note?: string,
  ) => Promise<CourseRatingSummary>;
  getQuizzesForLesson: (lessonId: string) => Promise<Quiz[]>;
  getQuiz: (quizId: string) => Promise<Quiz | null>;
  markLessonComplete: (lessonId: string) => Promise<unknown>;
  getLessonProgress?: () => Promise<
    Array<{ lesson_id?: string; completed_at?: string | null; completed?: boolean }>
  >;
  submitQuizAnswers: (
    quizId: string,
    answers: Record<string, unknown>,
    attemptSessionId: string,
  ) => Promise<unknown>;
  getModuleAssignments?: (moduleId: string) => Promise<any[]>;
  getAssignmentSubmissions?: (assignmentId: string) => Promise<any[]>;
};

export type CourseStudyPageCourse = Omit<Course, "level"> & { level?: Course["level"] };

export type CourseStudyPageData = {
  course: CourseStudyPageCourse;
  modules: any[];
  enrollmentProgress: number;
  ratingSummary: CourseRatingSummary;
};

type CourseStudyContentItem =
  | { kind: "lesson"; lessonId: string; completed: boolean }
  | { kind: "quiz"; lessonId: string; quiz: Quiz }
  | {
      kind: "assignment";
      id: string;
      moduleId: string;
      lessonId?: string;
      title: string;
      description: string;
      score: number | null;
      totalScore: number | null;
      passMark: number;
      passed: boolean;
      submitted: boolean;
    };

export function StudyInterface({
  loaderData,
  api,
  assignmentLinks,
}: {
  loaderData: CourseStudyPageData;
  api: CourseStudyPageApi;
  assignmentLinks: { primary: ReactNode; compact: ReactNode };
}) {
  const course: Course = loaderData.course;
  const initialModules: any[] = loaderData.modules;
  const enrollmentProgress: number = loaderData.enrollmentProgress;
  const [showOutline, setShowOutline] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "Overview" | "Notes" | "Announcements" | "Reviews" | "Learning tools"
  >("Overview");
  const [courseNote, setCourseNote] = useState("");
  const [modules, setModules] = useState<any[]>(initialModules ?? []);
  const [ratingSummary, setRatingSummary] = useState<CourseRatingSummary>(loaderData.ratingSummary);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [savingRating, setSavingRating] = useState(false);
  const [selectedRating, setSelectedRating] = useState(loaderData.ratingSummary.my_rating ?? 0);
  const [ratingNote, setRatingNote] = useState(loaderData.ratingSummary.my_note ?? "");
  const [ratingSaved, setRatingSaved] = useState(false);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [quizzesByLesson, setQuizzesByLesson] = useState<Record<string, Quiz[]>>({});
  const [quizErrorsByLesson, setQuizErrorsByLesson] = useState<Record<string, string>>({});
  const [loadingCourseQuizzes, setLoadingCourseQuizzes] = useState(true);
  const [courseAssignments, setCourseAssignments] = useState<
    Extract<CourseStudyContentItem, { kind: "assignment" }>[]
  >([]);
  const [loadingCourseAssignments, setLoadingCourseAssignments] = useState(
    Boolean(api.getModuleAssignments && api.getAssignmentSubmissions),
  );
  const [assignmentLoadError, setAssignmentLoadError] = useState<string | null>(null);
  const [completedQuizIds, setCompletedQuizIds] = useState(
    () => new Set(getPassingQuizIds(getLocalStudyState(course.slug))),
  );
  const [savedQuizResults, setSavedQuizResults] = useState<Record<string, unknown>>(
    () => getLocalStudyState(course.slug).quizResults ?? {},
  );
  const [selectedCourseQuiz, setSelectedCourseQuiz] = useState(() => {
    const savedState = getLocalStudyState(course.slug);
    const quizId = savedState.currentQuizId;
    return quizId && savedState.currentLessonId
      ? { id: quizId, lessonId: savedState.currentLessonId }
      : null;
  });
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<any | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [quizResult, setQuizResult] = useState<any>(null);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [quizSecondsRemaining, setQuizSecondsRemaining] = useState<number | null>(null);
  const [quizDeadlineMs, setQuizDeadlineMs] = useState<number | null>(null);
  const [currentQuizQuestionIndex, setCurrentQuizQuestionIndex] = useState(0);
  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState(false);
  const quizSubmissionStarted = useRef(false);
  const quizTimeoutSubmissionTriggered = useRef(false);

  // Video player state
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSettings, setShowSettings] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isYouTubeReady, setIsYouTubeReady] = useState(false);
  const [youtubePlayer, setYoutubePlayer] = useState<any>(null);
  const [isYouTube, setIsYouTube] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [xpRewardMessage, setXpRewardMessage] = useState<string | null>(null);
  const [selectedResource, setSelectedResource] = useState<{
    label: string;
    url: string;
    type: "pdf" | "ppt" | "audio";
  } | null>(null);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());
  const [savedPosition, setSavedPosition] = useState(0);

  async function saveCourseRating() {
    if (!selectedRating || savingRating) return;
    setSavingRating(true);
    setRatingError(null);
    setRatingSaved(false);
    try {
      const updatedSummary = await api.submitCourseRating(course.id, selectedRating, ratingNote);
      setRatingSummary(updatedSummary);
      setSelectedRating(updatedSummary.my_rating ?? selectedRating);
      setRatingNote(updatedSummary.my_note ?? "");
      setRatingSaved(true);
    } catch (error) {
      setRatingError(error instanceof Error ? error.message : "Could not save your rating.");
    } finally {
      setSavingRating(false);
    }
  }

  const videoRef = useRef<HTMLVideoElement>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const resourcesRef = useRef<HTMLElement>(null);
  const youtubeContainerRef = useRef<HTMLDivElement>(null);
  const progressHoverRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);
  const lastSyncedProgressRef = useRef(0);
  const lastKnownPositionRef = useRef(0);

  useEffect(() => {
    const syncFullscreenState = () => {
      setIsFullscreen(document.fullscreenElement === playerContainerRef.current);
    };
    document.addEventListener("fullscreenchange", syncFullscreenState);
    return () => document.removeEventListener("fullscreenchange", syncFullscreenState);
  }, []);

  useEffect(() => {
    const savedState = getLocalStudyState(course.slug);
    const completedIds = new Set(getPassingQuizIds(savedState));
    setCompletedQuizIds(completedIds);
    setSavedQuizResults(savedState.quizResults ?? {});
    setSelectedCourseQuiz(
      savedState.currentQuizId && savedState.currentLessonId
        ? { id: savedState.currentQuizId, lessonId: savedState.currentLessonId }
        : null,
    );
  }, [course.slug]);

  useEffect(() => {
    setModules(initialModules);
    const hasYoutubeLesson = initialModules.some((module) =>
      module.lessons.some((lesson: any) =>
        /(?:youtube\.com|youtu\.be)/i.test(String(lesson.video_url ?? "")),
      ),
    );
    if (hasYoutubeLesson && !window.YT) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      const firstScriptTag = document.getElementsByTagName("script")[0];
      firstScriptTag.parentNode?.insertBefore(tag, firstScriptTag);
    }
  }, [course.slug, initialModules]);

  const modulePriority = (title: unknown) => {
    const normalizedTitle = String(title ?? "").toLowerCase();
    if (/\b(introduction|intro|welcome|get started)\b/.test(normalizedTitle)) return 0;
    if (/\b(conclusion|summary|final|wrap[- ]?up)\b/.test(normalizedTitle))
      return Number.MAX_SAFE_INTEGER;
    return null;
  };

  const orderedModules = useMemo(
    () =>
      modules
        .map((module, index) => ({ module, index }))
        .sort((left, right) => {
          const leftPriority = modulePriority(left.module?.title ?? left.module?.name);
          const rightPriority = modulePriority(right.module?.title ?? right.module?.name);
          if (leftPriority !== null || rightPriority !== null) {
            return (leftPriority ?? 1) - (rightPriority ?? 1);
          }
          const leftOrder = Number(
            left.module?.module_order ??
              left.module?.order ??
              left.module?.position ??
              left.module?.sequence ??
              left.module?.module_number ??
              left.module?.module_index ??
              left.module?.sort_order ??
              left.module?.index ??
              left.module?.number,
          );
          const rightOrder = Number(
            right.module?.module_order ??
              right.module?.order ??
              right.module?.position ??
              right.module?.sequence ??
              right.module?.module_number ??
              right.module?.module_index ??
              right.module?.sort_order ??
              right.module?.index ??
              right.module?.number,
          );
          return (
            (Number.isFinite(leftOrder) ? leftOrder : Number.MAX_SAFE_INTEGER - left.index) -
            (Number.isFinite(rightOrder) ? rightOrder : Number.MAX_SAFE_INTEGER - right.index)
          );
        })
        .map(({ module }) => ({
          ...module,
          lessons: (Array.isArray(module.lessons) ? module.lessons : [])
            .map((lesson: any, lessonIndex: number) => ({ lesson, lessonIndex }))
            .sort(
              (
                left: { lesson: any; lessonIndex: number },
                right: { lesson: any; lessonIndex: number },
              ) => {
                const leftOrder = Number(
                  left.lesson?.lesson_order ??
                    left.lesson?.order ??
                    left.lesson?.position ??
                    left.lesson?.sequence ??
                    left.lesson?.lesson_number ??
                    left.lesson?.lesson_index ??
                    left.lesson?.sort_order ??
                    left.lesson?.index ??
                    left.lesson?.number,
                );
                const rightOrder = Number(
                  right.lesson?.lesson_order ??
                    right.lesson?.order ??
                    right.lesson?.position ??
                    right.lesson?.sequence ??
                    right.lesson?.lesson_number ??
                    right.lesson?.lesson_index ??
                    right.lesson?.sort_order ??
                    right.lesson?.index ??
                    right.lesson?.number,
                );
                return (
                  (Number.isFinite(leftOrder) ? leftOrder : left.lessonIndex) -
                  (Number.isFinite(rightOrder) ? rightOrder : right.lessonIndex)
                );
              },
            )
            .map(({ lesson }: { lesson: any }) => lesson),
        })),
    [modules],
  );

  const lessonList = useMemo(
    () => orderedModules.flatMap((module) => module.lessons),
    [orderedModules],
  );
  const [currentLessonId, setCurrentLessonId] = useState<string | null>(null);
  const selectedQuizId =
    selectedCourseQuiz?.lessonId === currentLessonId ? selectedCourseQuiz.id : null;
  const courseContentItems = useMemo<CourseStudyContentItem[]>(
    () =>
      orderedModules.flatMap((module) => [
        ...module.lessons.flatMap((lesson: any) => {
          const lessonId = String(lesson.id ?? "");
          return [
            {
              kind: "lesson" as const,
              lessonId,
              completed: Boolean(lesson.completed),
            },
            ...(quizzesByLesson[lessonId] ?? []).map((quiz) => ({
              kind: "quiz" as const,
              lessonId,
              quiz,
            })),
          ];
        }),
        ...courseAssignments
          .filter((assignment) => assignment.moduleId === String(module.id ?? ""))
          .map((assignment) => assignment),
      ]),
    [orderedModules, quizzesByLesson, courseAssignments],
  );
  const currentContentIndex = courseContentItems.findIndex((item) =>
    item.kind === "quiz"
      ? item.quiz.id === selectedQuizId && item.lessonId === currentLessonId
      : item.kind === "assignment"
        ? item.id === selectedAssignmentId
        : item.lessonId === currentLessonId && !selectedQuizId && !selectedAssignmentId,
  );
  const firstIncompleteContentIndex = courseContentItems.findIndex((item) =>
    item.kind === "quiz"
      ? !completedQuizIds.has(item.quiz.id)
      : item.kind === "assignment"
        ? !item.passed
        : !item.completed,
  );
  const nextContentIndex =
    loadingCourseQuizzes || loadingCourseAssignments
      ? 0
      : firstIncompleteContentIndex < 0
        ? courseContentItems.length
        : firstIncompleteContentIndex;
  const currentContentItem = courseContentItems[currentContentIndex] ?? null;
  const isFinalContentItem =
    currentContentIndex >= 0 && currentContentIndex === courseContentItems.length - 1;
  const isFinalLesson = isFinalContentItem && currentContentItem?.kind === "lesson";
  const isFinalAssessmentComplete =
    isFinalContentItem &&
    (currentContentItem?.kind === "quiz"
      ? completedQuizIds.has(currentContentItem.quiz.id)
      : currentContentItem?.kind === "assignment"
        ? currentContentItem.passed
        : false) &&
    (!currentContentItem?.lessonId ||
      Boolean(
        lessonList.find((lesson: any) => String(lesson.id) === currentContentItem.lessonId)
          ?.completed,
      ));

  useEffect(() => {
    if (!api.getModuleAssignments || !api.getAssignmentSubmissions) {
      setLoadingCourseAssignments(false);
      return;
    }

    let active = true;
    const loadAssignments = async () => {
      setLoadingCourseAssignments(true);
      setAssignmentLoadError(null);
      try {
        const assignmentsByModule = await Promise.all(
          initialModules.map(async (module: any) => {
            const moduleId = String(module.id ?? "");
            const assignments = await api.getModuleAssignments!(moduleId);
            return Promise.all(
              assignments.map(async (assignment: any) => {
                const id = String(assignment.id ?? "");
                const submissions = await api.getAssignmentSubmissions!(id);
                const latestSubmission = submissions[0] ?? null;
                const scoreValue = latestSubmission ? latestSubmission.score : assignment.score;
                const totalValue =
                  assignment.total_score ??
                  latestSubmission?.total_score ??
                  latestSubmission?.total_score_possible;
                const score = scoreValue == null || scoreValue === "" ? null : Number(scoreValue);
                const totalScore =
                  totalValue == null || totalValue === "" ? null : Number(totalValue);
                const rawPassMark = Number(assignment.pass_mark ?? 50);
                const passMark = Number.isFinite(rawPassMark) ? rawPassMark : 50;
                return {
                  kind: "assignment" as const,
                  id,
                  moduleId,
                  lessonId: module.lessons?.length
                    ? String(module.lessons[module.lessons.length - 1]?.id ?? "")
                    : undefined,
                  title: String(assignment.title ?? assignment.name ?? "Assignment"),
                  description: String(assignment.questions ?? assignment.description ?? ""),
                  score: score !== null && Number.isFinite(score) ? score : null,
                  totalScore:
                    totalScore !== null && Number.isFinite(totalScore) ? totalScore : null,
                  passMark,
                  passed:
                    score !== null &&
                    totalScore !== null &&
                    Number.isFinite(score) &&
                    Number.isFinite(totalScore) &&
                    totalScore > 0 &&
                    (score / totalScore) * 100 >= passMark,
                  submitted: Boolean(latestSubmission),
                };
              }),
            );
          }),
        );
        if (active) setCourseAssignments(assignmentsByModule.flat());
      } catch (cause) {
        if (!active) return;
        setCourseAssignments([]);
        setAssignmentLoadError(
          cause instanceof Error
            ? `Course assignments could not be checked: ${cause.message}`
            : "Course assignments could not be checked. Try again before continuing.",
        );
      } finally {
        if (active) setLoadingCourseAssignments(false);
      }
    };

    const handleFocus = () => void loadAssignments();
    void loadAssignments();
    window.addEventListener("focus", handleFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", handleFocus);
    };
  }, [api, initialModules]);

  useEffect(() => {
    if (
      currentLessonId !== null ||
      lessonList.length === 0 ||
      loadingCourseQuizzes ||
      loadingCourseAssignments
    ) {
      return;
    }

    const savedState = getLocalStudyState(course.slug);
    const savedContentIndex = courseContentItems.findIndex((item) =>
      item.kind === "quiz"
        ? item.quiz.id === savedState.currentQuizId && item.lessonId === savedState.currentLessonId
        : item.kind === "assignment"
          ? item.id === savedState.currentAssignmentId
          : item.lessonId === savedState.currentLessonId,
    );
    const firstIncompleteIndex = Math.min(nextContentIndex, courseContentItems.length - 1);
    const initialItem =
      savedContentIndex >= 0 && savedContentIndex <= firstIncompleteIndex
        ? courseContentItems[savedContentIndex]
        : courseContentItems[Math.max(firstIncompleteIndex, 0)];
    if (!initialItem) return;
    setCurrentLessonId(initialItem.lessonId ?? null);
    setSelectedCourseQuiz(
      initialItem.kind === "quiz"
        ? { id: initialItem.quiz.id, lessonId: initialItem.lessonId }
        : null,
    );
    setSelectedAssignmentId(initialItem.kind === "assignment" ? initialItem.id : null);
  }, [
    course.slug,
    courseContentItems,
    currentLessonId,
    lessonList.length,
    loadingCourseAssignments,
    loadingCourseQuizzes,
    nextContentIndex,
  ]);

  useEffect(() => {
    if (orderedModules.length === 0) return;
    setExpandedModules((current) =>
      current.size > 0
        ? current
        : new Set([String(orderedModules[0].id ?? `${orderedModules[0].title}-0`)]),
    );
  }, [orderedModules]);

  useEffect(() => {
    setSelectedResource(null);
    const localState = currentLessonId ? getLocalStudyState(course.slug) : {};
    const localPosition = currentLessonId
      ? Number(localState.positions?.[currentLessonId] ?? 0)
      : 0;
    setSavedPosition(Number.isFinite(localPosition) ? localPosition : 0);
    lastKnownPositionRef.current = Number.isFinite(localPosition) ? localPosition : 0;
    lastSyncedProgressRef.current = 0;
    setCompletionError(null);
    setXpRewardMessage(null);
    if (!currentLessonId) return;
    saveLocalStudyState(course.slug, { currentLessonId });
  }, [course.slug, currentLessonId]);

  const currentLesson = useMemo(() => {
    if (!currentLessonId) return null;
    return lessonList.find((lesson: any) => String(lesson.id) === currentLessonId);
  }, [currentLessonId, lessonList]);

  const getQuizzesForLesson = api.getQuizzesForLesson;
  useEffect(() => {
    let active = true;
    const lessonIds = Array.from(
      new Set(
        initialModules.flatMap((module) =>
          (Array.isArray(module.lessons) ? module.lessons : [])
            .map((lesson: any) => String(lesson.id ?? ""))
            .filter(Boolean),
        ),
      ),
    );
    setLoadingCourseQuizzes(true);

    async function loadCourseQuizzes() {
      const results = await Promise.all(
        lessonIds.map(async (lessonId) => {
          try {
            return { lessonId, quizzes: await getQuizzesForLesson(lessonId), error: null };
          } catch (cause) {
            return {
              lessonId,
              quizzes: [] as Quiz[],
              error:
                cause instanceof Error ? cause.message : "Could not load this lesson's quizzes.",
            };
          }
        }),
      );
      if (!active) return;
      setQuizzesByLesson(
        Object.fromEntries(results.map(({ lessonId, quizzes }) => [lessonId, quizzes])),
      );
      setQuizErrorsByLesson(
        Object.fromEntries(
          results.flatMap(({ lessonId, error }) => (error ? [[lessonId, error]] : [])),
        ),
      );
      setLoadingCourseQuizzes(false);
    }

    void loadCourseQuizzes();
    return () => {
      active = false;
    };
  }, [getQuizzesForLesson, initialModules]);

  useEffect(() => {
    setActiveQuiz(null);
    setQuizAnswers({});
    setQuizResult(null);
    setQuizError(null);
    setQuizDeadlineMs(null);
    setCurrentQuizQuestionIndex(0);
    setIsSubmitConfirmOpen(false);
    if (!currentLessonId) {
      setQuizzes([]);
      return;
    }
    if (loadingCourseQuizzes) {
      setQuizzes([]);
      return;
    }
    if (Object.prototype.hasOwnProperty.call(quizzesByLesson, currentLessonId)) {
      setQuizzes(quizzesByLesson[currentLessonId] ?? []);
      setQuizError(quizErrorsByLesson[currentLessonId] ?? null);
      return;
    }
    let active = true;
    api
      .getQuizzesForLesson(currentLessonId)
      .then((items) => {
        if (active) setQuizzes(items);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setQuizzes([]);
        setQuizError(
          cause instanceof Error ? cause.message : "Could not load this lesson's quizzes.",
        );
      });
    return () => {
      active = false;
    };
  }, [api, currentLessonId, loadingCourseQuizzes, quizErrorsByLesson, quizzesByLesson]);

  useEffect(() => {
    if (!selectedQuizId || !completedQuizIds.has(selectedQuizId)) return;
    const quiz = quizzesByLesson[currentLessonId ?? ""]?.find((item) => item.id === selectedQuizId);
    if (!quiz) return;
    setActiveQuiz({ title: quiz.title, questions: [] });
    setQuizResult(
      savedQuizResults[selectedQuizId] ?? {
        message: "This quiz has already been completed.",
      },
    );
    setQuizDeadlineMs(null);
    setQuizSecondsRemaining(null);
  }, [completedQuizIds, currentLessonId, quizzesByLesson, savedQuizResults, selectedQuizId]);

  useEffect(() => {
    if (!currentLessonId) return;
    const saveLatestPosition = () => {
      const position = lastKnownPositionRef.current;
      if (position > 0) saveLocalLessonPosition(course.slug, currentLessonId, position);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") saveLatestPosition();
    };
    window.addEventListener("pagehide", saveLatestPosition);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      saveLatestPosition();
      window.removeEventListener("pagehide", saveLatestPosition);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [course.slug, currentLessonId]);

  const currentLessonIndex = useMemo(
    () => lessonList.findIndex((l: any) => l.id === currentLessonId),
    [currentLessonId, lessonList],
  );

  const completed = lessonList.filter((lesson: any) => lesson.completed === true).length;
  const total = lessonList.length;
  const lessonPct = total === 0 ? 0 : Math.round((completed / total) * 100);
  const coursePct = Number(course.progress);
  const pct = Math.max(
    lessonPct,
    enrollmentProgress,
    Number.isFinite(coursePct) ? Math.min(100, Math.max(0, coursePct)) : 0,
  );

  useEffect(() => {
    if (currentLessonIndex >= 0) {
      saveLocalStudyState(course.slug, { progress: pct });
    }
  }, [course.slug, currentLessonIndex, pct]);

  const rawLessonType = currentLesson?.type?.toLowerCase() || "video";
  const lessonType =
    rawLessonType === "pdf" || rawLessonType === "ppt" ? "document" : rawLessonType;
  const quizzesForPlayer = selectedQuizId
    ? quizzes.filter((quiz) => quiz.id === selectedQuizId)
    : quizzes;

  const getVideoInfo = (url: string | undefined) => {
    if (!url) return null;
    const youtubeMatch = url.match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[&#?]|$)/i,
    );
    if (youtubeMatch) {
      return { type: "youtube" as const, videoId: youtubeMatch[1] };
    }
    if (/(?:youtube\.com|youtu\.be)/i.test(url)) return null;
    const videoExtensions = /\.(mp4|webm|ogg|mov|avi|mkv)$/i;
    if (
      videoExtensions.test(url) ||
      url.includes("cloudfront.net") ||
      url.includes("storage.googleapis.com") ||
      /^https?:\/\//i.test(url)
    ) {
      return { type: "direct" as const, url };
    }
    return null;
  };

  const lessonContent = currentLesson?.content ?? currentLesson?.description ?? "";
  const audioUrl = getMockMediaUrl(currentLesson?.audio_file ?? currentLesson?.audio_url);
  const videoUrl =
    currentLesson?.video_url ??
    currentLesson?.video_url_resolved ??
    currentLesson?.video?.url ??
    currentLesson?.content_url ??
    "";
  const videoInfo = useMemo(() => getVideoInfo(videoUrl), [videoUrl]);
  const dbDuration =
    currentLesson?.duration ||
    currentLesson?.estimated_duration ||
    currentLesson?.video_duration ||
    0;

  const inferResourceType = (url: string): "pdf" | "ppt" | "audio" | "video" | "link" => {
    if (/\.(pdf)(?:[?#]|$)/i.test(url) || /\/pdf\//i.test(url)) return "pdf";
    if (/\.(pptx?)(?:[?#]|$)/i.test(url) || /\/ppt\//i.test(url)) return "ppt";
    if (/\.(mp3|wav|m4a|aac|flac|ogg)(?:[?#]|$)/i.test(url) || /\/audio\//i.test(url))
      return "audio";
    if (/(youtube|youtu\.be|vimeo)/i.test(url) || /\.(mp4|webm|mov)(?:[?#]|$)/i.test(url))
      return "video";
    return "link";
  };

  const resolveResourceUrl = (url: string, type: "pdf" | "ppt" | "audio" | "video" | "link") =>
    type === "pdf" || type === "ppt" || type === "audio" ? getMockMediaUrl(url) : url;

  // Resources - includes all extra files and links
  const resources = useMemo(() => {
    const allResources: Array<{
      label: string;
      url: string;
      type: "pdf" | "ppt" | "audio" | "video" | "link" | "doc";
    }> = [];

    // PDF files
    if (currentLesson?.pdf_file) {
      allResources.push({
        label: "PDF Document",
        url: getMockMediaUrl(currentLesson.pdf_file),
        type: "pdf",
      });
    }

    // PPT files
    if (currentLesson?.ppt_file) {
      allResources.push({
        label: "PowerPoint Slides",
        url: getMockMediaUrl(currentLesson.ppt_file),
        type: "ppt",
      });
    }

    if (audioUrl) {
      allResources.push({ label: "Audio lesson", url: audioUrl, type: "audio" });
    }

    // Additional video resources (not the main lesson video)
    if (currentLesson?.additional_video_url) {
      allResources.push({
        label: "Additional Video",
        url: currentLesson.additional_video_url,
        type: "video",
      });
    }

    // Generic resources from course
    if (Array.isArray(course.raw?.resources)) {
      course.raw.resources.forEach((r: any) => {
        if (typeof r === "string") {
          const type = inferResourceType(r);
          allResources.push({ label: r, url: resolveResourceUrl(r, type), type });
        } else if (r.url) {
          const type = inferResourceType(r.url);
          allResources.push({
            label: r.title || r.name || "Resource",
            url: resolveResourceUrl(r.url, type),
            type,
          });
        }
      });
    }

    // Course materials
    if (Array.isArray(course.raw?.materials)) {
      course.raw.materials.forEach((r: any) => {
        if (typeof r === "string") {
          const type = inferResourceType(r);
          allResources.push({ label: r, url: resolveResourceUrl(r, type), type });
        } else if (r.url) {
          const type = inferResourceType(r.url);
          allResources.push({
            label: r.title || r.name || "Material",
            url: resolveResourceUrl(r.url, type),
            type,
          });
        }
      });
    }

    // Lesson resources
    if (Array.isArray(currentLesson?.resources)) {
      currentLesson.resources.forEach((r: any) => {
        if (typeof r === "string") {
          const type = inferResourceType(r);
          allResources.push({ label: r, url: resolveResourceUrl(r, type), type });
        } else if (r.url) {
          const type = inferResourceType(r.url);
          allResources.push({
            label: r.title || r.name || "Resource",
            url: resolveResourceUrl(r.url, type),
            type,
          });
        }
      });
    }

    // Remove duplicates by URL
    const seen = new Set();
    return allResources
      .filter((r) => r.url)
      .filter((r) => {
        if (seen.has(r.url)) return false;
        seen.add(r.url);
        return true;
      });
  }, [currentLesson, course.raw, audioUrl]);

  const selectResource = (resource: { label: string; url: string; type: string }) => {
    if (resource.type === "pdf" || resource.type === "ppt") {
      setSelectedResource({ label: resource.label, url: resource.url, type: resource.type });
    }
  };

  const hasYouTubeMethods = (
    player: any,
  ): player is { getDuration: () => number; getCurrentTime: () => number } =>
    Boolean(
      player &&
      typeof player.getDuration === "function" &&
      typeof player.getCurrentTime === "function",
    );

  // YouTube API integration
  useEffect(() => {
    if (videoInfo?.type !== "youtube" || !youtubeContainerRef.current) return;

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let playerInstance: any = null;

    const loadYouTubePlayer = () => {
      if (cancelled || !youtubeContainerRef.current) return;
      if (window.YT && window.YT.Player) {
        try {
          playerInstance = new window.YT.Player(youtubeContainerRef.current, {
            height: "100%",
            width: "100%",
            videoId: videoInfo.videoId,
            playerVars: {
              controls: 1,
              disablekb: 0,
              fs: 1,
              rel: 0,
              modestbranding: 1,
              autoplay: 0,
            },
            events: {
              onReady: (event: any) => {
                if (!hasYouTubeMethods(event.target)) {
                  setError("YouTube player could not be loaded for this lesson.");
                  return;
                }
                setIsYouTubeReady(true);
                setYoutubePlayer(event.target);
                if (dbDuration > 0) {
                  setDuration(dbDuration);
                } else {
                  setDuration(event.target.getDuration());
                }
                if (savedPosition > 0) {
                  event.target.seekTo(savedPosition, true);
                  setCurrentTime(savedPosition);
                  lastKnownPositionRef.current = savedPosition;
                }
                setIsYouTube(true);
              },
              onStateChange: (event: any) => {
                const state = event.data;
                setIsPlaying(state === window.YT.PlayerState.PLAYING);
                setIsLoading(state === window.YT.PlayerState.BUFFERING);
                if (state === window.YT.PlayerState.ENDED) {
                  setIsPlaying(false);
                  setProgress(100);
                }
              },
              onError: () => setError("YouTube player error. Please try another lesson."),
            },
          });
        } catch {
          setError("This lesson has an invalid YouTube video link.");
          setIsLoading(false);
        }
      } else {
        retryTimer = setTimeout(loadYouTubePlayer, 100);
      }
    };

    loadYouTubePlayer();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (playerInstance && typeof playerInstance.destroy === "function") {
        playerInstance.destroy();
      }
      setIsYouTubeReady(false);
      setYoutubePlayer(null);
      setIsYouTube(false);
    };
  }, [videoInfo, dbDuration, savedPosition]);

  useEffect(() => {
    if (videoInfo?.type !== "direct" || !videoRef.current || savedPosition <= 0) return;
    videoRef.current.currentTime = savedPosition;
    setCurrentTime(savedPosition);
    if (videoRef.current.duration > 0) {
      setProgress((savedPosition / videoRef.current.duration) * 100);
    }
  }, [videoInfo, savedPosition]);

  // YouTube progress tracking
  useEffect(() => {
    if (!hasYouTubeMethods(youtubePlayer) || !isYouTubeReady) return;

    const interval = setInterval(() => {
      try {
        const current = youtubePlayer.getCurrentTime();
        const dur = youtubePlayer.getDuration();
        if (dur > 0) {
          setCurrentTime(current);
          lastKnownPositionRef.current = current;
          setProgress((current / dur) * 100);
          if (currentLesson && current - lastSyncedProgressRef.current >= 10) {
            lastSyncedProgressRef.current = current;
            saveLocalLessonPosition(course.slug, currentLesson.id, current);
          }
        }
      } catch (e) {
        // Handle errors silently
      }
    }, 250);

    return () => clearInterval(interval);
  }, [youtubePlayer, isYouTubeReady, currentLesson, course.slug]);

  const togglePlay = () => {
    if (videoInfo?.type === "youtube" && youtubePlayer && isYouTubeReady) {
      if (isPlaying) {
        youtubePlayer.pauseVideo();
      } else {
        youtubePlayer.playVideo();
      }
      return;
    }
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play().catch((err) => {
        setError("Unable to play video. Please try again.");
        console.error("Play error:", err);
      });
    }
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current || videoInfo?.type === "youtube") return;
    const current = videoRef.current.currentTime;
    const dur = videoRef.current.duration || 0;
    setCurrentTime(current);
    lastKnownPositionRef.current = current;
    setProgress(dur ? (current / dur) * 100 : 0);
    if (currentLesson && current - lastSyncedProgressRef.current >= 10) {
      lastSyncedProgressRef.current = current;
      saveLocalLessonPosition(course.slug, currentLesson.id, current);
    }
  };

  const handleLoadedMetadata = () => {
    if (!videoRef.current) return;
    if (dbDuration > 0) {
      setDuration(dbDuration);
    } else {
      setDuration(videoRef.current.duration);
    }
    if (savedPosition > 0) {
      videoRef.current.currentTime = savedPosition;
      setCurrentTime(savedPosition);
      setProgress((savedPosition / (videoRef.current.duration || dbDuration)) * 100);
    }
    setIsLoading(false);
  };

  const completeLesson = async (lessonId: string) => {
    const lesson = lessonList.find((item: any) => String(item.id) === lessonId);
    if (!lesson || lesson.completed) return true;
    if (isCompleting) return false;
    setIsCompleting(true);
    setCompletionError(null);
    try {
      try {
        await api.markLessonComplete(lessonId);
      } catch (completionFailure) {
        if (!api.getLessonProgress) throw completionFailure;
        const progressRecords = await api.getLessonProgress();
        const completionWasSaved = progressRecords.some(
          (record) =>
            String(record.lesson_id ?? "") === lessonId &&
            Boolean(record.completed_at ?? record.completed),
        );
        if (!completionWasSaved) throw completionFailure;
      }

      setModules((prevModules) =>
        prevModules.map((mod) => ({
          ...mod,
          lessons: (mod.lessons ?? []).map((lesson: { id: string; completed?: boolean }) =>
            String(lesson.id) === lessonId ? { ...lesson, completed: true } : lesson,
          ),
        })),
      );
      setXpRewardMessage("Lesson complete.");
      return true;
    } catch (completionFailure) {
      setCompletionError(
        completionFailure instanceof Error
          ? `${completionFailure.message} Please retry to confirm lesson completion.`
          : "Lesson completion could not be confirmed. Please retry.",
      );
      setXpRewardMessage(null);
      return false;
    } finally {
      setIsCompleting(false);
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (videoInfo?.type === "youtube" && youtubePlayer && isYouTubeReady) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const duration = youtubePlayer.getDuration();
      const newTime = x * duration;
      youtubePlayer.seekTo(newTime, true);
      setProgress(x * 100);
      return;
    }
    if (!videoRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const newTime = x * videoRef.current.duration;
    videoRef.current.currentTime = newTime;
    setProgress(x * 100);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value);
    setVolume(newVolume);
    if (videoInfo?.type === "youtube" && youtubePlayer && isYouTubeReady) {
      youtubePlayer.setVolume(newVolume * 100);
      if (newVolume === 0) {
        setIsMuted(true);
      } else {
        setIsMuted(false);
      }
    } else if (videoRef.current) {
      videoRef.current.volume = newVolume;
      videoRef.current.muted = newVolume === 0;
      setIsMuted(newVolume === 0);
    }
  };

  const toggleMute = () => {
    if (videoInfo?.type === "youtube" && youtubePlayer && isYouTubeReady) {
      const newMuted = !isMuted;
      if (newMuted) {
        youtubePlayer.mute();
      } else {
        youtubePlayer.unMute();
        youtubePlayer.setVolume(volume * 100);
      }
      setIsMuted(newMuted);
      return;
    }
    if (!videoRef.current) return;
    const newMuted = !isMuted;
    videoRef.current.muted = newMuted;
    setIsMuted(newMuted);
  };

  const toggleFullscreen = async () => {
    const player = playerContainerRef.current;
    if (!player) return;
    setFullscreenError(null);
    try {
      if (document.fullscreenElement === player) {
        await document.exitFullscreen();
      } else {
        await player.requestFullscreen();
      }
    } catch (cause) {
      setFullscreenError(
        cause instanceof Error ? cause.message : "Fullscreen mode could not be changed.",
      );
    }
  };

  const changePlaybackRate = (rate: number) => {
    setPlaybackRate(rate);
    if (videoInfo?.type === "youtube" && youtubePlayer && isYouTubeReady) {
      youtubePlayer.setPlaybackRate(rate);
    } else if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
    setShowSettings(false);
  };

  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds) || seconds === Infinity) return "0:00";
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    if (hours > 0) {
      return `${hours}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    }
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const resetPlayer = () => {
    setIsPlaying(false);
    setProgress(0);
    setCurrentTime(0);
    setError(null);
    setIsLoading(false);
    if (youtubePlayer && isYouTubeReady) {
      youtubePlayer.seekTo(0);
      youtubePlayer.pauseVideo();
    }
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.pause();
    }
  };

  const selectContentItem = (item: CourseStudyContentItem) => {
    setSelectedCourseQuiz(
      item.kind === "quiz" ? { id: item.quiz.id, lessonId: item.lessonId } : null,
    );
    setSelectedAssignmentId(item.kind === "assignment" ? item.id : null);
    setActiveQuiz(null);
    setQuizAnswers({});
    setQuizResult(item.kind === "quiz" ? (savedQuizResults[item.quiz.id] ?? null) : null);
    setQuizError(null);
    setQuizSecondsRemaining(null);
    setQuizDeadlineMs(null);
    setCurrentQuizQuestionIndex(0);
    setIsSubmitConfirmOpen(false);
    setCurrentLessonId(item.lessonId ?? null);
    saveLocalStudyState(course.slug, {
      currentLessonId: item.lessonId ?? "",
      currentQuizId: item.kind === "quiz" ? item.quiz.id : null,
      currentAssignmentId: item.kind === "assignment" ? item.id : null,
    });
    if (item.kind === "quiz" && completedQuizIds.has(item.quiz.id)) {
      setActiveQuiz({ title: item.quiz.title, questions: [] });
      setQuizResult(
        savedQuizResults[item.quiz.id] ?? {
          message: "This quiz has already been completed.",
        },
      );
    }
    resetPlayer();
  };

  const handlePreviousLesson = () => {
    if (currentContentIndex > 0) {
      selectContentItem(courseContentItems[currentContentIndex - 1]);
    }
  };

  const handleNextLesson = async () => {
    if (
      loadingCourseQuizzes ||
      loadingCourseAssignments ||
      assignmentLoadError ||
      currentContentIndex < 0
    ) {
      return;
    }
    if (currentContentItem?.kind === "lesson" && quizErrorsByLesson[currentContentItem.lessonId]) {
      return;
    }
    if (currentContentItem?.kind === "quiz" && !completedQuizIds.has(currentContentItem.quiz.id)) {
      return;
    }
    if (currentContentItem?.kind === "assignment" && !currentContentItem.passed) return;

    const lessonId = currentContentItem?.lessonId;
    const hasLaterAssessmentForLesson =
      Boolean(lessonId) &&
      courseContentItems
        .slice(currentContentIndex + 1)
        .some((item) => item.kind !== "lesson" && item.lessonId === lessonId);
    if (lessonId && !hasLaterAssessmentForLesson) {
      const completedLinkedLesson = await completeLesson(lessonId);
      if (!completedLinkedLesson) {
        return;
      }
    }
    if (!isFinalContentItem) {
      selectContentItem(courseContentItems[currentContentIndex + 1]);
    }
  };

  const saveQuizResult = (quizId: string, result: unknown) => {
    const nextCompletedQuizIds = new Set(completedQuizIds);
    if (passedAssessment(result)) nextCompletedQuizIds.add(quizId);
    else nextCompletedQuizIds.delete(quizId);
    const nextQuizResults = { ...savedQuizResults, [quizId]: result };
    setCompletedQuizIds(nextCompletedQuizIds);
    setSavedQuizResults(nextQuizResults);
    try {
      saveLocalStudyState(course.slug, {
        currentQuizId: quizId,
        currentAssignmentId: null,
        completedQuizIds: [...nextCompletedQuizIds],
        quizResults: nextQuizResults,
      });
    } catch (cause) {
      setQuizError(
        cause instanceof Error
          ? `Quiz submitted, but its result could not be saved on this device: ${cause.message}`
          : "Quiz submitted, but its result could not be saved on this device.",
      );
    }
  };

  const startQuiz = async (quizId: string) => {
    if (completedQuizIds.has(quizId)) {
      const quiz = quizzes.find((item) => item.id === quizId);
      setActiveQuiz({ title: quiz?.title ?? "Completed quiz", questions: [] });
      setQuizResult(
        savedQuizResults[quizId] ?? {
          message: "This quiz has already been completed.",
        },
      );
      return;
    }
    setLoadingQuiz(true);
    setQuizError(null);
    setQuizAnswers({});
    setQuizResult(null);
    setQuizSecondsRemaining(null);
    setQuizDeadlineMs(null);
    setCurrentQuizQuestionIndex(0);
    setIsSubmitConfirmOpen(false);
    quizSubmissionStarted.current = false;
    quizTimeoutSubmissionTriggered.current = false;
    try {
      const quiz = await api.getQuiz(quizId);
      if (!quiz) {
        setQuizError("This quiz could not be loaded.");
        setActiveQuiz(null);
        return;
      }
      const durationMinutes = Number(quiz.durationMinutes);
      if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
        setQuizError("The quiz timer could not be initialized. Please try again.");
        setActiveQuiz(null);
        return;
      }
      setActiveQuiz(quiz);
      const deadline = Date.now() + durationMinutes * 60_000;
      setQuizDeadlineMs(deadline);
      setQuizSecondsRemaining(Math.ceil(durationMinutes * 60));
    } catch (cause) {
      setQuizError(cause instanceof Error ? cause.message : "Could not load this quiz.");
      setActiveQuiz(null);
    } finally {
      setLoadingQuiz(false);
    }
  };

  const submitQuiz = async () => {
    if (!activeQuiz || quizSubmissionStarted.current || quizResult) return;
    const attemptSessionId = String(activeQuiz.attemptSessionId ?? "");
    if (!attemptSessionId) {
      setQuizError("This quiz session is missing its timer. Please start the quiz again.");
      return;
    }
    quizSubmissionStarted.current = true;
    setLoadingQuiz(true);
    setQuizError(null);
    try {
      const result = await api.submitQuizAnswers(activeQuiz.id, quizAnswers, attemptSessionId);
      setQuizResult(result);
      saveQuizResult(activeQuiz.id, result);
      setIsSubmitConfirmOpen(false);
    } catch (cause) {
      quizSubmissionStarted.current = false;
      setQuizError(cause instanceof Error ? cause.message : "Could not submit quiz answers.");
    } finally {
      setLoadingQuiz(false);
    }
  };

  useEffect(() => {
    if (!activeQuiz || quizResult || quizDeadlineMs === null) return;
    const updateRemaining = () => {
      setQuizSecondsRemaining(Math.max(0, Math.ceil((quizDeadlineMs - Date.now()) / 1000)));
    };
    updateRemaining();
    const interval = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(interval);
  }, [activeQuiz, quizDeadlineMs, quizResult]);

  useEffect(() => {
    if (
      quizSecondsRemaining === 0 &&
      activeQuiz &&
      !quizResult &&
      !quizTimeoutSubmissionTriggered.current
    ) {
      quizTimeoutSubmissionTriggered.current = true;
      void submitQuiz();
    }
  }, [quizSecondsRemaining, activeQuiz, quizResult, loadingQuiz, submitQuiz]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setShowSettings(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const activeQuizQuestions: Quiz["questions"] = Array.isArray(activeQuiz?.questions)
    ? activeQuiz.questions
    : [];
  const currentQuizQuestion = activeQuizQuestions[currentQuizQuestionIndex] ?? null;
  const totalQuizQuestions = activeQuizQuestions.length;

  // Render the main showcase based on lesson type
  const renderShowcase = () => {
    if (currentContentItem?.kind === "assignment") {
      const assignment = currentContentItem;
      const percentage =
        assignment.score !== null && assignment.totalScore && assignment.totalScore > 0
          ? Math.round((assignment.score / assignment.totalScore) * 100)
          : null;
      return (
        <div className="absolute inset-0 overflow-y-auto bg-background text-foreground">
          <div className="mx-auto flex min-h-full w-full max-w-3xl items-center justify-center p-5 sm:p-8">
            <section className="w-full space-y-6 rounded-3xl border border-border bg-card p-6 shadow-xl sm:p-9">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                  Required course assignment
                </p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight">{assignment.title}</h2>
                {assignment.description && (
                  <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                    {assignment.description}
                  </p>
                )}
              </div>
              {assignment.passed ? (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
                  <h3 className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Assignment passed
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Score: {assignment.score} / {assignment.totalScore} ({percentage}%). You can
                    continue to the next course item.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
                  <h3 className="font-semibold">
                    {percentage !== null
                      ? `A score of at least ${assignment.passMark}% is required`
                      : assignment.submitted
                        ? "Your assignment is awaiting grading"
                        : "Submit your assignment to continue"}
                  </h3>
                  {percentage !== null ? (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Current score: {assignment.score} / {assignment.totalScore} ({percentage}%).
                      Resubmit after reviewing your tutor’s feedback.
                    </p>
                  ) : assignment.score !== null ? (
                    <p className="mt-1 text-sm text-muted-foreground">
                      The maximum score is missing, so the {assignment.passMark}% pass threshold
                      cannot be verified. Contact your tutor to configure the assignment score.
                    </p>
                  ) : assignment.submitted ? (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Course progression stays locked until a score can be verified.
                    </p>
                  ) : (
                    <p className="mt-1 text-sm text-muted-foreground">
                      A passing grade of {assignment.passMark}% or higher is required before you
                      can move on.
                    </p>
                  )}
                </div>
              )}
              {assignmentLoadError && (
                <p role="alert" className="text-sm text-destructive">
                  {assignmentLoadError}
                </p>
              )}
              {assignmentLinks.primary}
            </section>
          </div>
        </div>
      );
    }

    // Audio type
    if (lessonType === "audio" && audioUrl && !selectedQuizId) {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-[#071a35] p-6 text-white">
          <div className="grid h-20 w-20 place-items-center rounded-full bg-[#60A5FA]/15 text-[#60A5FA]">
            <Volume2 className="h-9 w-9" />
          </div>
          <div className="w-full max-w-xl">
            <div className="mb-3 text-center text-sm text-white/70">Audio lesson</div>
            <AudioPlayer src={audioUrl} />
          </div>
        </div>
      );
    }

    // Document type
    if (lessonType === "document" && !selectedQuizId) {
      const docResources = resources.filter((r) => r.type === "pdf" || r.type === "ppt");
      if (docResources.length > 0) {
        const activeDocument =
          selectedResource?.type === "pdf" || selectedResource?.type === "ppt"
            ? selectedResource
            : docResources[0];
        return (
          <div className="absolute inset-0 flex flex-col bg-[#071a35] text-white">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{activeDocument.label}</p>
                <p className="text-xs text-white/60">Lesson document</p>
              </div>
              <a
                href={activeDocument.url}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 text-xs text-blue-300 hover:text-white"
              >
                Open separately
              </a>
            </div>
            <div className="min-h-0 flex-1 bg-white">
              <Suspense
                fallback={
                  <div className="grid h-full min-h-[320px] place-items-center text-sm text-slate-500">
                    Loading document viewer...
                  </div>
                }
              >
                {activeDocument.type === "pdf" ? (
                  <PdfViewer fileUrl={activeDocument.url} />
                ) : (
                  <PptViewer fileUrl={activeDocument.url} />
                )}
              </Suspense>
            </div>
            {docResources.length > 1 && (
              <div className="flex flex-wrap gap-2 border-t border-white/10 px-4 py-3">
                {docResources.map((file) => (
                  <button
                    key={file.url}
                    type="button"
                    onClick={() => selectResource(file)}
                    className={`rounded-lg px-3 py-1.5 text-xs ${file.url === activeDocument.url ? "bg-blue-500 text-white" : "bg-white/10 text-white/70 hover:bg-white/20"}`}
                  >
                    {file.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      }
      // Fallback for document type with no specific doc resources
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#071a35] p-6 text-center text-white">
          <FileSpreadsheet className="h-12 w-12 text-[#60A5FA]" />
          <div>
            <p className="font-medium">Document lesson</p>
            <p className="mt-1 text-sm text-white/60">Check the resources tab for materials.</p>
          </div>
        </div>
      );
    }

    // Quiz type - show one question at a time in the course player
    if (lessonType === "quiz" || selectedQuizId) {
      const currentQuizTitle = activeQuiz?.title ?? quizzesForPlayer[0]?.title ?? "Course quiz";
      const selectedQuiz = quizzesForPlayer.find((quiz) => quiz.id === selectedQuizId);

      return (
        <div className="absolute inset-0 overflow-y-auto bg-background text-foreground">
          <div className="mx-auto flex min-h-full w-full max-w-3xl items-center justify-center p-4 sm:p-8">
            <section className="w-full overflow-hidden rounded-3xl border border-border bg-card shadow-xl">
              <header className="flex items-start justify-between gap-4 border-b border-border bg-muted/40 px-5 py-5 sm:px-8">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                    Course quiz
                  </p>
                  <h2 className="mt-1 truncate text-xl font-bold tracking-tight sm:text-2xl">
                    {currentQuizTitle}
                  </h2>
                  {activeQuiz && !quizResult && totalQuizQuestions > 0 && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      Question {currentQuizQuestionIndex + 1} of {totalQuizQuestions}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {quizSecondsRemaining !== null && !quizResult && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-sm font-semibold tabular-nums ${quizSecondsRemaining <= 60 ? "text-destructive" : "text-muted-foreground"}`}
                      aria-live="polite"
                    >
                      <Clock className="h-4 w-4" />
                      Time left: {formatRemainingQuizTime(quizSecondsRemaining)}
                    </span>
                  )}
                  <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
                    {quizResult
                      ? passedAssessment(quizResult)
                        ? "Passed"
                        : "Retry required"
                      : loadingQuiz
                        ? "Starting"
                        : activeQuiz
                          ? "In progress"
                          : "Ready to start"}
                  </span>
                </div>
              </header>

              {quizError && (!activeQuiz || !isSubmitConfirmOpen) && (
                <div
                  role="alert"
                  className="mx-5 mt-5 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive sm:mx-8"
                >
                  {quizError}
                </div>
              )}
              {loadingCourseQuizzes && (
                <div className="px-5 py-12 text-center text-sm text-muted-foreground sm:px-8">
                  Loading course quizzes...
                </div>
              )}
              {loadingQuiz && !activeQuiz && (
                <div className="px-5 py-12 text-center text-sm text-muted-foreground sm:px-8">
                  Starting quiz...
                </div>
              )}
              {selectedQuizId &&
                completedQuizIds.has(selectedQuizId) &&
                !activeQuiz &&
                !quizResult &&
                !loadingCourseQuizzes && (
                  <div className="px-5 py-12 text-center text-sm text-muted-foreground sm:px-8">
                    Loading your saved quiz results...
                  </div>
                )}
              {selectedQuizId &&
                selectedQuiz &&
                !completedQuizIds.has(selectedQuizId) &&
                !activeQuiz &&
                !quizResult &&
                !loadingQuiz && (
                  <div className="space-y-6 p-5 sm:p-8">
                    <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-6">
                      <p className="text-sm leading-6 text-muted-foreground">
                        {selectedQuiz.description || "Check your understanding of this lesson."}
                      </p>
                      <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-2 text-sm font-medium">
                        <Clock className="h-4 w-4 text-primary" />
                        Time limit: {formatQuizDuration(selectedQuiz.durationMinutes)}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold">Before you start</h3>
                      <ul className="mt-3 list-inside list-disc space-y-2 text-sm leading-6 text-muted-foreground">
                        <li>Your timer begins when you select Start quiz.</li>
                        <li>Answer one question at a time; use Previous and Next to review.</li>
                        <li>
                          A passing result is final and cannot be retaken. If you score below 50%,
                          you can try again.
                        </li>
                        <li>Your answers are submitted automatically when time runs out.</li>
                      </ul>
                    </div>

                    <Button type="button" onClick={() => void startQuiz(selectedQuiz.id)}>
                      <Play />
                      Start quiz
                    </Button>
                  </div>
                )}
              {!selectedQuizId &&
                !activeQuiz &&
                !quizResult &&
                !loadingQuiz &&
                quizzesForPlayer.length > 0 && (
                  <div className="space-y-3 p-5 sm:p-8">
                    {quizzesForPlayer.map((quiz) => {
                      const quizCompleted = completedQuizIds.has(quiz.id);
                      return (
                        <button
                          key={quiz.id}
                          type="button"
                          onClick={() => {
                            if (!currentLessonId) return;
                            selectContentItem({
                              kind: "quiz",
                              lessonId: currentLessonId,
                              quiz,
                            });
                          }}
                          className="w-full rounded-2xl border border-border bg-background p-4 text-left shadow-sm transition hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-semibold">{quiz.title ?? "Course quiz"}</span>
                            <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                              {quizCompleted ? "View results" : "Start quiz"}
                            </span>
                          </div>
                          <p className="mt-2 text-sm text-muted-foreground">
                            {quizCompleted
                              ? "This quiz has already been completed."
                              : (quiz.description ?? "Test your understanding.")}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              {!activeQuiz &&
                !quizResult &&
                !quizError &&
                !loadingCourseQuizzes &&
                !loadingQuiz &&
                quizzesForPlayer.length === 0 && (
                  <div className="px-5 py-12 text-center text-sm text-muted-foreground sm:px-8">
                    No quizzes are available for this lesson.
                  </div>
                )}

              {activeQuiz && !quizResult && totalQuizQuestions === 0 && (
                <div className="p-5 text-center text-sm text-muted-foreground sm:p-8">
                  This quiz has no questions available.
                </div>
              )}

              {activeQuiz && !quizResult && currentQuizQuestion && (
                <div className="p-5 sm:p-8">
                  <div
                    className="mb-6 h-2 overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                    aria-label="Quiz progress"
                    aria-valuemin={1}
                    aria-valuemax={totalQuizQuestions}
                    aria-valuenow={currentQuizQuestionIndex + 1}
                  >
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-300"
                      style={{
                        width: `${((currentQuizQuestionIndex + 1) / totalQuizQuestions) * 100}%`,
                      }}
                    />
                  </div>

                  <article
                    key={currentQuizQuestion.id ?? currentQuizQuestionIndex}
                    className="min-h-64 rounded-2xl border border-border bg-background p-5 shadow-sm sm:p-7"
                    aria-live="polite"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                      Question {currentQuizQuestionIndex + 1}
                    </p>
                    <h3 className="mt-3 text-lg font-semibold leading-relaxed sm:text-xl">
                      {currentQuizQuestion.prompt}
                    </h3>
                    <div className="mt-6 space-y-3">
                      {Array.isArray(currentQuizQuestion.choices) &&
                      currentQuizQuestion.choices.length > 0 ? (
                        currentQuizQuestion.choices.map((choice) => {
                          const answer = choice.value ?? choice.id;
                          const selected = quizAnswers[currentQuizQuestion.id] === answer;
                          return (
                            <label
                              key={choice.id}
                              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                                selected
                                  ? "border-primary bg-primary/5 shadow-sm"
                                  : "border-border bg-card hover:border-primary/40 hover:bg-muted/40"
                              }`}
                            >
                              <input
                                type="radio"
                                name={currentQuizQuestion.id}
                                value={answer}
                                checked={selected}
                                disabled={Boolean(quizResult) || loadingQuiz}
                                onChange={() =>
                                  setQuizAnswers((previous) => ({
                                    ...previous,
                                    [currentQuizQuestion.id]: answer,
                                  }))
                                }
                                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                              />
                              <span className="text-sm leading-relaxed">{choice.label}</span>
                            </label>
                          );
                        })
                      ) : (
                        <textarea
                          aria-label={`Answer to question ${currentQuizQuestionIndex + 1}`}
                          value={quizAnswers[currentQuizQuestion.id] ?? ""}
                          disabled={Boolean(quizResult) || loadingQuiz}
                          onChange={(event) =>
                            setQuizAnswers((previous) => ({
                              ...previous,
                              [currentQuizQuestion.id]: event.target.value,
                            }))
                          }
                          rows={4}
                          className="w-full resize-y rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none transition placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                          placeholder="Type your answer..."
                        />
                      )}
                    </div>
                  </article>

                  {quizError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
                    >
                      {quizError}
                    </div>
                  )}
                  {quizSecondsRemaining === 0 && (
                    <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
                      Time is up. Your answers are being submitted.
                    </div>
                  )}

                  <footer className="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setCurrentQuizQuestionIndex((index) => index - 1)}
                      disabled={
                        currentQuizQuestionIndex === 0 || loadingQuiz || quizSecondsRemaining === 0
                      }
                    >
                      <ChevronLeft />
                      Previous
                    </Button>
                    <span className="text-sm font-medium text-muted-foreground">
                      {currentQuizQuestionIndex + 1} / {totalQuizQuestions}
                    </span>
                    {currentQuizQuestionIndex < totalQuizQuestions - 1 ? (
                      <Button
                        type="button"
                        onClick={() => setCurrentQuizQuestionIndex((index) => index + 1)}
                        disabled={loadingQuiz || quizSecondsRemaining === 0}
                      >
                        Next
                        <ChevronRight />
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        onClick={() => setIsSubmitConfirmOpen(true)}
                        disabled={loadingQuiz || quizSecondsRemaining === 0}
                      >
                        Submit quiz
                        <Check />
                      </Button>
                    )}
                  </footer>

                  {quizSecondsRemaining === 0 && quizError && (
                    <div className="mt-3 flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void submitQuiz()}
                        disabled={loadingQuiz}
                      >
                        Retry submission
                      </Button>
                    </div>
                  )}

                  <AlertDialog
                    open={isSubmitConfirmOpen}
                    onOpenChange={(open) => {
                      if (!loadingQuiz) setIsSubmitConfirmOpen(open);
                    }}
                  >
                    <AlertDialogContent
                      portalContainer={isFullscreen ? playerContainerRef.current : null}
                    >
                      <AlertDialogHeader>
                        <AlertDialogTitle>Submit your quiz?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Submitting is final. After it succeeds, you cannot change your answers or
                          retake this quiz.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      {quizError && isSubmitConfirmOpen && (
                        <p role="alert" className="text-sm text-destructive">
                          {quizError}
                        </p>
                      )}
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={loadingQuiz}>Keep working</AlertDialogCancel>
                        <Button
                          type="button"
                          onClick={() => void submitQuiz()}
                          disabled={loadingQuiz}
                        >
                          {loadingQuiz ? "Submitting..." : "Submit final answers"}
                        </Button>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              )}

              {quizResult && (
                <div className="p-5 sm:p-8">
                  <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-7">
                    <div className="flex items-start gap-3">
                      <span
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${
                          passedAssessment(quizResult)
                            ? "bg-emerald-500/10 text-emerald-600"
                            : "bg-destructive/10 text-destructive"
                        }`}
                      >
                        {passedAssessment(quizResult) ? (
                          <Check className="h-5 w-5" />
                        ) : (
                          <X className="h-5 w-5" />
                        )}
                      </span>
                      <div>
                        <h3 className="text-lg font-semibold">
                          {passedAssessment(quizResult) ? "Quiz passed" : "Quiz not passed"}
                        </h3>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {passedAssessment(quizResult)
                            ? (quizResult?.message ?? "You passed this quiz.")
                            : "A score of at least 50% is required to continue. Retry the quiz to proceed."}
                        </p>
                      </div>
                    </div>
                    {quizResult?.score !== undefined && (
                      <div className="mt-5 border-t border-border pt-4">
                        <p className="text-2xl font-bold">
                          Score: {quizResult.score}
                          {(quizResult?.total_qns ??
                          quizResult?.total_questions ??
                          quizResult?.total_score ??
                          quizResult?.max_score)
                            ? ` / ${quizResult.total_qns ?? quizResult.total_questions ?? quizResult.total_score ?? quizResult.max_score} (${Math.round(getAssessmentPercentage(quizResult) ?? 0)}%)`
                            : ""}
                        </p>
                      </div>
                    )}
                    {(quizResult?.total_qns ?? quizResult?.total_questions) !== undefined && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Questions: {quizResult.total_qns ?? quizResult.total_questions}
                      </p>
                    )}
                    {!passedAssessment(quizResult) && selectedQuizId && (
                      <Button
                        type="button"
                        className="mt-5"
                        onClick={() => void startQuiz(selectedQuizId)}
                        disabled={loadingQuiz}
                      >
                        {loadingQuiz ? "Starting..." : "Retry quiz"}
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      );
    }

    // Assignment type
    if (lessonType === "assignment") {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#071a35] p-6 text-white text-center">
          <div className="text-5xl mb-2 text-white/20">
            <FileText className="h-16 w-16" />
          </div>
          <h3 className="text-xl font-semibold">📝 Assignment</h3>
          <p className="text-white/60 text-sm max-w-md">
            {currentLesson?.description || "Complete the assignment and submit your work."}
          </p>
          <div className="flex gap-3 mt-2">
            <button className="bg-primary text-white px-5 py-2 rounded-xl text-sm">
              <Download className="h-4 w-4 inline mr-1" /> Submit work
            </button>
            {resources.length > 0 && (
              <button className="border border-white/20 px-5 py-2 rounded-xl text-sm text-white/70">
                <FileText className="h-4 w-4 inline mr-1" /> Instructions
              </button>
            )}
          </div>
        </div>
      );
    }

    // Text/Article type
    if (lessonType === "text") {
      return (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#071a35] p-8 text-white overflow-y-auto">
          <div className="max-w-3xl w-full">
            <div className="flex items-center gap-2 mb-4 text-white/40">
              <FileText className="h-5 w-5" />
              <span className="text-xs uppercase tracking-wider">Text / Article</span>
            </div>
            <div className="prose prose-invert prose-sm max-w-none">
              <div
                dangerouslySetInnerHTML={{
                  __html:
                    lessonContent ||
                    currentLesson?.description ||
                    "No content available for this lesson.",
                }}
              />
            </div>
          </div>
        </div>
      );
    }

    // Video type (default) - with YouTube or direct video
    if (videoInfo) {
      return (
        <>
          {videoInfo.type === "youtube" ? (
            <div
              ref={youtubeContainerRef}
              className="absolute inset-0 h-full w-full bg-[#071a35]"
            />
          ) : (
            <>
              <video
                ref={videoRef}
                src={videoInfo.url}
                className="absolute inset-0 h-full w-full object-contain bg-[#071a35]"
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => {
                  setIsPlaying(false);
                  setProgress(100);
                  if (currentLesson)
                    saveLocalLessonPosition(
                      course.slug,
                      currentLesson.id,
                      videoRef.current?.duration ?? currentTime,
                    );
                }}
                onWaiting={() => setIsLoading(true)}
                onCanPlay={() => setIsLoading(false)}
                onError={() => setError("Error loading video. Please try again.")}
              />

              {isLoading && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#071a35]/80">
                  <div className="flex flex-col items-center gap-3">
                    <div className="h-8 w-8 sm:h-10 sm:w-10 animate-spin rounded-full border-3 border-white/30 border-t-white" />
                    <span className="text-[10px] sm:text-xs text-white/60">Loading video...</span>
                  </div>
                </div>
              )}

              {error && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#071a35]/95 p-4 sm:p-6 text-center">
                  <div className="max-w-xs sm:max-w-sm">
                    <div className="mb-3 text-3xl sm:text-4xl">⚠️</div>
                    <p className="text-xs sm:text-sm text-white/90">{error}</p>
                    <button
                      onClick={() => setError(null)}
                      className="mt-4 rounded-full bg-white/10 px-4 sm:px-5 py-1.5 sm:py-2 text-[10px] sm:text-xs font-medium text-white/80 hover:bg-white/20 transition-colors"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#071a35]/90 via-[#071a35]/40 to-transparent p-2 sm:p-3 pt-6 sm:pt-8">
                <div
                  className="group relative h-1 cursor-pointer rounded-full bg-white/20 hover:h-1.5 transition-all duration-200"
                  onClick={handleSeek}
                  ref={progressHoverRef}
                  onMouseMove={(e) => {
                    if (!progressHoverRef.current) return;
                    const rect = progressHoverRef.current.getBoundingClientRect();
                    const x = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
                    const duration = videoRef.current?.duration || 0;
                    const time = x * duration;
                    const tooltip = document.getElementById("progress-tooltip");
                    if (tooltip) {
                      tooltip.textContent = formatTime(time);
                      tooltip.style.left = `${x * 100}%`;
                      tooltip.classList.remove("opacity-0");
                    }
                  }}
                  onMouseLeave={() => {
                    const tooltip = document.getElementById("progress-tooltip");
                    if (tooltip) tooltip.classList.add("opacity-0");
                  }}
                >
                  <div
                    className="h-full rounded-full bg-[#60A5FA] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 h-2 w-2 sm:h-3 sm:w-3 rounded-full bg-[#60A5FA] opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                    style={{ left: `calc(${progress}% - 4px)` }}
                  />
                  <div
                    id="progress-tooltip"
                    className="absolute -top-7 sm:-top-8 -translate-x-1/2 rounded bg-[#071a35]/90 px-1.5 sm:px-2 py-0.5 sm:py-1 text-[8px] sm:text-[10px] font-medium opacity-0 transition-opacity pointer-events-none whitespace-nowrap"
                  >
                    0:00
                  </div>
                </div>

                <div className="mt-2 sm:mt-3 flex items-center justify-between text-white/90">
                  <div className="flex items-center gap-1 sm:gap-3">
                    <button
                      onClick={togglePlay}
                      className="rounded-full p-1 sm:p-1.5 hover:bg-white/10 transition-colors"
                      aria-label={isPlaying ? "Pause" : "Play"}
                    >
                      {isPlaying ? (
                        <Pause className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
                      ) : (
                        <Play className="h-3.5 w-3.5 sm:h-5 sm:w-5 fill-current" />
                      )}
                    </button>

                    <button
                      onClick={toggleMute}
                      className="rounded-full p-1 sm:p-1.5 hover:bg-white/10 transition-colors"
                      aria-label={isMuted ? "Unmute" : "Mute"}
                    >
                      {isMuted ? (
                        <VolumeX className="h-3 w-3 sm:h-4 sm:w-4" />
                      ) : (
                        <Volume2 className="h-3 w-3 sm:h-4 sm:w-4" />
                      )}
                    </button>

                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={isMuted ? 0 : volume}
                      onChange={handleVolumeChange}
                      className="hidden sm:block w-12 sm:w-16 accent-primary"
                      style={{
                        height: "3px",
                        borderRadius: "2px",
                        cursor: "pointer",
                      }}
                    />

                    <span className="hidden xs:inline text-[10px] sm:text-xs font-mono text-white/70">
                      {formatTime(currentTime)} / {formatTime(dbDuration || duration)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 sm:gap-1.5">
                    <span className="hidden md:inline text-[8px] sm:text-[10px] text-white/50 font-mono">
                      {playbackRate}x
                    </span>

                    <div className="relative" ref={settingsRef}>
                      <button
                        onClick={() => setShowSettings(!showSettings)}
                        className="rounded-full p-1 sm:p-1.5 hover:bg-white/10 transition-colors"
                        aria-label="Settings"
                      >
                        <Settings className="h-3 w-3 sm:h-4 sm:w-4" />
                      </button>

                      {showSettings && (
                        <div className="absolute bottom-full right-0 mb-2 rounded-lg bg-[#1A2A25] border border-white/10 p-1.5 sm:p-2 min-w-[120px] sm:min-w-[140px] shadow-xl">
                          <div className="text-[8px] sm:text-[10px] font-medium uppercase tracking-wider text-white/40 px-2 pb-1.5">
                            Speed
                          </div>
                          {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                            <button
                              key={rate}
                              onClick={() => changePlaybackRate(rate)}
                              className={`w-full rounded px-2 sm:px-3 py-1 sm:py-1.5 text-left text-[10px] sm:text-xs transition-colors ${
                                playbackRate === rate
                                  ? "bg-[#60A5FA]/20 text-white"
                                  : "text-white/60 hover:text-white hover:bg-white/5"
                              }`}
                            >
                              <span className="flex items-center justify-between">
                                {rate}x
                                {playbackRate === rate && (
                                  <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3 text-[#60A5FA]" />
                                )}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      onClick={toggleFullscreen}
                      className="rounded-full p-1 sm:p-1.5 hover:bg-white/10 transition-colors"
                      aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                    >
                      {isFullscreen ? (
                        <Minimize className="h-3 w-3 sm:h-4 sm:w-4" />
                      ) : (
                        <Maximize className="h-3 w-3 sm:h-4 sm:w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      );
    }

    // Fallback
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#052e16] to-[#14532d]">
        <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-white/5 flex items-center justify-center">
          <Play className="h-5 w-5 sm:h-7 sm:w-7 fill-white/30 text-white/30" />
        </div>
        <div className="mt-2 sm:mt-3 text-xs sm:text-sm text-white/40">
          {currentLesson ? `No media available for "${lessonType}" type` : "No lesson selected"}
        </div>
      </div>
    );
  };

  return (
    <div className="student-study-page">
      <div className={`student-study-columns ${showOutline ? "has-outline" : ""}`}>
        <aside
          aria-label="Course lessons"
          aria-hidden={!showOutline}
          className={`student-study-sidebar ${showOutline ? "flex" : "hidden"}`}
        >
          {showOutline ? (
            <>
              <div className="student-study-sidebar-header">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-bold tracking-tight">Course content</h2>
                  <button
                    type="button"
                    onClick={() => setShowOutline(false)}
                    aria-label="Close course content"
                    className="grid h-9 w-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="mt-5 space-y-2">
                  <div className="flex items-center justify-between gap-3 text-xs font-semibold text-muted-foreground">
                    <span>
                      {
                        orderedModules.filter((module) =>
                          module.lessons?.every((lesson: any) => lesson.completed),
                        ).length
                      }{" "}
                      of {orderedModules.length} sections completed
                    </span>
                    <span className="text-primary">{pct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="student-study-sidebar-scroll">
                {orderedModules.map((m, mi) => (
                  <details
                    key={m.id ?? `${m.title}-${mi}`}
                    open={expandedModules.has(String(m.id ?? `${m.title}-${mi}`))}
                    onToggle={(event) => {
                      const moduleId = String(m.id ?? `${m.title}-${mi}`);
                      const isOpen = event.currentTarget.open;
                      setExpandedModules((current) => {
                        const next = new Set(current);
                        if (isOpen) next.add(moduleId);
                        else next.delete(moduleId);
                        return next;
                      });
                    }}
                    className="student-study-section group"
                  >
                    <summary className="student-study-section-header group-open:bg-secondary/60">
                      <div className="min-w-0">
                        <div className="text-sm font-bold leading-snug">{`Section ${mi + 1}: ${m.title}`}</div>
                        <div className="mt-1.5 text-xs text-muted-foreground">
                          {m.lessons?.filter((lesson: any) => lesson.completed).length ?? 0} /{" "}
                          {m.lessons?.length ?? 0} lessons
                          {m.duration ? ` | ${m.duration}` : ""}
                        </div>
                      </div>
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                    </summary>
                    <ul>
                      {(Array.isArray(m.lessons) ? m.lessons : []).map((l: any) => {
                        const contentIndex = courseContentItems.findIndex(
                          (item) => item.kind === "lesson" && item.lessonId === String(l.id),
                        );
                        const isCurrent = l.id === currentLessonId && !selectedQuizId;
                        const isLocked = loadingCourseQuizzes || contentIndex > nextContentIndex;
                        const lessonDuration =
                          l.duration || l.estimated_duration || l.video_duration || 0;
                        const lessonDurationLabel =
                          typeof lessonDuration === "string"
                            ? lessonDuration
                            : Number(lessonDuration) > 0
                              ? formatTime(Number(lessonDuration))
                              : "";
                        const lessonTypeDisplay = l.type?.toLowerCase() || "video";
                        return (
                          <li key={l.id}>
                            <button
                              disabled={isLocked}
                              aria-current={isCurrent ? "true" : undefined}
                              onClick={() => {
                                if (isLocked) return;
                                selectContentItem({
                                  kind: "lesson",
                                  lessonId: String(l.id),
                                  completed: Boolean(l.completed),
                                });
                              }}
                              className={`student-study-lesson ${isCurrent ? "is-current" : ""} ${isLocked ? "is-locked" : ""} ${
                                isCurrent
                                  ? "font-semibold text-primary"
                                  : isLocked
                                    ? "cursor-not-allowed opacity-45"
                                    : "text-foreground/80"
                              }`}
                            >
                              <span
                                className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-sm ${
                                  l.completed
                                    ? "bg-primary text-primary-foreground"
                                    : isCurrent
                                      ? "bg-primary/20 text-primary"
                                      : "border border-border text-muted-foreground"
                                }`}
                              >
                                {l.completed ? (
                                  <Check className="h-3 w-3" />
                                ) : isLocked ? (
                                  <Lock className="h-3 w-3" />
                                ) : lessonTypeDisplay === "text" ? (
                                  <FileText className="h-3 w-3" />
                                ) : lessonTypeDisplay === "audio" ? (
                                  <Volume2 className="h-3 w-3" />
                                ) : lessonTypeDisplay === "document" ? (
                                  <FileSpreadsheet className="h-3 w-3" />
                                ) : lessonTypeDisplay === "quiz" ? (
                                  <Check className="h-3 w-3" />
                                ) : lessonTypeDisplay === "assignment" ? (
                                  <FileText className="h-3 w-3" />
                                ) : (
                                  <Play className="h-3 w-3 fill-current" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1 truncate">{l.title}</span>
                              <span className="student-study-lesson-type">{lessonTypeDisplay}</span>
                              <span className="whitespace-nowrap text-[10px] tabular-nums text-muted-foreground">
                                {lessonDurationLabel}
                              </span>
                            </button>
                            {(quizzesByLesson[String(l.id)]?.length ?? 0) > 0 ||
                            quizErrorsByLesson[String(l.id)] ? (
                              <ul className="ml-5 border-l border-border">
                                {(quizzesByLesson[String(l.id)] ?? []).map((quiz) => {
                                  const quizSelected = selectedQuizId === quiz.id;
                                  const quizContentIndex = courseContentItems.findIndex(
                                    (item) =>
                                      item.kind === "quiz" &&
                                      item.quiz.id === quiz.id &&
                                      item.lessonId === String(l.id),
                                  );
                                  const isQuizLocked =
                                    loadingCourseQuizzes || quizContentIndex > nextContentIndex;
                                  const isQuizCompleted = completedQuizIds.has(quiz.id);
                                  return (
                                    <li key={quiz.id}>
                                      <button
                                        type="button"
                                        disabled={isQuizLocked}
                                        aria-current={quizSelected ? "true" : undefined}
                                        onClick={() =>
                                          selectContentItem({
                                            kind: "quiz",
                                            lessonId: String(l.id),
                                            quiz,
                                          })
                                        }
                                        className={`student-study-lesson pl-4 ${
                                          quizSelected
                                            ? "is-current font-semibold text-primary"
                                            : ""
                                        } ${isQuizLocked ? "is-locked cursor-not-allowed opacity-45" : "text-foreground/80"}`}
                                      >
                                        <span
                                          className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-sm ${
                                            isQuizCompleted
                                              ? "bg-primary text-primary-foreground"
                                              : "border border-border text-muted-foreground"
                                          }`}
                                        >
                                          <Check className="h-3 w-3" />
                                        </span>
                                        <span className="min-w-0 flex-1 truncate">
                                          {quiz.title || "Course quiz"}
                                        </span>
                                        <span className="student-study-lesson-type">quiz</span>
                                        <span className="whitespace-nowrap text-[10px] tabular-nums text-muted-foreground">
                                          {isQuizCompleted ? "Done" : `${quiz.durationMinutes} min`}
                                        </span>
                                      </button>
                                    </li>
                                  );
                                })}
                                {quizErrorsByLesson[String(l.id)] && (
                                  <li role="status" className="px-4 py-2 text-xs text-destructive">
                                    Quizzes could not be loaded.
                                  </li>
                                )}
                              </ul>
                            ) : null}
                          </li>
                        );
                      })}
                      {courseAssignments
                        .filter((assignment) => assignment.moduleId === String(m.id ?? ""))
                        .map((assignment) => {
                          const assignmentContentIndex = courseContentItems.findIndex(
                            (item) => item.kind === "assignment" && item.id === assignment.id,
                          );
                          const assignmentSelected = selectedAssignmentId === assignment.id;
                          const assignmentLocked =
                            loadingCourseAssignments || assignmentContentIndex > nextContentIndex;
                          return (
                            <li key={assignment.id}>
                              <button
                                type="button"
                                disabled={assignmentLocked}
                                aria-current={assignmentSelected ? "true" : undefined}
                                onClick={() => selectContentItem(assignment)}
                                className={`student-study-lesson pl-4 ${
                                  assignmentSelected ? "is-current font-semibold text-primary" : ""
                                } ${assignmentLocked ? "is-locked cursor-not-allowed opacity-45" : "text-foreground/80"}`}
                              >
                                <span
                                  className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-sm ${
                                    assignment.passed
                                      ? "bg-primary text-primary-foreground"
                                      : "border border-border text-muted-foreground"
                                  }`}
                                >
                                  {assignment.passed ? (
                                    <Check className="h-3 w-3" />
                                  ) : assignmentLocked ? (
                                    <Lock className="h-3 w-3" />
                                  ) : (
                                    <FileText className="h-3 w-3" />
                                  )}
                                </span>
                                <span className="min-w-0 flex-1 truncate">{assignment.title}</span>
                                <span className="student-study-lesson-type">assignment</span>
                                <span className="whitespace-nowrap text-[10px] text-muted-foreground">
                                  {assignment.passed
                                    ? "Passed"
                                    : assignment.score !== null && assignment.totalScore
                                      ? "Failed"
                                      : assignment.submitted
                                        ? "Awaiting grade"
                                        : "Required"}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                    </ul>
                  </details>
                ))}
              </div>
            </>
          ) : null}
        </aside>

        <div className="student-study-main-column">
          <div className="student-study-scroll">
            {/* Video Player Section */}
            <section className="student-study-video">
              <div
                ref={playerContainerRef}
                className="relative flex h-full w-full overflow-hidden rounded-xl bg-black text-white shadow-xl shadow-black/15 fullscreen:rounded-none"
              >
                <div className="relative min-w-0 flex-1">{renderShowcase()}</div>
                {fullscreenError && (
                  <p
                    role="alert"
                    className="absolute bottom-16 right-3 z-40 max-w-xs rounded-lg bg-destructive px-3 py-2 text-xs text-destructive-foreground shadow-lg"
                  >
                    {fullscreenError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  aria-pressed={isFullscreen}
                  title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  className="absolute bottom-3 right-3 z-40 grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-black/60 text-white shadow-lg backdrop-blur transition hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {isFullscreen ? (
                    <Minimize className="h-5 w-5" />
                  ) : (
                    <Maximize className="h-5 w-5" />
                  )}
                </button>
              </div>
            </section>

            <section className="student-study-content">
              <nav className="student-study-tabs" role="tablist" aria-label="Course sections">
                {(["Overview", "Notes", "Announcements", "Reviews", "Learning tools"] as const).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab}
                      onClick={() => setActiveTab(tab)}
                      className={`student-study-tab ${activeTab === tab ? "active" : ""}`}
                    >
                      {tab}
                    </button>
                  ),
                )}
                {!showOutline && (
                  <button
                    type="button"
                    onClick={() => setShowOutline(true)}
                    className="student-study-open-sidebar"
                    aria-label="Open course content"
                  >
                    <List className="h-4 w-4" />
                    <span>Course content</span>
                  </button>
                )}
              </nav>

              <div className="student-study-course-info" role="tabpanel">
                {loadingCourseAssignments && (
                  <div
                    role="status"
                    className="mb-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
                  >
                    Checking required assignment grades before continuing...
                  </div>
                )}
                {assignmentLoadError && (
                  <div
                    role="alert"
                    className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                  >
                    {assignmentLoadError} Course progression is paused until the assessment status
                    can be verified.
                  </div>
                )}
                {completionError && (
                  <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {completionError}
                  </div>
                )}
                {xpRewardMessage && (
                  <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                    {xpRewardMessage}
                  </div>
                )}

                {activeTab === "Overview" && (
                  <div>
                    <h1 className="student-study-course-title">{course.title}</h1>
                    <div className="student-study-stats">
                      <div className="student-study-stat">
                        <div className="flex items-center gap-1.5 text-base font-bold text-primary">
                          {ratingSummary.avg_rating.toFixed(1)}
                          <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                        </div>
                        <span>{ratingSummary.total_reviews.toLocaleString()} ratings</span>
                      </div>
                      <div className="student-study-stat">
                        <strong>{course.students.toLocaleString()}</strong>
                        <span>Students</span>
                      </div>
                      <div className="student-study-stat">
                        <strong>{course.duration}</strong>
                        <span>Total duration</span>
                      </div>
                    </div>
                    <div className="student-study-last-updated">
                      <Clock className="h-4 w-4" aria-hidden="true" />
                      <span>Self-paced demo course · {lessonType} lesson</span>
                    </div>
                    <div className="mt-7 border-t border-border pt-6">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Now studying
                          </p>
                          <h2 className="mt-1 text-lg font-bold">
                            {currentLesson?.title ?? "Course overview"}
                          </h2>
                        </div>
                        {currentLesson?.completed && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                            <Check className="h-3.5 w-3.5" /> Completed
                          </span>
                        )}
                      </div>
                      <p className="mt-4 max-w-3xl text-sm leading-7 text-muted-foreground">
                        {course.description}
                      </p>
                      {lessonType === "assignment" && (
                        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
                          <div>
                            <div className="text-sm font-semibold">Ready to submit your work?</div>
                            <div className="mt-1 text-sm text-muted-foreground">
                              Review the instructions, then submit your completed work.
                            </div>
                          </div>
                          {assignmentLinks.primary}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === "Notes" && (
                  <section aria-label="Course notes">
                    <h2 className="text-xl font-bold">My notes</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Notes are kept in this page for your demo session.
                    </p>
                    <textarea
                      value={courseNote}
                      onChange={(event) => setCourseNote(event.target.value)}
                      placeholder="Write notes for this course..."
                      className="mt-5 min-h-48 w-full resize-y rounded-xl border border-border bg-card p-4 text-sm leading-6 text-foreground outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </section>
                )}

                {activeTab === "Announcements" && (
                  <section aria-label="Course announcements">
                    <h2 className="text-xl font-bold">Announcements</h2>
                    <article className="mt-5 rounded-xl border border-border bg-secondary/30 p-5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                        Welcome
                      </p>
                      <h3 className="mt-2 text-base font-semibold">Welcome to {course.title}</h3>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">
                        Start with the course content panel and work through each lesson at your own
                        pace.
                      </p>
                    </article>
                  </section>
                )}

                {activeTab === "Reviews" && (
                  <section aria-label="Course ratings">
                    <h2 className="text-xl font-bold">Course rating</h2>
                    <div className="mt-5 flex flex-wrap items-center gap-4 rounded-xl border border-border bg-secondary/30 p-5">
                      <div className="flex items-center gap-2 text-2xl font-bold text-primary">
                        {ratingSummary.avg_rating.toFixed(1)}
                        <Star className="h-5 w-5 fill-current" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold">Course rating</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {ratingSummary.total_reviews.toLocaleString()} student rating
                          {ratingSummary.total_reviews === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                    {ratingSummary.can_rate ? (
                      <div className="mt-5 rounded-xl border border-border bg-card p-5">
                        <p className="text-sm font-semibold">
                          {ratingSummary.my_rating ? "Update your rating" : "Rate this course"}
                        </p>
                        <div
                          className="mt-3 flex items-center gap-2"
                          role="group"
                          aria-label="Rate this course from 1 to 5 stars"
                        >
                          {[1, 2, 3, 4, 5].map((value) => (
                            <button
                              key={value}
                              type="button"
                              aria-label={`${value} star${value === 1 ? "" : "s"}`}
                              aria-pressed={selectedRating === value}
                              disabled={savingRating}
                              onClick={() => {
                                setSelectedRating(value);
                                setRatingSaved(false);
                              }}
                              className="rounded p-1 text-[var(--gold)] transition hover:scale-110 disabled:cursor-wait disabled:opacity-50"
                            >
                              <Star
                                className={`h-7 w-7 ${value <= selectedRating ? "fill-current" : ""}`}
                                aria-hidden="true"
                              />
                            </button>
                          ))}
                        </div>
                        <label className="mt-4 block">
                          <span className="text-sm font-medium">Note (optional)</span>
                          <textarea
                            value={ratingNote}
                            onChange={(event) => {
                              setRatingNote(event.target.value);
                              setRatingSaved(false);
                            }}
                            maxLength={1000}
                            rows={3}
                            placeholder="Share a note about your learning experience."
                            className="mt-2 w-full resize-y rounded-lg border border-border bg-background p-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/20"
                          />
                          <span className="mt-1 block text-right text-xs text-muted-foreground">
                            {ratingNote.length}/1000
                          </span>
                        </label>
                        {selectedRating > 0 && (
                          <p className="mt-2 text-xs text-muted-foreground">
                            Your rating: {selectedRating} out of 5
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => void saveCourseRating()}
                          disabled={!selectedRating || savingRating}
                          className="mt-3 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {savingRating ? "Saving..." : "Save rating"}
                        </button>
                        {ratingError && (
                          <p role="alert" className="mt-3 text-sm text-red-600">
                            {ratingError}
                          </p>
                        )}
                        {ratingSaved && (
                          <p role="status" className="mt-3 text-sm text-green-700">
                            Your rating was saved.
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="mt-4 text-sm text-muted-foreground">
                        Only enrolled students can rate this course.
                      </p>
                    )}
                    {ratingSummary.notes?.length > 0 && (
                      <section className="mt-6" aria-label="Student rating notes">
                        <h3 className="text-base font-semibold">Student notes</h3>
                        <div className="mt-3 space-y-3">
                          {ratingSummary.notes.map((entry, index) => (
                            <article
                              key={`${entry.created_at}-${index}`}
                              className="rounded-xl border border-border bg-card p-4"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <p className="text-sm font-semibold text-[var(--gold)]">
                                  {entry.rating} out of 5 stars
                                </p>
                                <time
                                  dateTime={entry.created_at}
                                  className="text-xs text-muted-foreground"
                                >
                                  {new Date(entry.created_at).toLocaleDateString()}
                                </time>
                              </div>
                              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-foreground/80">
                                {entry.note}
                              </p>
                            </article>
                          ))}
                        </div>
                      </section>
                    )}
                  </section>
                )}

                {activeTab === "Learning tools" && (
                  <section
                    ref={resourcesRef}
                    id="lesson-resources"
                    className="scroll-mt-24"
                    aria-label="Learning tools and lesson resources"
                  >
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <h2 className="text-xl font-bold">Learning tools</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {resources.length} resource{resources.length !== 1 ? "s" : ""} for{" "}
                          {currentLesson?.title ?? "this course"}.
                        </p>
                      </div>
                    </div>
                    {lessonContent && lessonType !== "video" && lessonType !== "text" && (
                      <article className="mt-5 rounded-xl border border-border bg-card p-5">
                        <h3 className="text-sm font-semibold">Lesson content</h3>
                        <div
                          className="prose prose-sm mt-3 max-w-none text-sm leading-7 text-foreground/80"
                          dangerouslySetInnerHTML={{ __html: lessonContent }}
                        />
                      </article>
                    )}
                    <div className="mt-5 space-y-2">
                      {resources.length ? (
                        resources.map((resource, index) => (
                          <a
                            key={`${resource.url}-${index}`}
                            href={resource.url}
                            target={
                              resource.type === "pdf" || resource.type === "ppt"
                                ? undefined
                                : "_blank"
                            }
                            rel={
                              resource.type === "pdf" || resource.type === "ppt"
                                ? undefined
                                : "noreferrer"
                            }
                            onClick={(event) => {
                              if (resource.type === "pdf" || resource.type === "ppt") {
                                event.preventDefault();
                                selectResource(resource);
                                setActiveTab("Overview");
                                playerContainerRef.current?.scrollIntoView({
                                  behavior: "smooth",
                                  block: "center",
                                });
                              }
                            }}
                            className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm transition-colors hover:bg-secondary/50"
                          >
                            {resource.type === "audio" ? (
                              <Volume2 className="h-4 w-4 text-primary" />
                            ) : (
                              <FileText className="h-4 w-4 text-primary" />
                            )}
                            <span className="min-w-0 flex-1 truncate">{resource.label}</span>
                            <span className="text-xs text-muted-foreground">
                              {resource.type.toUpperCase()}
                            </span>
                            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                          </a>
                        ))
                      ) : (
                        <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                          No resources are available for this lesson right now.
                        </div>
                      )}
                    </div>
                    {lessonType === "assignment" && assignmentLinks.compact}
                  </section>
                )}
              </div>
            </section>
          </div>

          <footer className="student-study-footer">
            <button
              onClick={handlePreviousLesson}
              disabled={loadingCourseQuizzes || currentContentIndex <= 0}
              className="student-study-previous"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>
            <div className="text-center text-xs font-medium text-muted-foreground">
              {currentContentItem?.kind === "quiz"
                ? `Quiz · Content ${currentContentIndex + 1} of ${courseContentItems.length}`
                : currentContentItem?.kind === "assignment"
                  ? `Assignment · Content ${currentContentIndex + 1} of ${courseContentItems.length}`
                  : total > 0 && currentLesson
                    ? `Lesson ${currentLessonIndex + 1} of ${total}`
                    : "Lesson overview"}
              {dbDuration > 0 && ` · ${formatTime(Number(dbDuration))}`}
            </div>
            <button
              onClick={handleNextLesson}
              disabled={
                isCompleting ||
                loadingCourseQuizzes ||
                loadingCourseAssignments ||
                Boolean(assignmentLoadError) ||
                currentContentIndex < 0 ||
                (isFinalLesson && currentContentItem?.completed) ||
                isFinalAssessmentComplete ||
                (currentContentItem?.kind === "lesson" &&
                  Boolean(quizErrorsByLesson[currentContentItem.lessonId])) ||
                (currentContentItem?.kind === "quiz" &&
                  !completedQuizIds.has(currentContentItem.quiz.id)) ||
                (currentContentItem?.kind === "assignment" && !currentContentItem.passed)
              }
              className="student-study-next"
            >
              {isFinalContentItem
                ? isFinalLesson && currentContentItem?.kind === "lesson"
                  ? currentContentItem.completed
                    ? "Completed"
                    : "Complete lesson"
                  : isFinalAssessmentComplete
                    ? "Completed"
                    : "Complete course"
                : "Next"}
              {!isFinalContentItem && <ChevronRight className="h-4 w-4" />}
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}

// Type declarations for YouTube API
declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}
