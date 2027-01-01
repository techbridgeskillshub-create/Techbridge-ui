import { createFileRoute } from "@tanstack/react-router";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock3,
  Cloud,
  Flame,
  Medal,
  RefreshCw,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { WeeklyCoursePlan } from "@/components/weekly-course-plan";
import { Skeleton } from "@/components/ui/skeleton";
import { InitialsAvatar } from "../../../emerald-ui";
import {
  getCertificateQrUrl,
  getCertificateBranding,
  getLessonProgress,
  getMe,
  getMyCertificates,
  getMyEnrollments,
  getStudentAnalytics,
  getStudentClassrooms,
  getStudentXp,
  type Certificate,
  type StudentClassroom,
  type StudentEnrollment,
} from "@/lib/api";
import { emptyCertificateBranding, type CertificateBranding } from "@/lib/certificate-designs";
import {
  buildCertificateDocument,
  certificateStyles,
  normalizeCertificateTemplate,
  renderCertificateMarkup,
  type CertificateTemplateId,
} from "@/lib/certificate-designs";
export const Route = createFileRoute("/student/achievements")({
  component: Achievements,
});

interface LiveCertificate {
  id: string;
  title: string;
  date: string;
  issuedAt: string;
  courseId?: string;
  templateId?: CertificateTemplateId;
  studentName?: string;
  kind: "design" | "cloud";
}

const weekdayNames = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function getCalendarDays(learningDates: Set<string>, streakDates: Set<string>) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cellCount = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  return Array.from({ length: cellCount }, (_, index) => {
    const date = new Date(year, month, index - firstWeekday + 1);
    const inCurrentMonth = date.getMonth() === month;
    return {
      key: date.getTime(),
      day: date.getDate(),
      inCurrentMonth,
      learning: inCurrentMonth && learningDates.has(date.toDateString()),
      streak: inCurrentMonth && streakDates.has(date.toDateString()),
    };
  });
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function parseActivityDate(value: unknown): Date | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function downloadCertificate(certificate: LiveCertificate, branding: CertificateBranding) {
  const issuedDate = new Date(certificate.issuedAt);
  const validIssuedDate = Number.isNaN(issuedDate.getTime()) ? new Date() : issuedDate;
  const date = new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(validIssuedDate);
  const html = buildCertificateDocument({
    template: normalizeCertificateTemplate(certificate.templateId),
    studentName: certificate.studentName || "Learner",
    courseName: certificate.title,
    date,
    year: String(validIssuedDate.getFullYear()),
    verificationQrUrl: getCertificateQrUrl(certificate.id),
    certificateId: certificate.id,
    branding,
  });
  const preview = window.open("", "_blank");
  if (!preview) {
    window.alert("Allow pop-ups to open the A4 certificate for download.");
    return;
  }
  preview.document.open();
  preview.document.write(html);
  preview.document.close();
}

function AchievementsSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-[1200px] flex-col gap-5"
      aria-busy="true"
      aria-label="Loading stats and activities"
    >
      <div className="grid grid-cols-2 gap-3 min-[601px]:gap-4 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div
            key={index}
            className="flex min-h-[122px] flex-col justify-between rounded-xl border border-border bg-card p-4 sm:p-5"
          >
            <div className="flex items-start justify-between">
              <Skeleton className="h-9 w-20" />
              <Skeleton className="h-6 w-6 rounded-full" />
            </div>
            <Skeleton className="h-4 w-3/4" />
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-3 border-b border-border pb-4">
          <Skeleton className="h-10 w-10 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((course) => (
            <div key={course} className="overflow-hidden rounded-lg border border-border">
              <div className="flex items-center justify-between bg-secondary/50 px-4 py-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-16" />
              </div>
              {[0, 1, 2].map((member) => (
                <div
                  key={member}
                  className="flex items-center gap-3 border-t border-border px-4 py-3"
                >
                  <Skeleton className="h-5 w-8" />
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <Skeleton className="h-4 min-w-0 flex-1" />
                  <Skeleton className="h-4 w-16" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="mb-4 space-y-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1].map((item) => (
            <div key={item} className="space-y-3 rounded-lg border border-border p-4">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_2fr]">
        <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <Skeleton className="mb-5 h-5 w-40" />
          <div className="mb-3 grid grid-cols-7 gap-2">
            {Array.from({ length: 7 }, (_, index) => (
              <Skeleton key={index} className="h-4 w-full" />
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {Array.from({ length: 35 }, (_, index) => (
              <Skeleton key={index} className="h-9 w-full rounded-md sm:h-10" />
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <Skeleton className="mb-4 h-6 w-36 border-b border-border pb-3 sm:mb-5" />
          {[0, 1].map((item) => (
            <div
              key={item}
              className="flex flex-wrap items-center gap-3 border-b border-border py-4 sm:gap-4"
            >
              <Skeleton className="h-[50px] w-20 shrink-0 rounded-md" />
              <div className="min-w-[140px] flex-1 space-y-2">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/3" />
              </div>
              <Skeleton className="h-9 w-28 rounded-md" />
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

function Achievements() {
  const [previewCertificate, setPreviewCertificate] = useState<LiveCertificate | null>(null);
  const [certificates, setCertificates] = useState<LiveCertificate[]>([]);
  const [certificateBranding, setCertificateBranding] =
    useState<CertificateBranding>(emptyCertificateBranding);
  const [coursesInProgress, setCoursesInProgress] = useState(0);
  const [coursesCompleted, setCoursesCompleted] = useState(0);
  const [weeklyEnrollments, setWeeklyEnrollments] = useState<StudentEnrollment[]>([]);
  const [totalEnrollments, setTotalEnrollments] = useState(0);
  const [assignmentCompleted, setAssignmentCompleted] = useState(0);
  const [assignmentTotal, setAssignmentTotal] = useState(0);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [lessonsCompleted, setLessonsCompleted] = useState(0);
  const [quizzesPassed, setQuizzesPassed] = useState(0);
  const [quizAccuracy, setQuizAccuracy] = useState(0);
  const [xpTotal, setXpTotal] = useState(0);
  const [classrooms, setClassrooms] = useState<StudentClassroom[]>([]);
  const [classroomError, setClassroomError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadAttempt, setReloadAttempt] = useState(0);
  const [learningDates, setLearningDates] = useState<Set<string>>(new Set());
  const [streakDates, setStreakDates] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;

    async function loadAchievements() {
      setLoading(true);
      setError(null);
      setClassroomError(null);
      try {
        const classroomsPromise = getStudentClassrooms()
          .then((results) => ({ results, error: null }))
          .catch((cause) => ({
            results: [] as StudentClassroom[],
            error: cause instanceof Error ? cause.message : "Could not load your classmates.",
          }));
        const [
          analytics,
          enrollments,
          lessonProgress,
          xpData,
          certificateList,
          classroomResult,
          me,
          branding,
        ] = await Promise.all([
          getStudentAnalytics(),
          getMyEnrollments().catch(() => []),
          getLessonProgress().catch(() => []),
          getStudentXp().catch(() => ({ events: [], totalPoints: 0 })),
          getMyCertificates().catch(() => []),
          classroomsPromise,
          getMe().catch(() => null),
          getCertificateBranding().catch(() => emptyCertificateBranding),
        ]);
        setCertificateBranding(branding);

        const enrollmentRows = Array.isArray(enrollments) ? enrollments : [];
        let inProgress = 0;
        let completed = 0;
        for (const enrollmentValue of enrollmentRows) {
          const enrollment = asRecord(enrollmentValue);
          const course = asRecord(enrollment.course);
          const status = String(enrollment.status ?? "").toLowerCase();
          const progress = Number(enrollment.progress ?? course.progress);
          if (status === "completed" || progress === 100) completed += 1;
          else if (status !== "expired") inProgress += 1;
        }

        const analyticsRecord =
          typeof analytics === "object" && analytics !== null
            ? (analytics as Record<string, unknown>)
            : {};
        if (
          typeof analyticsRecord.assignments_completed !== "number" ||
          typeof analyticsRecord.assignments_total !== "number"
        ) {
          throw new Error("Student analytics response did not include assignment totals.");
        }
        const analyticsCompleted = Number(
          analyticsRecord.courses_completed ?? analyticsRecord.completed_courses ?? completed,
        );
        const analyticsEnrolled = Number(
          analyticsRecord.courses_enrolled ??
            analyticsRecord.enrolled_courses ??
            enrollmentRows.length,
        );

        const progressRows = Array.isArray(lessonProgress) ? lessonProgress.map(asRecord) : [];
        const activityDates = new Set<string>();
        let completedLessonCount = 0;
        for (const record of progressRows) {
          if (!record.completed_at && !record.completed) continue;
          completedLessonCount += 1;
          const rawDate = record.completed_at ?? record.updated_at ?? record.created_at;
          const date = parseActivityDate(rawDate);
          if (date) {
            activityDates.add(date.toDateString());
          }
        }
        for (const eventValue of Array.isArray(xpData.events) ? xpData.events : []) {
          const event = asRecord(eventValue);
          const rawDate = event.created_at ?? event.earned_at ?? event.updated_at;
          const date = parseActivityDate(rawDate);
          if (date) activityDates.add(date.toDateString());
        }

        let streak = 0;
        const streakSet = new Set<string>();
        const cursor = new Date();
        cursor.setHours(0, 0, 0, 0);
        if (!activityDates.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
        while (activityDates.has(cursor.toDateString())) {
          streakSet.add(cursor.toDateString());
          streak += 1;
          cursor.setDate(cursor.getDate() - 1);
        }

        const completedAssignments = Number(analyticsRecord.assignments_completed ?? 0);
        const totalAssignments = Number(analyticsRecord.assignments_total ?? 0);

        const certificateRows = Array.isArray(certificateList) ? certificateList : [];
        const profile = asRecord(me);
        const studentName =
          typeof profile.full_name === "string" && profile.full_name
            ? profile.full_name
            : [profile.first_name, profile.second_name].filter(Boolean).join(" ") || "Learner";
        const liveCertificates: LiveCertificate[] = certificateRows.map(
          (certificate: Certificate, index: number) => {
            const title = certificate.title || "Course Certificate";
            const issuedAt = certificate.issuedAt || certificate.issued || "Recent";
            return {
              id: certificate.id || `certificate-${index}`,
              title,
              date: certificate.issued || "Recent",
              issuedAt,
              courseId: certificate.courseId,
              templateId: normalizeCertificateTemplate(certificate.certificateTemplateId),
              studentName: certificate.userName || studentName,
              kind: "design",
            };
          },
        );

        if (!active) return;
        setWeeklyEnrollments(enrollmentRows as StudentEnrollment[]);
        setCoursesInProgress(inProgress);
        setCoursesCompleted(analyticsCompleted);
        setTotalEnrollments(analyticsEnrolled);
        setAssignmentCompleted(completedAssignments);
        setAssignmentTotal(totalAssignments);
        setCurrentStreak(streak);
        setLessonsCompleted(Number(analyticsRecord.lessons_completed ?? completedLessonCount));
        setQuizzesPassed(Number(analyticsRecord.quizzes_passed ?? 0));
        setQuizAccuracy(Number(analyticsRecord.quiz_accuracy_percent ?? 0));
        setXpTotal(Number(analyticsRecord.xp_total ?? xpData.totalPoints ?? 0));
        setClassrooms(classroomResult.results);
        setClassroomError(classroomResult.error);
        setLearningDates(activityDates);
        setStreakDates(streakSet);
        setCertificates(liveCertificates);
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Could not load learning activity.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAchievements();
    return () => {
      active = false;
    };
  }, [reloadAttempt]);

  if (loading) return <AchievementsSkeleton />;

  const calendarDays = getCalendarDays(learningDates, streakDates);

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5">
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadAttempt((attempt) => attempt + 1)}
            className="inline-flex items-center gap-2 rounded-lg border border-destructive/30 px-3 py-2 font-medium"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
          </button>
        </div>
      )}
      <section
        className="grid grid-cols-2 gap-3 min-[601px]:gap-4 xl:grid-cols-4"
        aria-label="Learning statistics"
      >
        <StatCard
          value={loading ? "…" : String(coursesInProgress)}
          label="Courses In Progress"
          icon={Clock3}
        />
        <StatCard
          value={loading ? "…" : String(coursesCompleted)}
          suffix={`of ${totalEnrollments}`}
          label="Courses Completed"
          icon={CheckCircle2}
        />
        <StatCard
          value={loading ? "…" : String(assignmentCompleted)}
          suffix={`of ${assignmentTotal}`}
          label="Assignments Completed"
          icon={BookOpen}
        />
        <StatCard
          value={loading ? "…" : String(currentStreak)}
          suffix="Days"
          label="Current Streak"
          icon={Flame}
          accent
        />
        <StatCard
          value={loading ? "…" : String(lessonsCompleted)}
          label="Lessons Completed"
          icon={BookOpen}
        />
        <StatCard
          value={loading ? "…" : String(quizzesPassed)}
          label="Quizzes Passed"
          icon={CheckCircle2}
        />
        <StatCard value={loading ? "…" : `${quizAccuracy}%`} label="Quiz Accuracy" icon={Medal} />
        <StatCard
          value={loading ? "…" : xpTotal.toLocaleString()}
          label="XP Earned"
          icon={Trophy}
          accent
        />
      </section>

      <section
        className="rounded-xl border border-border bg-card p-4 sm:p-5"
        aria-labelledby="classmates-title"
      >
        <header className="mb-4 flex items-center gap-3 border-b border-border pb-4">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2
              id="classmates-title"
              className="text-base font-semibold text-foreground sm:text-lg"
            >
              Classmates &amp; leaderboard
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Students in your courses, ranked by total XP.
            </p>
          </div>
        </header>
        {classroomError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
          >
            <span>{classroomError}</span>
            <button
              type="button"
              onClick={() => setReloadAttempt((attempt) => attempt + 1)}
              className="inline-flex items-center gap-2 rounded-lg border border-destructive/30 px-3 py-2 font-medium"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
            </button>
          </div>
        )}
        {!loading && !classroomError && classrooms.length === 0 && (
          <div className="py-8 text-center">
            <Users className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-foreground">No classmates to show yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Enroll in a course to meet other students learning with you.
            </p>
          </div>
        )}
        <div className="grid gap-4 lg:grid-cols-2">
          {classrooms.map((classroom) => (
            <article
              key={classroom.course_id}
              className="overflow-hidden rounded-lg border border-border"
              aria-label={`${classroom.course_title} classmates`}
            >
              <div className="flex items-center justify-between gap-3 bg-secondary/50 px-4 py-3">
                <h3 className="font-semibold text-foreground">{classroom.course_title}</h3>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {classroom.members.length}{" "}
                  {classroom.members.length === 1 ? "student" : "students"}
                </span>
              </div>
              <ol className="divide-y divide-border">
                {classroom.members.map((member) => (
                  <li
                    key={member.user_id}
                    className={`flex items-center gap-3 px-4 py-3 ${
                      member.is_me ? "bg-emerald-50/70 dark:bg-emerald-950/30" : ""
                    }`}
                  >
                    <span
                      className="w-8 shrink-0 text-center text-sm font-semibold text-muted-foreground"
                      aria-label={`Rank ${member.rank}`}
                    >
                      {member.rank <= 3 ? (
                        <Medal
                          className={`mx-auto h-5 w-5 ${
                            member.rank === 1
                              ? "text-amber-500"
                              : member.rank === 2
                                ? "text-slate-400"
                                : "text-amber-700"
                          }`}
                          aria-hidden="true"
                        />
                      ) : (
                        `#${member.rank}`
                      )}
                    </span>
                    <InitialsAvatar name={member.full_name} src={member.avatar} size={36} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                      {member.full_name}
                      {member.is_me && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          (You)
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                      {member.xp_total.toLocaleString()} XP
                    </span>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      </section>

      <WeeklyCoursePlan
        enrollments={weeklyEnrollments}
        onRefresh={() => setReloadAttempt((attempt) => attempt + 1)}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_2fr]">
        <section
          className="flex flex-col rounded-xl border border-border bg-card p-4 sm:p-5"
          aria-labelledby="learning-calendar-title"
        >
          <h2
            id="learning-calendar-title"
            className="mb-5 text-sm font-medium text-muted-foreground"
          >
            Days Spent Learning
          </h2>
          <div className="mb-3 grid grid-cols-7 text-center text-xs font-medium text-muted-foreground sm:text-sm">
            {weekdayNames.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-sm font-medium sm:gap-2 sm:text-base">
            {calendarDays.map((calendarDay) => (
              <span
                key={calendarDay.key}
                className={`grid h-9 place-items-center rounded-md sm:h-10 ${
                  !calendarDay.inCurrentMonth
                    ? "text-gray-400 dark:text-gray-600"
                    : calendarDay.streak
                      ? "bg-[#065f46] text-white"
                      : calendarDay.learning
                        ? "bg-[#a7f3d0] text-[#047857] dark:bg-emerald-900 dark:text-emerald-100"
                        : "text-foreground"
                }`}
              >
                {calendarDay.day}
              </span>
            ))}
          </div>
        </section>

        <section
          className="rounded-xl border border-border bg-card p-4 sm:p-5"
          aria-labelledby="certificates-title"
        >
          <h2
            id="certificates-title"
            className="mb-4 border-b border-border pb-3 text-base font-semibold text-foreground sm:mb-5 sm:pb-4 sm:text-lg"
          >
            Certificates
          </h2>
          <div className="flex flex-col">
            {!loading && certificates.length === 0 && (
              <div className="py-8 text-center">
                <Award className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-foreground">No certificates yet</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Certificates issued by your course staff will appear here.
                </p>
              </div>
            )}
            {certificates.map((certificate, index) => (
              <div
                key={certificate.id}
                className={`flex flex-wrap items-center gap-3 py-4 sm:gap-4 ${
                  index < certificates.length - 1 ? "border-b border-border" : ""
                }`}
              >
                <div
                  className={`grid h-[50px] w-20 shrink-0 place-items-center overflow-hidden rounded-md ${
                    certificate.kind === "design"
                      ? "bg-gradient-to-br from-emerald-100 via-cyan-100 to-indigo-200 text-emerald-800"
                      : "bg-gradient-to-br from-sky-100 via-blue-100 to-indigo-200 text-blue-800"
                  }`}
                  aria-hidden="true"
                >
                  {certificate.kind === "design" ? (
                    <Award className="h-7 w-7" />
                  ) : (
                    <Cloud className="h-7 w-7" />
                  )}
                </div>
                <div className="min-w-[140px] flex-1">
                  <h3 className="text-sm font-semibold text-foreground sm:text-base">
                    {certificate.title}
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                    {certificate.date}
                  </p>
                </div>
                <div className="flex w-full justify-end gap-2 sm:w-auto sm:gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewCertificate(certificate)}
                    className="rounded-md bg-[#10b981] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#059669] sm:px-6"
                  >
                    View
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadCertificate(certificate, certificateBranding)}
                    className="rounded-md bg-[#047857] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#065f46] sm:px-6"
                  >
                    Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {previewCertificate && (
        <div
          className="fixed inset-0 z-[80] grid place-items-center bg-black/50 p-4"
          onClick={() => setPreviewCertificate(null)}
        >
          <style>{certificateStyles}</style>
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`${previewCertificate.title} certificate preview`}
            onClick={(event) => event.stopPropagation()}
            className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setPreviewCertificate(null)}
              aria-label="Close certificate preview"
              className="absolute right-3 top-3 z-10 rounded-lg bg-white/90 p-2 text-muted-foreground transition-colors hover:bg-white"
            >
              <X className="h-5 w-5" />
            </button>
            <div
              dangerouslySetInnerHTML={{
                __html: renderCertificateMarkup({
                  template: normalizeCertificateTemplate(previewCertificate.templateId),
                  studentName: previewCertificate.studentName || "Learner",
                  courseName: previewCertificate.title,
                  date: (() => {
                    const issuedDate = new Date(previewCertificate.issuedAt);
                    return Number.isNaN(issuedDate.getTime())
                      ? previewCertificate.date
                      : new Intl.DateTimeFormat(undefined, {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        }).format(issuedDate);
                  })(),
                  year: (() => {
                    const issuedDate = new Date(previewCertificate.issuedAt);
                    return String(
                      Number.isNaN(issuedDate.getTime())
                        ? new Date().getFullYear()
                        : issuedDate.getFullYear(),
                    );
                  })(),
                  verificationQrUrl: getCertificateQrUrl(previewCertificate.id),
                  certificateId: previewCertificate.id,
                  branding: certificateBranding,
                }),
              }}
            />
          </section>
        </div>
      )}
    </div>
  );
}

function StatCard({
  value,
  suffix,
  label,
  icon: Icon,
  accent = false,
}: {
  value: string;
  suffix?: string;
  label: string;
  icon: LucideIcon;
  accent?: boolean;
}) {
  return (
    <article className="flex min-h-[122px] flex-col rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="mb-2 flex items-start justify-between">
        <p className="text-4xl font-semibold leading-none text-foreground">
          {value}
          {suffix && (
            <span className="ml-1 text-lg font-normal text-muted-foreground">{suffix}</span>
          )}
        </p>
        <Icon
          className={`h-6 w-6 ${accent ? "text-[#10b981]" : "text-[#047857] dark:text-emerald-400"}`}
          aria-hidden="true"
        />
      </div>
      <p className="mt-auto text-sm font-medium text-muted-foreground">{label}</p>
    </article>
  );
}
