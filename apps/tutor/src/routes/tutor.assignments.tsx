import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { mapWithConcurrency } from "../../../async";
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Layers3,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  createModuleAssignment,
  getAssignmentSubmissionDownloadUrl,
  getAssignmentSubmissions,
  getCourseModules,
  getModuleAssignments,
  getTutorCourses,
  reviewAssignmentSubmission,
  updateAssignment,
  type ApiCourse,
} from "@/lib/api";

export const Route = createFileRoute("/tutor/assignments")({ component: TutorAssignments });

type Submission = {
  id: string;
  user_id: string;
  user_name?: string;
  upload_url: string;
  score: number | null;
  xp_value: number;
  created_at?: string;
};

type ManagedAssignment = {
  id: string;
  title: string;
  instructions: string;
  courseId: string;
  courseTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  moduleId: string;
  lessonId: string;
  totalScore: number | null;
  passMark: number;
  submissions: Submission[];
};

type TutorLesson = { id: string; title: string };
type TutorModule = { id: string; title: string; lessons: TutorLesson[] };
type ModuleRecord = {
  id?: string;
  title?: string;
  lessons?: Array<{ id?: string; title?: string }>;
};
type AssignmentRecord = {
  id?: string;
  title?: string;
  questions?: string;
  total_score?: number | null;
  pass_mark?: number | null;
  lesson_id?: string | null;
};

function AssignmentsSkeleton() {
  return (
    <div
      className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6"
      aria-busy="true"
      aria-label="Loading tutor assignments"
    >
      <header className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24 rounded-lg" />
          <Skeleton className="h-10 w-40 rounded-lg" />
        </div>
      </header>
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="space-y-3 rounded-xl border border-border bg-card p-4">
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
      <Skeleton className="h-10 w-full max-w-md rounded-lg" />
      <div className="space-y-3">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="flex items-center justify-between rounded-xl border border-border bg-card p-5">
            <div className="space-y-2">
              <Skeleton className="h-5 w-56 max-w-full" />
              <Skeleton className="h-4 w-40" />
            </div>
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}

function TutorAssignments() {
  const [assignments, setAssignments] = useState<ManagedAssignment[]>([]);
  const [courses, setCourses] = useState<ApiCourse[]>([]);
  const [modulesByCourse, setModulesByCourse] = useState<Record<string, TutorModule[]>>({});
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [courseId, setCourseId] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [totalScore, setTotalScore] = useState("");
  const [passMark, setPassMark] = useState("50");
  const [scores, setScores] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const courseList = await getTutorCourses();
      const courseModules = await mapWithConcurrency(courseList, 3, async (course) => ({
        course,
        modules: (await getCourseModules(course.id)).map((module: ModuleRecord) => ({
          id: String(module.id),
          title: String(module.title ?? "Module"),
          lessons: (module.lessons ?? [])
            .map((lesson, index) => ({
              id: String(lesson.id ?? ""),
              title: String(lesson.title ?? `Lesson ${index + 1}`),
            }))
            .filter((lesson) => lesson.id),
        })),
      }));
      setCourses(courseList);
      setModulesByCourse(
        Object.fromEntries(courseModules.map(({ course, modules }) => [course.id, modules])),
      );
      const moduleItems = courseModules.flatMap(({ course, modules }) =>
        modules.map((module) => ({ course, module })),
      );
      const groups = await mapWithConcurrency(moduleItems, 3, async ({ course, module }) => ({
        course,
        module,
        assignments: await getModuleAssignments(module.id),
      }));
      const assignmentItems = groups.flatMap(
        ({ course, module, assignments: moduleAssignments }) =>
          moduleAssignments.map((assignment: AssignmentRecord) => ({
            course,
            module,
            assignment,
          })),
      );
      const hydrated = await mapWithConcurrency(
        assignmentItems,
        3,
        async ({ course, module, assignment }) => {
          const id = String(assignment.id ?? "");
          const submissions = (await getAssignmentSubmissions(id)) as Submission[];
          const assignedLessonId = String(
            assignment.lesson_id ?? module.lessons[module.lessons.length - 1]?.id ?? "",
          );
          return {
            id,
            title: String(assignment.title ?? "Assignment"),
            instructions: String(assignment.questions ?? ""),
            courseId: course.id,
            courseTitle: course.title,
            moduleTitle: module.title,
            moduleId: module.id,
            lessonTitle:
              module.lessons.find(
                (lesson: { id: string; title: string }) => lesson.id === assignedLessonId,
              )?.title ?? "",
            lessonId: assignedLessonId,
            totalScore:
              assignment.total_score == null ? null : Number(assignment.total_score),
            passMark:
              assignment.pass_mark == null ? 50 : Number(assignment.pass_mark),
            submissions,
          } satisfies ManagedAssignment;
        },
      );
      setAssignments(hydrated);
      setCourseId((current) => current || courseList[0]?.id || "");
      const firstModule = courseModules[0]?.modules[0];
      setModuleId((current) => current || firstModule?.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load assignments.");
      setAssignments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  const selectedModules = modulesByCourse[courseId] ?? [];
  const selectedLessons = selectedModules.find((module) => module.id === moduleId)?.lessons ?? [];
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return assignments;
    return assignments.filter((assignment) =>
      [
        assignment.title,
        assignment.courseTitle,
        assignment.moduleTitle,
        assignment.lessonTitle,
        assignment.instructions,
      ].some((value) => value.toLowerCase().includes(normalized)),
    );
  }, [assignments, query]);
  const groupedAssignments = useMemo(
    () =>
      courses.flatMap((course) => {
        const modules = (modulesByCourse[course.id] ?? [])
          .map((module) => {
            const moduleAssignments = filtered.filter(
              (assignment) => assignment.moduleId === module.id,
            );
            const lessons = module.lessons.flatMap((lesson) => {
              const lessonAssignments = moduleAssignments.filter(
                (assignment) => assignment.lessonId === lesson.id,
              );
              return lessonAssignments.length
                ? [{ lesson, assignments: lessonAssignments }]
                : [];
            });
            const assignedLessonIds = new Set(module.lessons.map((lesson) => lesson.id));
            const afterLessons = moduleAssignments.filter(
              (assignment) => !assignment.lessonId || !assignedLessonIds.has(assignment.lessonId),
            );
            return { ...module, lessons, afterLessons };
          })
          .filter((module) => module.lessons.length > 0 || module.afterLessons.length > 0);
        return modules.length ? [{ ...course, modules }] : [];
      }),
    [courses, filtered, modulesByCourse],
  );
  const orderedAssignments = useMemo(
    () =>
      groupedAssignments.flatMap((course) =>
        course.modules.flatMap((module) => [
          ...module.lessons.flatMap(({ assignments: lessonAssignments }) => lessonAssignments),
          ...module.afterLessons,
        ]),
      ),
    [groupedAssignments],
  );
  const submissionCount = assignments.reduce(
    (count, assignment) => count + assignment.submissions.length,
    0,
  );
  const pendingCount = assignments.reduce(
    (count, assignment) =>
      count + assignment.submissions.filter((submission) => submission.score == null).length,
    0,
  );

  function openCreateForm() {
    setEditingId(null);
    setLessonId(selectedLessons[selectedLessons.length - 1]?.id ?? "");
    setTitle("");
    setInstructions("");
    setTotalScore("");
    setPassMark("50");
    setShowCreateForm(true);
  }

  function editAssignment(assignment: ManagedAssignment) {
    setEditingId(assignment.id);
    setCourseId(assignment.courseId);
    setModuleId(assignment.moduleId);
    setLessonId(assignment.lessonId);
    setTitle(assignment.title);
    setInstructions(assignment.instructions);
    setTotalScore(assignment.totalScore == null ? "" : String(assignment.totalScore));
    setPassMark(String(assignment.passMark));
    setShowCreateForm(true);
    setError(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingId && (!courseId || !moduleId)) {
      setError("Choose a course and module before creating an assignment.");
      return;
    }
    if (editingId && (!courseId || !moduleId)) {
      setError("Choose a course and module before saving the assignment.");
      return;
    }
    if (
      (!editingId && !totalScore.trim()) ||
      (totalScore.trim() &&
        (!Number.isInteger(Number(totalScore)) || Number(totalScore) < 1))
    ) {
      setError("Enter a positive whole-number maximum score.");
      return;
    }
    if (
      !passMark.trim() ||
      !Number.isInteger(Number(passMark)) ||
      Number(passMark) < 0 ||
      Number(passMark) > 100
    ) {
      setError("Pass mark must be a whole-number percentage from 0 to 100.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const data = {
        title: title.trim(),
        questions: instructions.trim(),
        total_score: totalScore ? Number(totalScore) : null,
        pass_mark: Number(passMark),
        lesson_id: lessonId || null,
      };
      if (editingId) {
        await updateAssignment(editingId, { ...data, module_id: moduleId });
      } else {
        await createModuleAssignment(moduleId, data);
      }
      setTitle("");
      setInstructions("");
      setTotalScore("");
      setPassMark("50");
      setEditingId(null);
      setShowCreateForm(false);
      await loadAssignments();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create assignment.");
    } finally {
      setSaving(false);
    }
  }

  async function openSubmission(submissionId: string) {
    const popup = window.open("about:blank", "_blank");
    if (popup) popup.opener = null;
    setOpeningId(submissionId);
    setError(null);
    try {
      const url = await getAssignmentSubmissionDownloadUrl(submissionId);
      if (popup) popup.location.href = url;
      else setError("Allow pop-ups to open the submitted file.");
    } catch (cause) {
      popup?.close();
      setError(cause instanceof Error ? cause.message : "Could not open the submitted file.");
    } finally {
      setOpeningId(null);
    }
  }

  async function gradeSubmission(assignment: ManagedAssignment, submission: Submission) {
    const scoreText = scores[submission.id] ?? (submission.score == null ? "" : String(submission.score));
    const score = scoreText.trim() ? Number(scoreText) : undefined;
    if (score === undefined) {
      setError("Enter a score before saving this grade.");
      return;
    }
    if (score !== undefined && (!Number.isInteger(score) || score < 0)) {
      setError("Score must be a non-negative whole number.");
      return;
    }
    if (score !== undefined && assignment.totalScore != null && score > assignment.totalScore) {
      setError(`Score cannot exceed ${assignment.totalScore}.`);
      return;
    }
    setGradingId(submission.id);
    setError(null);
    try {
      const response = await reviewAssignmentSubmission(submission.id, {
        score,
      });
      const reviewed = response?.submission ?? response;
      setAssignments((current) =>
        current.map((item) =>
          item.id === assignment.id
            ? {
                ...item,
                submissions: item.submissions.map((entry) =>
                  entry.id === submission.id
                    ? {
                        ...entry,
                        ...reviewed,
                        score:
                          reviewed.score !== undefined
                            ? reviewed.score
                            : (score ?? entry.score),
                        xp_value: reviewed.xp_value ?? entry.xp_value,
                      }
                    : entry,
                ),
              }
            : item,
        ),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this grade.");
    } finally {
      setGradingId(null);
    }
  }

  if (loading) return <AssignmentsSkeleton />;

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-1 pb-24 sm:px-2 lg:pb-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-primary">Teaching workspace</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#1a4d2e] dark:text-[#a7d8ae]">
            Assignments
          </h1>
          <p className="mt-2 text-sm text-[#6b7280] dark:text-[#a6b8aa]">
            Organize coursework by course and lesson, then review and grade learner submissions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadAssignments()}
            className="inline-flex items-center gap-2 rounded-full border border-[#e5e7eb] bg-white px-4 py-2.5 text-sm font-semibold text-[#374151] shadow-sm transition hover:border-primary/40 hover:bg-primary/[0.03] dark:border-[#293b30] dark:bg-[#111b16] dark:text-[#d1d5db]"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-md transition hover:bg-primary-dark"
          >
            <Plus className="h-4 w-4" /> Create assignment
          </button>
        </div>
      </header>

      <section aria-label="Assignment overview" className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Assignments", value: assignments.length, icon: ClipboardCheck, tone: "text-primary" },
          { label: "Learner submissions", value: submissionCount, icon: Users, tone: "text-blue-600 dark:text-blue-400" },
          { label: "Awaiting marks", value: pendingCount, icon: CheckCircle2, tone: "text-amber-600 dark:text-amber-400" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <article
            key={label}
            className="rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-sm dark:border-[#293b30] dark:bg-[#111b16]"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-[#6b7280] dark:text-[#a6b8aa]">{label}</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-[#111827] dark:text-white">
                  {value}
                </p>
              </div>
              <span className={`rounded-xl bg-primary/10 p-3 ${tone}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
          </article>
        ))}
      </section>

      <Dialog
        open={showCreateForm}
        onOpenChange={(open) => {
          setShowCreateForm(open);
          if (!open) setEditingId(null);
        }}
      >
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto rounded-2xl border border-[#e5e7eb] bg-white p-0 shadow-2xl dark:border-[#293b30] dark:bg-[#111b16]">
          <div className="border-b border-[#e5e7eb] bg-primary/[0.04] px-5 py-5 sm:px-7 dark:border-[#293b30] dark:bg-primary/[0.06]">
            <DialogHeader>
              <DialogTitle className="text-xl font-semibold text-[#1a4d2e] dark:text-[#a7d8ae]">
                {editingId ? "Edit assignment" : "Create assignment"}
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm text-[#6b7280] dark:text-[#a6b8aa]">
                Choose where it belongs, set the grading details, and give learners clear instructions.
              </DialogDescription>
            </DialogHeader>
          </div>
        <form onSubmit={(event) => void handleSave(event)} className="space-y-5 px-5 py-5 sm:px-7">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-medium text-gray-700">
              Course
              <select
                value={courseId}
                onChange={(event) => {
                  const nextCourseId = event.currentTarget.value;
                  const nextModule = modulesByCourse[nextCourseId]?.[0];
                  setCourseId(nextCourseId);
                  setModuleId(nextModule?.id ?? "");
                  setLessonId(nextModule?.lessons.at(-1)?.id ?? "");
                }}
                required
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-50 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              >
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>{course.title}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-gray-700">
              Course module
              <select
                value={moduleId}
                onChange={(event) => {
                  const nextModuleId = event.currentTarget.value;
                  const nextModule = selectedModules.find((module) => module.id === nextModuleId);
                  setModuleId(nextModuleId);
                  setLessonId(nextModule?.lessons.at(-1)?.id ?? "");
                }}
                required
                disabled={!selectedModules.length}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-50 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              >
                {selectedModules.map((module) => (
                  <option key={module.id} value={module.id}>{module.title}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-gray-700">
              Lesson
              <select
                value={lessonId}
                onChange={(event) => setLessonId(event.currentTarget.value)}
                disabled={!selectedLessons.length}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-50 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              >
                <option value="">After the last lesson</option>
                {selectedLessons.map((lesson) => (
                  <option key={lesson.id} value={lesson.id}>{lesson.title}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-gray-700">
              Maximum marks
              <input
                type="number"
                min="1"
                step="1"
                value={totalScore}
                onChange={(event) => setTotalScore(event.currentTarget.value)}
                required={!editingId}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Pass mark (%)
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={passMark}
                onChange={(event) => setPassMark(event.currentTarget.value)}
                required
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              />
              <span className="mt-1 block text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                Learners need at least {passMark || 50}% to pass.
              </span>
            </label>
          </div>
          <label className="block text-sm font-medium text-gray-700">
            Assignment title
            <input
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
              required
              maxLength={200}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
            />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Instructions
            <textarea
              value={instructions}
              onChange={(event) => setInstructions(event.currentTarget.value)}
              required
              rows={4}
              className="mt-1.5 w-full rounded-xl border border-[#d1d5db] bg-white px-3 py-2.5 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
            />
          </label>
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t border-[#e5e7eb] pt-4 dark:border-[#293b30]">
            <button
              type="button"
              onClick={() => {
                setShowCreateForm(false);
                setEditingId(null);
              }}
              className="rounded-full border border-[#d1d5db] px-4 py-2.5 text-sm font-semibold text-[#374151] transition hover:bg-[#f9fafb] dark:border-[#293b30] dark:text-[#d1d5db] dark:hover:bg-[#17251d]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || (!editingId && (!courses.length || !selectedModules.length))}
              className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-60"
            >
              {saving ? "Saving..." : editingId ? "Save changes" : "Create assignment"}
            </button>
          </div>
        </form>
        </DialogContent>
      </Dialog>

      <div className="relative rounded-2xl border border-[#e5e7eb] bg-white p-3 shadow-sm dark:border-[#293b30] dark:bg-[#111b16]">
        <Search className="absolute left-6 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search assignments, courses, lessons..."
          className="h-11 w-full rounded-xl border border-[#e5e7eb] bg-[#f9fafb] pl-10 pr-4 text-sm text-[#111827] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
        />
      </div>
      {error && !showCreateForm && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-gray-200 bg-white p-12 text-center">
          <FileText className="mx-auto mb-3 h-12 w-12 text-gray-300" />
          <p className="font-medium text-gray-700">No assignments yet</p>
          <p className="mt-1 text-sm text-gray-400">Create one and choose where it belongs in a course.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orderedAssignments.map((assignment, index) => {
            const expanded = expandedId === assignment.id;
            const previous = orderedAssignments[index - 1];
            return (
              <div key={assignment.id}>
              {(!previous || previous.courseId !== assignment.courseId) && (
                <h3 className="mb-3 mt-5 flex items-center gap-2 text-base font-semibold text-[#1a4d2e] first:mt-0 dark:text-[#a7d8ae]">
                  <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                  {assignment.courseTitle}
                </h3>
              )}
              {(!previous || previous.moduleId !== assignment.moduleId) && (
                <h4 className="mb-2 ml-1 flex items-center gap-2 text-sm font-semibold text-[#4b5563] dark:text-[#c7d4ca]">
                  <Layers3 className="h-4 w-4 text-primary" aria-hidden="true" />
                  {assignment.moduleTitle}
                </h4>
              )}
              {(!previous || previous.lessonId !== assignment.lessonId) && assignment.lessonTitle && (
                <p className="mb-2 ml-7 text-xs font-semibold uppercase tracking-wide text-[#6b7280] dark:text-[#a6b8aa]">
                  {assignment.lessonTitle}
                </p>
              )}
              <article className="mb-3 overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-sm transition hover:border-primary/30 dark:border-[#293b30] dark:bg-[#111b16]">
                <div className="flex flex-wrap items-start justify-between gap-4 p-5">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-[#111827] dark:text-white">{assignment.title}</h3>
                    <p className="mt-1 flex items-center gap-1 text-sm text-[#6b7280] dark:text-[#a6b8aa]">
                      <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      {assignment.moduleTitle}
                      {assignment.lessonTitle && ` · ${assignment.lessonTitle}`}
                    </p>
                    <p className="mt-3 line-clamp-2 whitespace-pre-wrap text-sm text-[#4b5563] dark:text-[#c7d4ca]">{assignment.instructions}</p>
                    <p className="mt-2 text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                      {assignment.totalScore == null ? "Marks not capped" : `${assignment.totalScore} marks`} · {assignment.passMark}% pass mark · {assignment.submissions.length} submissions
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => editAssignment(assignment)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm font-medium text-[#374151] transition hover:bg-[#f9fafb] dark:border-[#293b30] dark:text-[#d1d5db] dark:hover:bg-[#17251d]"
                  >
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : assignment.id)}
                    className="rounded-lg bg-primary/10 px-3 py-2 text-sm font-semibold text-primary transition hover:bg-primary/15"
                  >
                    {expanded ? "Hide submissions" : "Review submissions"}
                  </button>
                </div>
                {expanded && (
                  <div className="space-y-3 border-t border-[#e5e7eb] bg-[#f9fafb] p-4 dark:border-[#293b30] dark:bg-[#0d1711]">
                    {assignment.submissions.length === 0 ? (
                      <p className="py-4 text-center text-sm text-[#6b7280] dark:text-[#a6b8aa]">No learner submissions yet.</p>
                    ) : assignment.submissions.map((submission) => (
                      <div key={submission.id} className="grid gap-3 rounded-xl border border-[#e5e7eb] bg-white p-4 dark:border-[#293b30] dark:bg-[#111b16] sm:grid-cols-[1fr_auto]">
                        <div>
                          <p className="font-medium text-[#111827] dark:text-white">{submission.user_name ?? "Learner"}</p>
                          <p className="mt-1 text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                            Submitted {submission.created_at ? new Date(submission.created_at).toLocaleString() : ""}
                            {submission.score == null ? " · Awaiting marks" : ` · Marked ${submission.score}${assignment.totalScore == null ? "" : ` / ${assignment.totalScore}`}`}
                          </p>
                          <div className="mt-3 flex flex-wrap items-end gap-2">
                            <label className="text-xs font-medium text-[#4b5563] dark:text-[#c7d4ca]">
                              Score
                              <input
                                type="number"
                                min="0"
                                max={assignment.totalScore ?? undefined}
                                step="1"
                                value={scores[submission.id] ?? (submission.score == null ? "" : String(submission.score))}
                                onChange={(event) => {
                                  const value = event.currentTarget.value;
                                  setScores((current) => ({ ...current, [submission.id]: value }));
                                }}
                                className="mt-1 block w-28 rounded-lg border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
                              />
                            </label>
                            <span className="pb-2 text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                              Admin-configured XP: {submission.xp_value ?? 0}
                            </span>
                            <button
                              type="button"
                              disabled={gradingId === submission.id}
                              onClick={() => void gradeSubmission(assignment, submission)}
                              className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
                            >
                              {gradingId === submission.id ? "Saving..." : "Save marks"}
                            </button>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={openingId === submission.id}
                          onClick={() => void openSubmission(submission.id)}
                          className="inline-flex h-fit items-center gap-2 rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm font-medium text-[#374151] transition hover:bg-[#f9fafb] disabled:opacity-60 dark:border-[#293b30] dark:text-[#d1d5db] dark:hover:bg-[#17251d]"
                        >
                          <Download className="h-4 w-4" />
                          {openingId === submission.id ? "Opening..." : "Open file"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </article>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default TutorAssignments;
