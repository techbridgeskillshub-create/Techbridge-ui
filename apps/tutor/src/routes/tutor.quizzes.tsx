import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { mapWithConcurrency } from "../../../async";
import {
  BookOpen,
  CheckCircle,
  ClipboardList,
  Clock,
  HelpCircle,
  Layers3,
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
  createTutorQuiz,
  createTutorQuizQuestion,
  deleteTutorQuiz,
  getCourseModules,
  getQuizAttempts,
  getTutorCourses,
  getTutorLessonQuizzes,
  getTutorQuizQuestions,
  setTutorQuizQuestionOptions,
  type ApiCourse,
} from "@/lib/api";

export const Route = createFileRoute("/tutor/quizzes")({ component: TutorQuizzes });

type QuizAttempt = {
  id: string;
  user_id: string;
  user_name?: string;
  score: number;
  total_qns: number;
  is_passed: boolean;
  taken_at?: string;
};

type TutorQuiz = {
  id: string;
  courseId: string;
  moduleId: string;
  lessonId: string;
  title: string;
  objectives: string;
  courseTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  durationMinutes: number;
  questionCount: number;
  attempts: QuizAttempt[];
};

type TutorLesson = { id: string; title: string };
type TutorModule = { id: string; title: string; lessons: TutorLesson[] };
type ModuleRecord = {
  id?: string;
  title?: string;
  lessons?: Array<{ id?: string; title?: string }>;
};
type DraftQuestion = { question: string; answers: string[]; correctIndex: number };

function emptyQuestion(): DraftQuestion {
  return { question: "", answers: ["", "", "", ""], correctIndex: 0 };
}

function QuizzesSkeleton() {
  return (
    <div
      className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6"
      aria-busy="true"
      aria-label="Loading tutor quizzes"
    >
      <header className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-24 rounded-lg" />
          <Skeleton className="h-10 w-32 rounded-lg" />
        </div>
      </header>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="space-y-3 rounded-xl border border-border bg-card p-4">
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-border bg-card p-5">
          <Skeleton className="h-5 w-32" />
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="space-y-2 rounded-lg border border-border p-4">
              <Skeleton className="h-5 w-52 max-w-full" />
              <Skeleton className="h-4 w-36" />
            </div>
          ))}
        </section>
        <section className="space-y-3 rounded-xl border border-border bg-card p-5">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-32 w-full rounded-lg" />
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-10 w-full rounded-lg" />
          ))}
        </section>
      </div>
    </div>
  );
}

function TutorQuizzes() {
  const [quizzes, setQuizzes] = useState<TutorQuiz[]>([]);
  const [courses, setCourses] = useState<ApiCourse[]>([]);
  const [modulesByCourse, setModulesByCourse] = useState<Record<string, TutorModule[]>>({});
  const [courseId, setCourseId] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [title, setTitle] = useState("");
  const [objectives, setObjectives] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("10");
  const [xpValue, setXpValue] = useState("0");
  const [draftQuestions, setDraftQuestions] = useState<DraftQuestion[]>([emptyQuestion()]);
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const courseList = await getTutorCourses();
      const courseModules = await mapWithConcurrency(courseList, 3, async (course) => ({
        course,
        modules: (await getCourseModules(course.id)).map((module: ModuleRecord) => ({
          id: String(module.id),
          title: String(module.title ?? "Module"),
          lessons: (module.lessons ?? []).map((lesson) => ({
            id: String(lesson.id),
            title: String(lesson.title ?? "Lesson"),
          })),
        })),
      }));
      setCourses(courseList);
      setModulesByCourse(
        Object.fromEntries(courseModules.map(({ course, modules }) => [course.id, modules])),
      );
      const lessons = courseModules.flatMap(({ course, modules }) =>
        modules.flatMap((module) =>
          module.lessons.map((lesson) => ({ course, module, lesson })),
        ),
      );
      const lessonQuizGroups = await mapWithConcurrency(
        lessons,
        3,
        async ({ course, module, lesson }) => {
          const lessonQuizzes = await getTutorLessonQuizzes(lesson.id);
          return lessonQuizzes.map((quiz) => ({ course, module, lesson, quiz }));
        },
      );
      const quizItems = lessonQuizGroups.flat();
      const quizzes = await mapWithConcurrency(
        quizItems,
        3,
        async ({ course, module, lesson, quiz }) => {
          const [questions, attempts] = await Promise.all([
            getTutorQuizQuestions(quiz.id),
            getQuizAttempts(quiz.id),
          ]);
          return {
            id: quiz.id,
            courseId: course.id,
            moduleId: module.id,
            lessonId: lesson.id,
            title: quiz.title,
            objectives: quiz.objectives,
            courseTitle: course.title,
            moduleTitle: module.title,
            lessonTitle: lesson.title,
            durationMinutes: quiz.durationMinutes,
            questionCount: questions.length,
            attempts: attempts as QuizAttempt[],
          } satisfies TutorQuiz;
        },
      );
      setQuizzes(quizzes);
      setCourseId((current) => current || courseList[0]?.id || "");
      const firstModule = courseModules[0]?.modules[0];
      setModuleId((current) => current || firstModule?.id || "");
      setLessonId((current) => current || firstModule?.lessons[0]?.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load quizzes.");
      setQuizzes([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  const selectedModules = modulesByCourse[courseId] ?? [];
  const selectedModule = selectedModules.find((module) => module.id === moduleId);
  const selectedLessons = selectedModule?.lessons ?? [];
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return quizzes.filter(
      (quiz) =>
        !normalized ||
        `${quiz.title} ${quiz.courseTitle} ${quiz.moduleTitle} ${quiz.lessonTitle}`
          .toLowerCase()
          .includes(normalized),
    );
  }, [quizzes, query]);
  const orderedQuizzes = useMemo(
    () =>
      courses.flatMap((course) =>
        (modulesByCourse[course.id] ?? []).flatMap((module) =>
          module.lessons.flatMap((lesson) =>
            filtered.filter(
              (quiz) =>
                quiz.courseId === course.id &&
                quiz.moduleId === module.id &&
                quiz.lessonId === lesson.id,
            ),
          ),
        ),
      ),
    [courses, filtered, modulesByCourse],
  );
  const attempts = quizzes.reduce((count, quiz) => count + quiz.attempts.length, 0);
  const scoredAttempts = quizzes.flatMap((quiz) =>
    quiz.attempts
      .filter((attempt) => Number(attempt.total_qns) > 0)
      .map((attempt) => (Number(attempt.score) / Number(attempt.total_qns)) * 100),
  );
  const averageScore = scoredAttempts.length
    ? Math.round(scoredAttempts.reduce((sum, score) => sum + score, 0) / scoredAttempts.length)
    : null;

  function updateQuestion(index: number, patch: Partial<DraftQuestion>) {
    setDraftQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...patch } : question,
      ),
    );
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const questions = draftQuestions.map((question) => ({
      question: question.question.trim(),
      answers: question.answers.map((answer) => answer.trim()).filter(Boolean),
      correctAnswer: question.answers[question.correctIndex]?.trim() ?? "",
    }));
    if (!lessonId) {
      setError("Choose where this quiz should appear in the course.");
      return;
    }
    if (
      questions.some(
        (question) =>
          !question.question ||
          question.answers.length < 2 ||
          !question.correctAnswer ||
          !question.answers.includes(question.correctAnswer),
      )
    ) {
      setError("Each question needs a prompt, at least two choices, and a selected correct answer.");
      return;
    }
    setSaving(true);
    setError(null);
    let quizId = "";
    try {
      const response = await createTutorQuiz(lessonId, {
        title: title.trim(),
        objectives: objectives.trim(),
        duration_minutes: Number(durationMinutes),
        xp_value: Number(xpValue),
      });
      const quiz = response?.quiz ?? response;
      quizId = String(quiz?.id ?? "");
      if (!quizId) throw new Error("The API did not return the created quiz.");
      try {
        for (const [index, question] of questions.entries()) {
          const questionResponse = await createTutorQuizQuestion(quizId, {
            question: question.question,
            question_no: index + 1,
          });
          const createdQuestion = questionResponse?.question ?? questionResponse;
          const questionId = String(createdQuestion?.id ?? "");
          if (!questionId) throw new Error(`The API did not create question ${index + 1}.`);
          await setTutorQuizQuestionOptions(questionId, {
            answers: question.answers,
            correct_answer: question.correctAnswer,
          });
        }
      } catch (cause) {
        try {
          await deleteTutorQuiz(quizId);
        } catch (cleanupCause) {
          throw new Error(
            `${cause instanceof Error ? cause.message : "Quiz setup failed."} The incomplete quiz could not be removed: ${cleanupCause instanceof Error ? cleanupCause.message : String(cleanupCause)}`,
          );
        }
        throw cause;
      }
      setTitle("");
      setObjectives("");
      setDurationMinutes("10");
      setXpValue("0");
      setDraftQuestions([emptyQuestion()]);
      setShowCreateForm(false);
      await loadQuizzes();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create quiz.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <QuizzesSkeleton />;

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-1 pb-24 sm:px-2 lg:pb-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-primary">Teaching workspace</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#1a4d2e] dark:text-[#a7d8ae]">
            Quizzes
          </h1>
          <p className="mt-2 text-sm text-[#6b7280] dark:text-[#a6b8aa]">
            Build lesson-level assessments and follow learner results across your courses.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadQuizzes()}
            className="inline-flex items-center gap-2 rounded-full border border-[#e5e7eb] bg-white px-4 py-2.5 text-sm font-semibold text-[#374151] shadow-sm transition hover:border-primary/40 hover:bg-primary/[0.03] dark:border-[#293b30] dark:bg-[#111b16] dark:text-[#d1d5db]"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm((open) => !open)}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-md transition hover:bg-primary-dark"
          >
            <Plus className="h-4 w-4" /> Create quiz
          </button>
        </div>
      </header>

      <section aria-label="Quiz overview" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Quizzes", value: quizzes.length, icon: HelpCircle, tone: "text-primary" },
          { label: "Learner attempts", value: attempts, icon: Users, tone: "text-blue-600 dark:text-blue-400" },
          { label: "Questions", value: quizzes.reduce((count, quiz) => count + quiz.questionCount, 0), icon: ClipboardList, tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Average result", value: averageScore == null ? "—" : `${averageScore}%`, icon: CheckCircle, tone: "text-amber-600 dark:text-amber-400" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <article key={label} className="rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-sm dark:border-[#293b30] dark:bg-[#111b16]">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-[#6b7280] dark:text-[#a6b8aa]">{label}</p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-[#111827] dark:text-white">{value}</p>
              </div>
              <span className={`rounded-xl bg-primary/10 p-3 ${tone}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>
          </article>
        ))}
      </section>

      <Dialog open={showCreateForm} onOpenChange={setShowCreateForm}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto rounded-2xl border border-[#e5e7eb] bg-white p-0 shadow-2xl dark:border-[#293b30] dark:bg-[#111b16]">
          <div className="border-b border-[#e5e7eb] bg-primary/[0.04] px-5 py-5 sm:px-7 dark:border-[#293b30] dark:bg-primary/[0.06]">
            <DialogHeader>
              <DialogTitle className="text-xl font-semibold text-[#1a4d2e] dark:text-[#a7d8ae]">
                Create timed quiz
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm text-[#6b7280] dark:text-[#a6b8aa]">
                Choose a lesson, configure the time limit, and build the quiz questions.
              </DialogDescription>
            </DialogHeader>
          </div>
        <form onSubmit={(event) => void handleCreate(event)} className="space-y-5 px-5 py-5 sm:px-7">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-medium text-[#374151] dark:text-[#d1d5db]">
              Course
              <select
                value={courseId}
                onChange={(event) => {
                  const nextCourseId = event.currentTarget.value;
                  const nextModules = modulesByCourse[nextCourseId] ?? [];
                  setCourseId(nextCourseId);
                  setModuleId(nextModules[0]?.id ?? "");
                  setLessonId(nextModules[0]?.lessons[0]?.id ?? "");
                }}
                required
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              >
                {courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-[#374151] dark:text-[#d1d5db]">
              Module
              <select
                value={moduleId}
                onChange={(event) => {
                  const nextModuleId = event.currentTarget.value;
                  const nextModule = selectedModules.find((module) => module.id === nextModuleId);
                  setModuleId(nextModuleId);
                  setLessonId(nextModule?.lessons[0]?.id ?? "");
                }}
                required
                disabled={!selectedModules.length}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-50 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              >
                {selectedModules.map((module) => <option key={module.id} value={module.id}>{module.title}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-[#374151] dark:text-[#d1d5db]">
              Add after lesson
              <select
                value={lessonId}
                onChange={(event) => setLessonId(event.currentTarget.value)}
                required
                disabled={!selectedLessons.length}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-50 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              >
                {selectedLessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}
              </select>
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-medium text-[#374151] dark:text-[#d1d5db] sm:col-span-1">
              Quiz title
              <input
                value={title}
                onChange={(event) => setTitle(event.currentTarget.value)}
                required
                maxLength={200}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              />
            </label>
            <label className="text-sm font-medium text-[#374151] dark:text-[#d1d5db]">
              Time limit (minutes)
              <input
                type="number"
                min="1"
                max="240"
                step="1"
                value={durationMinutes}
                onChange={(event) => setDurationMinutes(event.currentTarget.value)}
                required
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              />
            </label>
            <label className="text-sm font-medium text-[#374151] dark:text-[#d1d5db]">
              XP reward on pass
              <input
                type="number"
                min="0"
                step="1"
                value={xpValue}
                onChange={(event) => setXpValue(event.currentTarget.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
              />
            </label>
          </div>
          <label className="block text-sm font-medium text-[#374151] dark:text-[#d1d5db]">
            Objectives / instructions (optional)
            <textarea
              value={objectives}
              onChange={(event) => setObjectives(event.currentTarget.value)}
              rows={2}
              className="mt-1.5 w-full rounded-xl border border-[#d1d5db] bg-white px-3 py-2.5 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#0d1711] dark:text-white"
            />
          </label>

          <div className="space-y-4">
            {draftQuestions.map((question, questionIndex) => (
              <section key={questionIndex} className="space-y-3 rounded-xl border border-[#e5e7eb] bg-[#f9fafb] p-4 dark:border-[#293b30] dark:bg-[#0d1711]">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="font-semibold text-[#374151] dark:text-[#d1d5db]">Question {questionIndex + 1}</h4>
                  {draftQuestions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDraftQuestions((current) => current.filter((_, index) => index !== questionIndex))}
                      className="text-xs font-medium text-red-600 hover:text-red-700"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <input
                  value={question.question}
                  onChange={(event) => updateQuestion(questionIndex, { question: event.currentTarget.value })}
                  placeholder="Question prompt"
                  required
                  className="h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  {question.answers.map((answer, answerIndex) => (
                    <label key={answerIndex} className="flex items-center gap-2 text-sm">
                      <input
                        type="radio"
                        name={`correct-${questionIndex}`}
                        checked={question.correctIndex === answerIndex}
                        onChange={() => updateQuestion(questionIndex, { correctIndex: answerIndex })}
                        aria-label={`Set choice ${answerIndex + 1} as correct`}
                        className="accent-emerald-600"
                      />
                      <input
                        value={answer}
                        onChange={(event) => {
                          const answers = [...question.answers];
                          answers[answerIndex] = event.currentTarget.value;
                          updateQuestion(questionIndex, { answers });
                        }}
                        placeholder={`Choice ${answerIndex + 1}`}
                        required={answerIndex < 2}
                        className="h-11 w-full rounded-xl border border-[#d1d5db] bg-white px-3 text-sm text-[#111827] outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                      />
                    </label>
                  ))}
                </div>
                <p className="text-xs text-[#6b7280] dark:text-[#a6b8aa]">Select the radio button beside the correct choice.</p>
              </section>
            ))}
            <button
              type="button"
              onClick={() => setDraftQuestions((current) => [...current, emptyQuestion()])}
              className="inline-flex items-center gap-2 rounded-full border border-[#d1d5db] px-4 py-2 text-sm font-semibold text-[#374151] transition hover:bg-white dark:border-[#293b30] dark:text-[#d1d5db] dark:hover:bg-[#17251d]"
            >
              <Plus className="h-4 w-4" /> Add question
            </button>
          </div>
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t border-[#e5e7eb] pt-4 dark:border-[#293b30]">
            <button type="button" onClick={() => setShowCreateForm(false)} className="rounded-full border border-[#d1d5db] px-4 py-2.5 text-sm font-semibold text-[#374151] transition hover:bg-[#f9fafb] dark:border-[#293b30] dark:text-[#d1d5db] dark:hover:bg-[#17251d]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !courses.length || !selectedLessons.length}
              className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-60"
            >
              {saving ? "Creating quiz..." : "Create quiz"}
            </button>
          </div>
        </form>
        </DialogContent>
      </Dialog>

      {error && !showCreateForm && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#111827] dark:text-white">Course quizzes</h2>
            <p className="mt-1 text-sm text-[#6b7280] dark:text-[#a6b8aa]">
              {orderedQuizzes.length} {orderedQuizzes.length === 1 ? "quiz" : "quizzes"} organized by course and lesson
            </p>
          </div>
          <label className="relative block w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]" aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search quizzes, courses, lessons..."
              className="h-11 w-full rounded-xl border border-[#e5e7eb] bg-white pl-10 pr-4 text-sm text-[#111827] outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
            />
          </label>
        </div>
        {orderedQuizzes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#d1d5db] bg-white px-6 py-14 text-center dark:border-[#293b30] dark:bg-[#111b16]">
            <HelpCircle className="mx-auto mb-3 h-10 w-10 text-[#9ca3af]" aria-hidden="true" />
            <p className="font-semibold text-[#374151] dark:text-[#d1d5db]">
              {query ? "No quizzes match your search" : "No quizzes yet"}
            </p>
            <p className="mt-1 text-sm text-[#6b7280] dark:text-[#a6b8aa]">
              {query ? "Try another search term." : "Create a timed quiz for a course lesson."}
            </p>
          </div>
      ) : (
          <div className="space-y-3">
          {orderedQuizzes.map((quiz, index) => {
            const expanded = expandedId === quiz.id;
            const previous = orderedQuizzes[index - 1];
            return (
              <div key={quiz.id}>
              {(!previous || previous.courseId !== quiz.courseId) && (
                <h3 className="mb-3 mt-5 flex items-center gap-2 text-base font-semibold text-[#1a4d2e] first:mt-0 dark:text-[#a7d8ae]">
                  <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                  {quiz.courseTitle}
                </h3>
              )}
              {(!previous || previous.moduleId !== quiz.moduleId) && (
                <h4 className="mb-2 ml-1 flex items-center gap-2 text-sm font-semibold text-[#4b5563] dark:text-[#c7d4ca]">
                  <Layers3 className="h-4 w-4 text-primary" aria-hidden="true" />
                  {quiz.moduleTitle}
                </h4>
              )}
              {(!previous || previous.lessonId !== quiz.lessonId) && (
                <p className="mb-2 ml-7 text-xs font-semibold uppercase tracking-wide text-[#6b7280] dark:text-[#a6b8aa]">
                  {quiz.lessonTitle}
                </p>
              )}
              <article className="mb-3 overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-sm transition hover:border-primary/30 dark:border-[#293b30] dark:bg-[#111b16]">
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : quiz.id)}
                  className="flex w-full items-center justify-between gap-4 p-4 text-left transition hover:bg-[#f9fafb] dark:hover:bg-[#17251d]"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="rounded-xl bg-primary/10 p-2.5 text-primary"><HelpCircle className="h-5 w-5" aria-hidden="true" /></div>
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold text-[#111827] dark:text-white">{quiz.title}</h3>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-[#6b7280] dark:text-[#a6b8aa]">
                        <HelpCircle className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        {quiz.questionCount} questions · {quiz.durationMinutes} minutes · {quiz.attempts.length} attempts
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary">
                    {expanded ? "Hide results" : "View results"}
                  </span>
                </button>
                {expanded && (
                  <div className="space-y-3 border-t border-[#e5e7eb] bg-[#f9fafb] p-4 dark:border-[#293b30] dark:bg-[#0d1711]">
                    {quiz.objectives && (
                      <p className="text-sm text-[#4b5563] dark:text-[#c7d4ca]">{quiz.objectives}</p>
                    )}
                    {quiz.attempts.length === 0 ? (
                      <p className="py-3 text-center text-sm text-[#6b7280] dark:text-[#a6b8aa]">No learner attempts yet.</p>
                    ) : quiz.attempts.map((attempt) => {
                      const total = Number(attempt.total_qns);
                      const score = Number(attempt.score);
                      const percent = total > 0 ? Math.round((score / total) * 100) : 0;
                      return (
                        <div key={attempt.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5e7eb] bg-white p-4 dark:border-[#293b30] dark:bg-[#111b16]">
                          <div>
                            <p className="font-medium text-[#111827] dark:text-white">{attempt.user_name ?? "Learner"}</p>
                            <p className="mt-1 flex items-center gap-2 text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                              <Clock className="h-3.5 w-3.5" />
                              {attempt.taken_at ? new Date(attempt.taken_at).toLocaleString() : "Attempt"}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 text-sm">
                            <span className="font-semibold text-[#111827] dark:text-white">{score}/{total} ({percent}%)</span>
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${attempt.is_passed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                              <CheckCircle className="h-3.5 w-3.5" /> {attempt.is_passed ? "Passed" : "Not passed"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
              </div>
            );
          })}
        </div>
      )}
      </section>
    </div>
  );
}

export default TutorQuizzes;
