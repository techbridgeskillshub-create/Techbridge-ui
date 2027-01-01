import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CircleCheck,
  ClipboardCheck,
  MessageCircle,
  Plus,
  TrendingUp,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CourseThumb } from "@/components/course-thumb";
import { logDashboardTiming } from "../../../api-timing";
import { getPublishedTutorCourses, getTutorAnalytics, type Course } from "@/lib/api";
import { TutorDashboardSkeleton } from "@/components/tutor-page-skeleton";
import { useAuth } from "@/lib/auth";
// import { AdSenseSlot } from "../../../adsense"; Temporarily disabled.

export const Route = createFileRoute("/tutor/dashboard")({
  component: TutorDashboard,
  pendingComponent: TutorDashboardSkeleton,
});

type TutorCourseMetric = {
  courseId: string;
  enrollments: number;
  completed: number;
  averageProgress: number;
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function readMetricNumber(record: Record<string, unknown>, ...keys: string[]): number {
  for (const key of keys) {
    const value = record[key];
    if (value === null || value === undefined || value === "") continue;
    const number = Number(value);
    if (Number.isFinite(number)) return Math.max(0, number);
  }
  return 0;
}

function readCourseMetrics(value: unknown, courses: Course[]): TutorCourseMetric[] {
  const analytics = asRecord(value);
  const records = Array.isArray(analytics.course_metrics) ? analytics.course_metrics : [];
  const courseIds = new Set(courses.map((course) => course.id));

  return records.flatMap((item) => {
    const record = asRecord(item);
    const course = asRecord(record.course);
    const courseId = String(record.course_id ?? record.course_id_id ?? course.id ?? "");
    if (!courseId || !courseIds.has(courseId)) return [];

    return [
      {
        courseId,
        enrollments: readMetricNumber(
          record,
          "enrollment_count",
          "students_enrolled",
          "enrolled_students",
        ),
        completed: readMetricNumber(
          record,
          "completed_count",
          "students_completed",
          "completed_students",
        ),
        averageProgress: Math.min(100, readMetricNumber(record, "average_progress_percent")),
      },
    ];
  });
}

export function TutorDashboard() {
  const { user, isLoading: authLoading } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseMetrics, setCourseMetrics] = useState<TutorCourseMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good Morning" : hour < 18 ? "Good Afternoon" : "Good Evening";
  const publishedCourses = courses.filter((course) => course.status?.toLowerCase() === "published");
  const enrollmentCount = courseMetrics.reduce((total, metric) => total + metric.enrollments, 0);
  const completedCount = courseMetrics.reduce((total, metric) => total + metric.completed, 0);
  const progressMetrics = courseMetrics.filter((metric) => metric.enrollments > 0);
  const averageProgress =
    enrollmentCount > 0
      ? Math.round(
          progressMetrics.reduce(
            (total, metric) => total + metric.averageProgress * metric.enrollments,
            0,
          ) / enrollmentCount,
        )
      : null;
  const metricsByCourse = new Map(courseMetrics.map((metric) => [metric.courseId, metric]));
  const coursesToWatch = publishedCourses
    .map((course) => ({ course, metric: metricsByCourse.get(course.id) }))
    .filter((entry): entry is { course: Course; metric: TutorCourseMetric } =>
      Boolean(entry.metric && entry.metric.enrollments > 0),
    )
    .sort((a, b) => a.metric.averageProgress - b.metric.averageProgress)
    .slice(0, 4);
  const progressChartData = publishedCourses.flatMap((course) => {
    const metric = metricsByCourse.get(course.id);
    if (!metric || metric.enrollments === 0) return [];
    return [
      {
        course: course.title.length > 20 ? `${course.title.slice(0, 18)}…` : course.title,
        averageProgress: metric.averageProgress,
        completionRate: Math.min(100, Math.round((metric.completed / metric.enrollments) * 100)),
      },
    ];
  });
  const stats = [
    {
      value: String(publishedCourses.length),
      label: "Published Courses",
      icon: BookOpen,
      to: "/tutor/courses",
    },
    {
      value: courseMetrics.length ? String(enrollmentCount) : "—",
      label: "Course Enrollments",
      icon: Users,
      to: "/tutor/students",
    },
    {
      value: averageProgress === null ? "—" : `${averageProgress}%`,
      label: "Average Progress",
      icon: TrendingUp,
      to: "/tutor/analytics",
    },
    {
      value: courseMetrics.length ? String(completedCount) : "—",
      label: "Completed Enrollments",
      icon: CircleCheck,
      to: "/tutor/students",
    },
  ];

  useEffect(() => {
    let active = true;
    if (authLoading)
      return () => {
        active = false;
      };
    if (!user?.id) {
      setError("Your tutor profile could not be identified.");
      setLoading(false);
      return () => {
        active = false;
      };
    }
    const startedAt = performance.now();
    Promise.all([getPublishedTutorCourses(user.id), getTutorAnalytics()])
      .then(([items, analytics]) => {
        if (!active) return;
        setCourses(items);
        setCourseMetrics(readCourseMetrics(analytics, items));
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load courses.");
      })
      .finally(() => {
        logDashboardTiming("tutor", "dashboard", startedAt);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user?.id]);

  if (loading) {
    return <TutorDashboardSkeleton />;
  }

  return (
    <div className="tutor-dashboard mx-auto w-full max-w-[1200px] px-1 pb-24 sm:px-2 lg:pb-8">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div>
          <h1 className="text-[1.8rem] font-bold leading-[1.2] text-[#1a4d2e] dark:text-[#a7d8ae] sm:text-[2.375rem]">
            {greeting}, {user?.first_name ?? user?.full_name?.split(" ")[0] ?? "Tutor"}
          </h1>
          <p className="mt-2 text-xs font-semibold leading-[1.4] text-foreground sm:text-base">
            Your teaching at a glance. Manage your courses, support learners, and track your impact.
          </p>
        </div>
        <Link
          to="/tutor/builder"
          className="hidden shrink-0 items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-base font-semibold text-primary-foreground shadow-md transition hover:bg-primary-dark sm:inline-flex"
        >
          <Plus className="h-4 w-4" />
          Create a New Course
        </Link>
      </header>

      <section
        aria-label="Teaching overview"
        className="mb-6 grid grid-cols-2 gap-3 sm:mb-10 sm:grid-cols-4 sm:gap-5"
      >
        {stats.map(({ value, label, icon: Icon, to }) => (
          <Link
            key={label}
            to={to}
            className="group flex min-h-[112px] flex-col justify-between rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.03] dark:border-[#293b30] dark:bg-[#111b16]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-[2rem] font-semibold leading-none tracking-[-1px] text-[#111827] dark:text-white">
                {value}
              </div>
              <Icon className="h-6 w-6 shrink-0 text-[#22c55e]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-xs font-semibold text-[#6b7280] dark:text-[#a6b8aa] sm:text-[0.95rem] sm:font-medium">
              {label}
            </p>
          </Link>
        ))}
      </section>

      {/*
      <AdSenseSlot placement="in-content" className="my-6" />
      */}

      <section
        className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Teaching shortcuts"
      >
        {[
          {
            to: "/tutor/assignments" as const,
            label: "Review assignments",
            detail: "Grade learner submissions",
            icon: ClipboardCheck,
          },
          {
            to: "/tutor/students" as const,
            label: "Support students",
            detail: "Check learner progress",
            icon: Users,
          },
          {
            to: "/tutor/forum" as const,
            label: "Join discussions",
            detail: "Answer course questions",
            icon: MessageCircle,
          },
          {
            to: "/tutor/analytics" as const,
            label: "View analytics",
            detail: "Track course performance",
            icon: BarChart3,
          },
        ].map(({ to, label, detail, icon: Icon }) => (
          <Link
            key={label}
            to={to}
            className="group flex items-center gap-3 rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-sm transition hover:border-primary/40 hover:bg-[#f9fafb] dark:border-[#293b30] dark:bg-[#111b16] dark:hover:bg-[#17251d]"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-foreground">{label}</span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">{detail}</span>
            </span>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary"
              aria-hidden="true"
            />
          </Link>
        ))}
      </section>

      <section className="mb-6 rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-sm dark:border-[#293b30] dark:bg-[#111b16] sm:p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#1a4d2e] dark:text-[#a7d8ae] sm:text-lg">
              Course progress
            </h2>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              See where learners may need more guidance.
            </p>
          </div>
          <Link
            to="/tutor/analytics"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline sm:text-sm"
          >
            Full analytics <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        {progressChartData.length > 0 && (
          <div
            className="mb-5 rounded-lg border border-border p-3 sm:p-4"
            role="img"
            aria-label="Bar chart comparing average learner progress and course completion rates"
          >
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={progressChartData}
                margin={{ top: 8, right: 12, bottom: 30, left: 0 }}
              >
                <CartesianGrid stroke="var(--border)" strokeDasharray="4 4" vertical={false} />
                <XAxis
                  dataKey="course"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  interval={0}
                  angle={-18}
                  textAnchor="end"
                  height={52}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(value: number) => `${value}%`}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                  width={44}
                />
                <Tooltip
                  formatter={(value, name) => [`${Number(value)}%`, String(name)]}
                  cursor={{ fill: "var(--secondary)", opacity: 0.5 }}
                />
                <Legend verticalAlign="top" height={28} />
                <Bar
                  dataKey="averageProgress"
                  name="Average progress"
                  fill="var(--primary)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="completionRate"
                  name="Completed"
                  fill="#60a5fa"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        {coursesToWatch.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {coursesToWatch.map(({ course, metric }) => (
              <Link
                key={course.id}
                to="/tutor/builder"
                search={{ courseId: course.id }}
                className="rounded-lg border border-border p-3 transition hover:border-primary/40 hover:bg-secondary/20"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 truncate text-sm font-medium">{course.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {metric.averageProgress}% avg.
                  </span>
                </div>
                <div
                  className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"
                  role="progressbar"
                  aria-label={`${course.title} average learner progress`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={metric.averageProgress}
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width]"
                    style={{ width: `${metric.averageProgress}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {metric.enrollments} enrollments · {metric.completed} completed
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
            Learner progress will appear here as students enroll in your published courses.
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white dark:border-[#293b30] dark:bg-[#111b16]">
        <div className="flex items-center justify-between gap-3 border-b border-[#e5e7eb] px-4 py-4 dark:border-[#293b30] sm:px-6 sm:py-5">
          <h2 className="text-base font-medium text-[#1a4d2e] dark:text-[#a7d8ae] sm:text-[1.2rem]">
            Published Courses
          </h2>
          <Link
            to="/tutor/analytics"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline sm:text-sm"
          >
            View analytics <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div>
          {loading && (
            <p className="px-4 py-8 text-sm text-muted-foreground sm:px-6">Loading courses...</p>
          )}
          {error && (
            <p
              role="alert"
              className="flex items-center gap-2 px-4 py-8 text-sm text-red-600 sm:px-6"
            >
              <AlertCircle className="h-4 w-4" />
              {error}
            </p>
          )}
          {!loading && !error && courses.length === 0 && (
            <p className="px-4 py-8 text-sm text-muted-foreground sm:px-6">
              No published courses are available yet. Create a course to get started.
            </p>
          )}
          {courses.map((course) => (
            <Link
              key={course.id}
              to="/tutor/builder"
              search={{ courseId: course.id }}
              className="group flex items-center border-b border-[#e5e7eb] px-4 py-4 transition hover:bg-[#f9fafb] last:border-b-0 dark:border-[#293b30] dark:hover:bg-[#17251d] sm:px-6 sm:py-5"
            >
              <div className="mr-3 h-[70px] w-[70px] shrink-0 overflow-hidden rounded-lg bg-[#eee] sm:mr-5 sm:h-[65px] sm:w-[100px]">
                <CourseThumb
                  variant={course.image}
                  color={course.color}
                  title={course.title}
                  thumbnail={course.thumbnail}
                  className="h-full w-full"
                />
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[0.95rem] font-semibold text-[#111827] dark:text-white sm:text-[1.1rem]">
                  {course.title}
                </h3>
                <p className="mt-1 text-xs text-[#6b7280] dark:text-[#a6b8aa] sm:text-[0.9rem]">
                  By {course.instructor}
                </p>
                <p className="mt-1.5 text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                  {metricsByCourse.has(course.id)
                    ? `${metricsByCourse.get(course.id)?.enrollments ?? 0} enrollments · ${Math.round(metricsByCourse.get(course.id)?.averageProgress ?? 0)}% average progress`
                    : "No learner activity yet"}
                </p>
                <span
                  className={
                    course.status?.toLowerCase() === "published"
                      ? "inline-block rounded px-2 py-1 text-[0.65rem] font-semibold tracking-[0.5px] text-[#059669] bg-[#e6f7f0] dark:bg-[#173629] dark:text-[#86efac]"
                      : "inline-block rounded px-2 py-1 text-[0.65rem] font-semibold tracking-[0.5px] text-[#4b5563] bg-[#f3f4f6] dark:bg-[#293b30] dark:text-[#d1d5db]"
                  }
                >
                  {course.status}
                </span>
              </div>

              <ArrowRight className="ml-2 h-4 w-4 shrink-0 text-[#9ca3af] transition group-hover:translate-x-0.5 group-hover:text-[#22c55e] sm:h-[1.2rem] sm:w-[1.2rem] sm:p-0.5" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
