import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  FileText,
  Layers,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Video,
  Volume2,
  X,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { PageSkeleton } from "@/components/ui/page-skeleton";

export const Route = createFileRoute("/admin/lessons")({
  component: AdminLessons,
});

type LessonType = "Video" | "Audio" | "Text" | "Pdf" | "PPT";

interface Course {
  id: string;
  title: string;
  slug: string;
}

interface CourseModule {
  id: string;
  title: string;
  description?: string;
  position: number;
}

interface Lesson {
  id: string;
  title: string;
  position: number;
  type: LessonType;
  notes?: Record<string, unknown> | null;
  module_id: string;
  content_url?: string | null;
  xp_value: number;
}

interface LessonForm {
  title: string;
  type: LessonType;
  position: string;
  content_url: string;
  notes: string;
  xp_value: string;
}

const EMPTY_FORM: LessonForm = {
  title: "",
  type: "Video",
  position: "",
  content_url: "",
  notes: "",
  xp_value: "10",
};

function getResults<T>(response: { results?: T[] } | T[]): T[] {
  return Array.isArray(response) ? response : (response.results ?? []);
}

function lessonNotesText(notes?: Record<string, unknown> | null) {
  if (!notes) return "";
  if (typeof notes.content === "string") return notes.content;
  return Object.keys(notes).length ? JSON.stringify(notes, null, 2) : "";
}

async function getCourses() {
  const response = await apiRequest<{ results?: Course[] } | Course[]>("/courses/");
  return getResults(response);
}

async function getModules(courseId: string) {
  const response = await apiRequest<{ results?: CourseModule[] } | CourseModule[]>(
    `/courses/${courseId}/modules/`,
  );
  return getResults(response);
}

async function getLessons(moduleId: string) {
  const response = await apiRequest<{ results?: Lesson[] } | Lesson[]>(
    `/modules/${moduleId}/lessons/`,
  );
  return getResults(response);
}

function AdminLessons() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<CourseModule[]>([]);
  const [selectedModuleId, setSelectedModuleId] = useState("");
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [moduleTitle, setModuleTitle] = useState("");
  const [form, setForm] = useState<LessonForm>(EMPTY_FORM);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [lessonFormOpen, setLessonFormOpen] = useState(false);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingContent, setLoadingContent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    setLoadingCourses(true);
    setError(null);
    try {
      const results = await getCourses();
      setCourses(results);
      setSelectedCourse(
        (current) => results.find((course) => course.id === current?.id) ?? results[0] ?? null,
      );
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load courses.");
    } finally {
      setLoadingCourses(false);
    }
  }, []);

  const loadCourseContent = useCallback(async (course: Course, preferredModuleId?: string) => {
    setLoadingContent(true);
    setError(null);
    try {
      const availableModules = await getModules(course.id);
      setModules(availableModules);
      const activeModule =
        availableModules.find((module) => module.id === preferredModuleId) ?? availableModules[0];
      setSelectedModuleId(activeModule?.id ?? "");
      setLessons(activeModule ? await getLessons(activeModule.id) : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load course content.");
      setModules([]);
      setLessons([]);
      setSelectedModuleId("");
    } finally {
      setLoadingContent(false);
    }
  }, []);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (selectedCourse) void loadCourseContent(selectedCourse);
    else {
      setModules([]);
      setLessons([]);
      setSelectedModuleId("");
    }
  }, [selectedCourse, loadCourseContent]);

  const selectModule = async (moduleId: string) => {
    setSelectedModuleId(moduleId);
    setError(null);
    setLoadingContent(true);
    try {
      setLessons(moduleId ? await getLessons(moduleId) : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load lessons.");
      setLessons([]);
    } finally {
      setLoadingContent(false);
    }
  };

  const createModule = async () => {
    if (!selectedCourse || !moduleTitle.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const response = await apiRequest<{ module: CourseModule }>(
        `/courses/${selectedCourse.id}/modules/`,
        {
          method: "POST",
          body: JSON.stringify({ title: moduleTitle.trim(), position: modules.length + 1 }),
        },
      );
      const created = response.module;
      if (!created?.id) throw new Error("The API did not return the created module.");
      setModuleTitle("");
      setNotice("Module created.");
      await loadCourseContent(selectedCourse, created.id);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not create module.");
    } finally {
      setSaving(false);
    }
  };

  const openNewLesson = () => {
    setEditingLesson(null);
    setLessonFormOpen(true);
    setForm({ ...EMPTY_FORM, position: String(lessons.length + 1) });
    setNotice(null);
  };

  const openEditLesson = (lesson: Lesson) => {
    setEditingLesson(lesson);
    setLessonFormOpen(true);
    setForm({
      title: lesson.title,
      type: lesson.type,
      position: String(lesson.position),
      content_url: lesson.content_url ?? "",
      notes: lessonNotesText(lesson.notes),
      xp_value: String(lesson.xp_value ?? 0),
    });
    setNotice(null);
  };

  const saveLesson = async () => {
    if (!selectedModuleId) {
      setError("Create or select a module before adding lessons.");
      return;
    }
    if (!form.title.trim()) {
      setError("Lesson title is required.");
      return;
    }
    const position = Number(form.position);
    if (!Number.isInteger(position) || position < 1) {
      setError("Position must be a positive whole number.");
      return;
    }

    const payload = {
      title: form.title.trim(),
      position,
      type: form.type,
      notes: { content: form.notes.trim() },
      ...(form.content_url.trim() ? { content_url: form.content_url.trim() } : {}),
      xp_value: 0,
    };

    setSaving(true);
    setError(null);
    try {
      if (editingLesson) {
        await apiRequest(`/lessons/${editingLesson.id}/`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice("Lesson updated.");
      } else {
        await apiRequest(`/modules/${selectedModuleId}/lessons/`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setNotice("Lesson created.");
      }
      setEditingLesson(null);
      setLessonFormOpen(false);
      setForm(EMPTY_FORM);
      setLessons(await getLessons(selectedModuleId));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save lesson.");
    } finally {
      setSaving(false);
    }
  };

  const deleteLesson = async (lesson: Lesson) => {
    if (!window.confirm(`Delete "${lesson.title}"?`)) return;
    setError(null);
    try {
      await apiRequest(`/lessons/${lesson.id}/`, { method: "DELETE" });
      setLessons(await getLessons(selectedModuleId));
      setNotice("Lesson deleted.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete lesson.");
    }
  };

  const updateForm = <K extends keyof LessonForm>(key: K, value: LessonForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const activeModule = modules.find((module) => module.id === selectedModuleId) ?? null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-3 pb-20 sm:px-4 md:px-6 lg:px-8">
      <header className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Lessons</h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Organize course content into modules and lessons.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewLesson}
          disabled={!selectedModuleId || loadingContent}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Add lesson
        </button>
      </header>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() =>
              selectedCourse ? loadCourseContent(selectedCourse, selectedModuleId) : loadCourses()
            }
            className="inline-flex items-center gap-2 self-start rounded-lg border border-red-300 px-3 py-1.5 font-medium hover:bg-red-100 dark:border-red-700 dark:hover:bg-red-900/40"
          >
            <RefreshCw className="h-4 w-4" /> Retry
          </button>
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 dark:border-green-800 dark:bg-green-900/20 dark:text-green-300"
        >
          {notice}
        </p>
      )}

      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <label
          htmlFor="course-select"
          className="mb-2 block text-sm font-semibold text-gray-800 dark:text-gray-200"
        >
          Course
        </label>
        {loadingCourses ? (
          <PageSkeleton variant="rows" rows={2} columns={4} />
        ) : courses.length === 0 ? (
          <p className="py-4 text-sm text-gray-500 dark:text-gray-400">
            No published courses are available from the API.
          </p>
        ) : (
          <select
            id="course-select"
            value={selectedCourse?.id ?? ""}
            onChange={(event) =>
              setSelectedCourse(courses.find((course) => course.id === event.target.value) ?? null)
            }
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white sm:max-w-xl"
          >
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
        )}
      </section>

      {selectedCourse && (
        <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="module-select"
                className="mb-2 block text-sm font-semibold text-gray-800 dark:text-gray-200"
              >
                Module
              </label>
              <select
                id="module-select"
                value={selectedModuleId}
                onChange={(event) => void selectModule(event.target.value)}
                disabled={loadingContent || modules.length === 0}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              >
                {modules.length === 0 && <option value="">Create a module to begin</option>}
                {modules.map((module) => (
                  <option key={module.id} value={module.id}>
                    {module.position}. {module.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex w-full gap-2 sm:max-w-md">
              <input
                value={moduleTitle}
                onChange={(event) => setModuleTitle(event.target.value)}
                placeholder="New module title"
                aria-label="New module title"
                className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              />
              <button
                type="button"
                onClick={createModule}
                disabled={saving || !moduleTitle.trim()}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
              >
                {saving ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Layers className="h-4 w-4" />
                )}
                Add module
              </button>
            </div>
          </div>
        </section>
      )}

      {lessonFormOpen && (
        <section className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900 dark:bg-blue-900/10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-gray-900 dark:text-white">
              {editingLesson ? "Edit lesson" : "New lesson"}
            </h2>
            <button
              type="button"
              onClick={() => {
                setLessonFormOpen(false);
                setEditingLesson(null);
              }}
              aria-label="Close lesson editor"
              className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <LessonEditor
            form={form}
            updateForm={updateForm}
            saving={saving}
            onSave={saveLesson}
            onCancel={() => {
              setLessonFormOpen(false);
              setEditingLesson(null);
            }}
          />
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-700">
          <div className="flex min-w-0 items-center gap-2">
            <BookOpen className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            <h2 className="truncate font-semibold text-gray-900 dark:text-white">
              {activeModule?.title ?? "Course lessons"}
            </h2>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600 dark:bg-gray-700 dark:text-gray-300">
              {lessons.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => selectedCourse && loadCourseContent(selectedCourse, selectedModuleId)}
            disabled={loadingContent}
            aria-label="Refresh lessons"
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50 dark:hover:bg-gray-700"
          >
            <RefreshCw className={`h-4 w-4 ${loadingContent ? "animate-spin" : ""}`} />
          </button>
        </div>
        {loadingContent ? (
          <PageSkeleton variant="rows" rows={4} columns={4} />
        ) : modules.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-gray-500 dark:text-gray-400">
            Create a module above to start adding lessons.
          </div>
        ) : lessons.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-gray-500 dark:text-gray-400">
            This module has no lessons yet.
          </div>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {lessons.map((lesson) => (
              <li key={lesson.id} className="flex items-center gap-3 px-4 py-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-300">
                  {lesson.type === "Video" ? (
                    <Video className="h-4 w-4" />
                  ) : lesson.type === "Audio" ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900 dark:text-white">
                    {lesson.position}. {lesson.title}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {lesson.type}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openEditLesson(lesson)}
                  aria-label={`Edit ${lesson.title}`}
                  className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-blue-600 dark:hover:bg-gray-700"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteLesson(lesson)}
                  aria-label={`Delete ${lesson.title}`}
                  className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function LessonEditor({
  form,
  updateForm,
  saving,
  onSave,
  onCancel,
}: {
  form: LessonForm;
  updateForm: <K extends keyof LessonForm>(key: K, value: LessonForm[K]) => void;
  saving: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const fieldClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
          Title
          <input
            value={form.title}
            onChange={(event) => updateForm("title", event.target.value)}
            className={`${fieldClass} mt-1`}
          />
        </label>
        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
          Type
          <select
            value={form.type}
            onChange={(event) => updateForm("type", event.target.value as LessonType)}
            className={`${fieldClass} mt-1`}
          >
            {(["Video", "Audio", "Text", "Pdf", "PPT"] as LessonType[]).map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
          Position
          <input
            type="number"
            min="1"
            step="1"
            value={form.position}
            onChange={(event) => updateForm("position", event.target.value)}
            className={`${fieldClass} mt-1`}
          />
        </label>
      </div>
      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
        Content URL
        <input
          type="url"
          value={form.content_url}
          onChange={(event) => updateForm("content_url", event.target.value)}
          placeholder="https://"
          className={`${fieldClass} mt-1`}
        />
      </label>
      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
        Notes
        <textarea
          value={form.notes}
          onChange={(event) => updateForm("notes", event.target.value)}
          rows={4}
          className={`${fieldClass} mt-1 resize-y`}
        />
      </label>
      <p className="text-xs text-gray-500 dark:text-gray-400">
        Upload files to Supabase Storage first, then paste the resulting URL here.
      </p>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
          Save lesson
        </button>
      </div>
    </div>
  );
}
