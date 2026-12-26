import { Check, ChevronRight, GripVertical, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  createCourse,
  createTutorLesson,
  createTutorModule,
  deleteTutorLesson,
  deleteTutorModule,
  getCourse,
  getCourseCategories,
  patchCourse,
  resolveTutorMedia,
  uploadCourseThumbnail,
  updateTutorLesson,
  updateTutorModule,
  type CourseCategory,
  type CourseWritePayload,
  type WeeklyPlanWeek,
} from "../lib/api";
import { TutorPageSkeleton } from "./tutor-page-skeleton";
import {
  certificateStyles,
  normalizeCertificateTemplate,
  renderCertificateMarkup,
  type CertificateTemplateId,
} from "../../../student/src/lib/certificate-designs";

export type CourseBuilderApi = {
  createCourse: typeof createCourse;
  createTutorLesson: typeof createTutorLesson;
  createTutorModule: typeof createTutorModule;
  deleteTutorLesson: typeof deleteTutorLesson;
  deleteTutorModule: typeof deleteTutorModule;
  getCourse: typeof getCourse;
  getCourseCategories: typeof getCourseCategories;
  getCourseModules: (courseId: string) => Promise<CourseBuilderModuleRecord[]>;
  patchCourse: typeof patchCourse;
  resolveTutorMedia: typeof resolveTutorMedia;
  uploadCourseThumbnail: typeof uploadCourseThumbnail;
  updateTutorLesson: typeof updateTutorLesson;
  updateTutorModule: typeof updateTutorModule;
};

type CourseBuilderLessonRecord = {
  id?: unknown;
  title?: unknown;
  type?: unknown;
  contentUrl?: unknown;
  notesText?: unknown;
  xpReward?: unknown;
};

type CourseBuilderModuleRecord = {
  id?: unknown;
  title?: unknown;
  description?: unknown;
  lessons?: CourseBuilderLessonRecord[] | null;
};

const steps = ["Details", "Outcomes & Requirements", "Curriculum", "Weekly Plan", "Preview"];
const courseLevels = ["General", "Fundamental", "Intermediate", "Advanced"] as const;
const courseStatuses = ["Draft", "Published", "Cancelled"] as const;
const courseCurrencies = [
  { code: "UGX", label: "UGX - Ugandan shilling" },
  // { code: "USD", label: "USD - US dollar" },
  // { code: "GHS", label: "GHS - Ghanaian cedi" },
  // { code: "KES", label: "KES - Kenyan shilling" },
  // { code: "TZS", label: "TZS - Tanzanian shilling" },
  // { code: "RWF", label: "RWF - Rwandan franc" },
  // { code: "BIF", label: "BIF - Burundian franc" },
  // { code: "ETB", label: "ETB - Ethiopian birr" },
  // { code: "NGN", label: "NGN - Nigerian naira" },
  // { code: "ZAR", label: "ZAR - South African rand" },
] as const;

type BuilderCourse = {
  title: string;
  summary: string;
  description: string;
  categoryId: string;
  thumbnailUrl: string;
  level: CourseWritePayload["level"];
  status: NonNullable<CourseWritePayload["status"]>;
  outcomes: string[];
  requirements: string[];
  price: string;
  currency: string;
  certificateEnabled: boolean;
  certificateTemplateId: CertificateTemplateId;
  timeframeDays: string;
  weeklyPlan: WeeklyPlanWeek[];
};

type CurriculumLesson = {
  clientId: string;
  id?: string;
  title: string;
  type: "Video" | "Audio" | "Text" | "Pdf" | "PPT";
  contentUrl: string;
  notesText: string;
  xpReward: number;
  open: boolean;
};

type CurriculumModule = {
  clientId: string;
  id?: string;
  title: string;
  description: string;
  lessons: CurriculumLesson[];
  open: boolean;
};

function isCurriculumLessonType(value: unknown): value is CurriculumLesson["type"] {
  return (
    value === "Video" || value === "Audio" || value === "Text" || value === "Pdf" || value === "PPT"
  );
}

const emptyCourse: BuilderCourse = {
  title: "",
  summary: "",
  description: "",
  categoryId: "",
  thumbnailUrl: "",
  level: "Fundamental",
  status: "Draft",
  outcomes: [],
  requirements: [],
  price: "0",
  currency: "",
  certificateEnabled: false,
  certificateTemplateId: "techbridge-achievement",
  timeframeDays: "30",
  weeklyPlan: [],
};

function courseDetailsSnapshot(course: BuilderCourse): string {
  return JSON.stringify({
    title: course.title.trim(),
    summary: course.summary.trim(),
    description: course.description.trim(),
    categoryId: course.categoryId,
    thumbnailUrl: course.thumbnailUrl.trim(),
    level: course.level,
    price: course.price,
    currency: course.currency.trim(),
    certificateEnabled: course.certificateEnabled,
    certificateTemplateId: course.certificateTemplateId,
    timeframeDays: course.timeframeDays,
  });
}

function curriculumSnapshot(modules: CurriculumModule[]): string {
  return JSON.stringify(
    modules.map((module) => ({
      title: module.title.trim(),
      description: module.description.trim(),
      lessons: module.lessons.map((lesson) => ({
        title: lesson.title.trim(),
        type: lesson.type,
        contentUrl: lesson.contentUrl.trim(),
        notesText: lesson.notesText.trim(),
        xpReward: lesson.xpReward,
      })),
    })),
  );
}

function normalizeWeeklyPlan(value: unknown): WeeklyPlanWeek[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((week, index) => {
    if (typeof week !== "object" || week === null) return [];
    const record = week as Record<string, unknown>;
    const tasks = Array.isArray(record.tasks)
      ? record.tasks.flatMap((task) => {
          if (typeof task !== "object" || task === null) return [];
          const item = task as Record<string, unknown>;
          if (typeof item.title !== "string" || !item.title.trim()) return [];
          return [
            {
              id: typeof item.id === "string" ? item.id : crypto.randomUUID(),
              title: item.title,
              ...(typeof item.module_id === "string" ? { module_id: item.module_id } : {}),
              ...(typeof item.lesson_id === "string" ? { lesson_id: item.lesson_id } : {}),
            },
          ];
        })
      : [];
    return [
      {
        week_number: index + 1,
        title: typeof record.title === "string" ? record.title : `Week ${index + 1}`,
        focus: typeof record.focus === "string" ? record.focus : "",
        tasks,
      },
    ];
  });
}

function normalizeTextItems(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function StringListEditor({
  title,
  itemLabel,
  items,
  onChange,
}: {
  title: string;
  itemLabel: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  const [newItem, setNewItem] = useState("");

  function addItem() {
    const item = newItem.trim();
    if (!item) return;
    onChange([...items, item]);
    setNewItem("");
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-[#1f2937] dark:text-white">{title}</h2>
        <p className="mt-1 text-sm text-[#6b7280] dark:text-[#a6b8aa]">Add one item at a time.</p>
      </div>
      {items.length > 0 ? (
        <ol className="space-y-2">
          {items.map((item, index) => (
            <li
              key={`${index}-${item}`}
              className="flex items-center gap-3 rounded-lg border border-[#e5e7eb] p-3 dark:border-[#293b30]"
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-[#e6f7f0] text-xs font-semibold text-[#059669]">
                {index + 1}
              </span>
              <input
                aria-label={`${itemLabel} ${index + 1}`}
                value={item}
                onChange={(event) =>
                  onChange(
                    items.map((entry, itemIndex) =>
                      itemIndex === index ? event.target.value : entry,
                    ),
                  )
                }
                className="min-w-0 flex-1 border-0 bg-transparent text-sm text-[#1f2937] outline-none dark:text-white"
              />
              <button
                type="button"
                aria-label={`Remove ${itemLabel.toLowerCase()} ${index + 1}`}
                onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}
                className="shrink-0 text-[#9ca3af] transition hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rounded-lg border border-dashed border-[#e5e7eb] px-4 py-6 text-center text-sm text-[#6b7280] dark:border-[#293b30] dark:text-[#a6b8aa]">
          No {itemLabel.toLowerCase()} added yet.
        </p>
      )}
      <div className="flex gap-2">
        <input
          value={newItem}
          onChange={(event) => setNewItem(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addItem();
            }
          }}
          placeholder={`Add ${itemLabel.toLowerCase()}`}
          className="min-w-0 flex-1 rounded-lg border border-[#e5e7eb] bg-white px-3 py-2.5 text-sm text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
        />
        <button
          type="button"
          onClick={addItem}
          disabled={!newItem.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#22c55e] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#16a34a] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>
    </section>
  );
}

export function CourseBuilder({
  courseId,
  api,
  onComplete,
}: {
  courseId?: string;
  api: CourseBuilderApi;
  onComplete?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [course, setCourse] = useState(emptyCourse);
  const [editingId, setEditingId] = useState(courseId);
  const [loadingCourse, setLoadingCourse] = useState(Boolean(courseId));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [thumbnailUploading, setThumbnailUploading] = useState(false);
  const [thumbnailUploadError, setThumbnailUploadError] = useState<string | null>(null);
  const originalModulesRef = useRef<CurriculumModule[]>([]);
  const originalCourseDetailsRef = useRef<string | null>(null);
  const originalOutcomesRequirementsRef = useRef<string | null>(null);
  const originalWeeklyPlanRef = useRef<string | null>(null);
  const originalStatusRef = useRef<string | null>(null);
  const [categories, setCategories] = useState<CourseCategory[]>([]);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [modules, setModules] = useState<CurriculumModule[]>([]);
  const [newWeeklyTaskTitles, setNewWeeklyTaskTitles] = useState<Record<number, string>>({});
  const [newWeeklySelections, setNewWeeklySelections] = useState<
    Record<number, { moduleId: string; lessonId: string }>
  >({});

  const lessonCount = modules.reduce((count, module) => count + module.lessons.length, 0);
  const savedModules = modules.filter((module) => module.id);

  const update = <K extends keyof BuilderCourse>(field: K, value: BuilderCourse[K]) => {
    setCourse((current) => ({ ...current, [field]: value }));
    setSaveMessage(null);
  };

  const updateWeeklyPlan = (updater: (current: WeeklyPlanWeek[]) => WeeklyPlanWeek[]) => {
    update(
      "weeklyPlan",
      updater(course.weeklyPlan).map((week, index) => ({
        ...week,
        week_number: index + 1,
      })),
    );
  };

  function addWeeklyTask(weekIndex: number) {
    const title = (newWeeklyTaskTitles[weekIndex] ?? "").trim();
    if (!title) return;
    updateWeeklyPlan((weeks) =>
      weeks.map((week, index) =>
        index === weekIndex
          ? { ...week, tasks: [...week.tasks, { id: crypto.randomUUID(), title }] }
          : week,
      ),
    );
    setNewWeeklyTaskTitles((current) => ({ ...current, [weekIndex]: "" }));
  }

  function addWeeklyCurriculumTask(weekIndex: number) {
    const selection = newWeeklySelections[weekIndex];
    const module = modules.find((item) => item.id === selection?.moduleId);
    if (!module?.id) return;
    const lesson = module.lessons.find((item) => item.id === selection.lessonId);
    if (selection.lessonId && !lesson) return;

    updateWeeklyPlan((weeks) =>
      weeks.map((week, index) =>
        index === weekIndex
          ? {
              ...week,
              tasks: [
                ...week.tasks,
                {
                  id: crypto.randomUUID(),
                  title: lesson ? `${module.title}: ${lesson.title}` : module.title,
                  module_id: module.id,
                  ...(lesson?.id ? { lesson_id: lesson.id } : {}),
                },
              ],
            }
          : week,
      ),
    );
    setNewWeeklySelections((current) => ({
      ...current,
      [weekIndex]: { moduleId: "", lessonId: "" },
    }));
  }

  async function handleThumbnailUpload(file: File) {
    setThumbnailUploading(true);
    setThumbnailUploadError(null);
    setSaveError(null);
    try {
      const thumbnailUrl = await api.uploadCourseThumbnail(file);
      update("thumbnailUrl", thumbnailUrl);
      setSaveMessage("Thumbnail uploaded. Continue to save course details.");
    } catch (error) {
      console.error("Could not upload course thumbnail:", error);
      setThumbnailUploadError(
        error instanceof Error ? error.message : "Could not upload the course thumbnail.",
      );
    } finally {
      setThumbnailUploading(false);
    }
  }

  const updateModules = (updater: (current: CurriculumModule[]) => CurriculumModule[]) => {
    setModules(updater);
    setSaveMessage(null);
  };

  useEffect(() => {
    let active = true;
    setEditingId(courseId);
    setStep(0);
    setCourse({ ...emptyCourse });
    setModules([]);
    setNewWeeklyTaskTitles({});
    setNewWeeklySelections({});
    originalModulesRef.current = [];
    setCategories([]);
    setCategoryError(null);
    setLoadError(null);
    setSaveError(null);
    setSaveMessage(null);
    setLoadingCourse(Boolean(courseId));
    originalCourseDetailsRef.current = null;
    originalOutcomesRequirementsRef.current = null;
    originalWeeklyPlanRef.current = null;
    originalStatusRef.current = null;

    void api
      .getCourseCategories()
      .then((categoryItems) => {
        if (active) setCategories(categoryItems);
      })
      .catch((cause: unknown) => {
        if (active)
          setCategoryError(
            cause instanceof Error ? cause.message : "Could not load course categories.",
          );
      });

    if (!courseId) {
      setLoadingCourse(false);
    } else {
      Promise.all([api.getCourse(courseId), api.getCourseModules(courseId)])
        .then(([record, moduleRecords]) => {
          if (!active) return;
          const data = record?.course ?? record;
          const loadedModules: CurriculumModule[] = moduleRecords.map((module, moduleIndex) => ({
            clientId: String(module.id ?? `module-${moduleIndex}`),
            id: String(module.id),
            title: String(module.title ?? ""),
            description: String(module.description ?? ""),
            open: true,
            lessons: (module.lessons ?? []).map((lesson, lessonIndex) => ({
              clientId: String(lesson.id ?? `${module.id}-lesson-${lessonIndex}`),
              id: String(lesson.id),
              title: String(lesson.title ?? ""),
              type: isCurriculumLessonType(lesson.type) ? lesson.type : "Video",
              contentUrl: String(lesson.contentUrl ?? ""),
              notesText: String(lesson.notesText ?? ""),
              xpReward: Number(lesson.xpReward ?? 0),
              open: false,
            })),
          }));
          const level = courseLevels.find((value) => value === data?.level) ?? "Fundamental";
          const status = courseStatuses.find((value) => value === data?.status) ?? "Draft";
          const loadedCourse = {
            title: String(data?.title ?? ""),
            summary: String(data?.summary ?? ""),
            description: String(data?.description ?? ""),
            categoryId: String(data?.category_id ?? ""),
            thumbnailUrl: api.resolveTutorMedia(data?.thumbnail_url, "thumbnails"),
            level,
            status,
            outcomes: normalizeTextItems(data?.outcomes),
            requirements: normalizeTextItems(data?.requirements),
            price: String(data?.price ?? 0),
            currency: String(data?.currency ?? ""),
            certificateEnabled: Boolean(
              data?.certificate ?? data?.certificate_enabled ?? data?.has_certificate ?? false,
            ),
            certificateTemplateId: normalizeCertificateTemplate(
              data?.certificate_template ?? data?.certificate_template_id,
            ),
            timeframeDays: String(data?.timeframe_days ?? 30),
            weeklyPlan: normalizeWeeklyPlan(data?.weekly_plan),
          };
          setCourse(loadedCourse);
          originalCourseDetailsRef.current = courseDetailsSnapshot(loadedCourse);
          originalOutcomesRequirementsRef.current = JSON.stringify({
            outcomes: normalizeTextItems(data?.outcomes),
            requirements: normalizeTextItems(data?.requirements),
          });
          originalWeeklyPlanRef.current = JSON.stringify(loadedCourse.weeklyPlan);
          originalStatusRef.current = status;
          setModules(loadedModules);
          originalModulesRef.current = loadedModules;
          setEditingId(String(data?.id ?? courseId));
        })
        .catch((cause: unknown) => {
          if (active)
            setLoadError(cause instanceof Error ? cause.message : "Could not load this course.");
        })
        .finally(() => {
          if (active) setLoadingCourse(false);
        });
    }
    return () => {
      active = false;
    };
  }, [api, courseId]);

  async function saveCurriculum(courseId: string) {
    if (
      originalModulesRef.current.length > 0 &&
      curriculumSnapshot(modules) === curriculumSnapshot(originalModulesRef.current)
    ) {
      return;
    }
    for (const original of [...originalModulesRef.current]) {
      if (modules.some((module) => module.id === original.id)) continue;
      if (!original.id) continue;
      await api.deleteTutorModule(original.id);
      originalModulesRef.current = originalModulesRef.current.filter(
        (module) => module.id !== original.id,
      );
    }

    const savedModules: CurriculumModule[] = [];
    for (const [moduleIndex, currentModule] of modules.entries()) {
      const modulePayload = {
        title: currentModule.title.trim(),
        description: currentModule.description.trim(),
        position: moduleIndex + 1,
      };
      const moduleResponse = currentModule.id
        ? await api.updateTutorModule(currentModule.id, modulePayload)
        : await api.createTutorModule(courseId, modulePayload);
      const savedModule = moduleResponse?.module ?? moduleResponse;
      const moduleId = String(savedModule?.id ?? currentModule.id ?? "");
      if (!moduleId)
        throw new Error(`The API did not return an ID for module "${modulePayload.title}".`);
      const moduleWithId = { ...currentModule, id: moduleId };
      if (!currentModule.id) {
        setModules((current) =>
          current.map((module) =>
            module.clientId === currentModule.clientId ? moduleWithId : module,
          ),
        );
      }

      const originalModule = originalModulesRef.current.find((module) => module.id === moduleId);
      for (const originalLesson of originalModule?.lessons ?? []) {
        if (
          currentModule.lessons.some((lesson) => lesson.id === originalLesson.id) ||
          !originalLesson.id
        )
          continue;
        await api.deleteTutorLesson(originalLesson.id);
        originalModulesRef.current = originalModulesRef.current.map((module) =>
          module.id === moduleId
            ? {
                ...module,
                lessons: module.lessons.filter((lesson) => lesson.id !== originalLesson.id),
              }
            : module,
        );
      }

      const savedLessons: CurriculumLesson[] = [];
      for (const [lessonIndex, currentLesson] of currentModule.lessons.entries()) {
        const lessonPayload = {
          title: currentLesson.title.trim(),
          position: lessonIndex + 1,
          type: currentLesson.type,
          notes: currentLesson.notesText.trim()
            ? { text: currentLesson.notesText.trim() }
            : undefined,
          content_url: currentLesson.contentUrl.trim() || undefined,
          xp_value: 0,
        };
        const lessonResponse = currentLesson.id
          ? await api.updateTutorLesson(currentLesson.id, lessonPayload)
          : await api.createTutorLesson(moduleId, lessonPayload);
        const savedLesson = lessonResponse?.lesson ?? lessonResponse;
        const lessonId = String(savedLesson?.id ?? currentLesson.id ?? "");
        if (!lessonId)
          throw new Error(`The API did not return an ID for lesson "${lessonPayload.title}".`);
        const lessonWithId = { ...currentLesson, id: lessonId };
        savedLessons.push(lessonWithId);
        if (!currentLesson.id) {
          setModules((current) =>
            current.map((module) =>
              module.clientId !== currentModule.clientId
                ? module
                : {
                    ...module,
                    lessons: module.lessons.map((lesson) =>
                      lesson.clientId === currentLesson.clientId ? lessonWithId : lesson,
                    ),
                  },
            ),
          );
        }
      }
      savedModules.push({ ...moduleWithId, lessons: savedLessons });
    }
    originalModulesRef.current = savedModules;
    setModules(savedModules);
  }

  function getCoursePayload(): CourseWritePayload {
    if (!course.title.trim() || !course.summary.trim() || !course.description.trim()) {
      throw new Error("Course title, summary, and description are required.");
    }

    const price = Number(course.price);
    if (!course.price.trim() || !Number.isInteger(price) || price < 0) {
      throw new Error("Price must be a non-negative whole number. Enter 0 for a free course.");
    }

    const timeframeDays = Number(course.timeframeDays);
    if (!Number.isInteger(timeframeDays) || timeframeDays < 1 || timeframeDays > 3650) {
      throw new Error("Course timeframe must be a whole number between 1 and 3650 days.");
    }

    const slug = course.title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    if (!slug)
      throw new Error("The course title must include letters or numbers to create a course URL.");

    return {
      title: course.title.trim(),
      slug,
      summary: course.summary.trim(),
      description: course.description.trim(),
      thumbnail_url: course.thumbnailUrl.trim() || null,
      level: course.level,
      category_id: course.categoryId || null,
      price,
      currency: course.currency.trim() || null,
      certificate: course.certificateEnabled,
      certificate_template: course.certificateTemplateId,
      timeframe_days: timeframeDays,
    };
  }

  async function saveCourseDetails() {
    if (
      editingId &&
      originalCourseDetailsRef.current !== null &&
      courseDetailsSnapshot(course) === originalCourseDetailsRef.current
    ) {
      return;
    }
    const payload = getCoursePayload();
    const response = editingId
      ? await api.patchCourse(editingId, payload)
      : await api.createCourse(payload);
    const savedCourse = response?.course ?? response;
    const savedCourseId = String(savedCourse?.id ?? editingId ?? "");
    if (!savedCourseId) throw new Error("The API did not return an ID for the saved course.");
    setEditingId(savedCourseId);
    originalCourseDetailsRef.current = courseDetailsSnapshot(course);
    setSaveMessage("Course details saved.");
  }

  async function saveCurrentStep() {
    if (step === 0) {
      await saveCourseDetails();
      return;
    }
    if (step === 1) {
      if (!editingId)
        throw new Error("Save course details before adding outcomes and requirements.");
      const outcomes = normalizeTextItems(course.outcomes);
      const requirements = normalizeTextItems(course.requirements);
      const snapshot = JSON.stringify({ outcomes, requirements });
      if (
        editingId &&
        originalOutcomesRequirementsRef.current !== null &&
        snapshot === originalOutcomesRequirementsRef.current
      )
        return;
      await api.patchCourse(editingId, { outcomes, requirements });
      setCourse((current) => ({ ...current, outcomes, requirements }));
      originalOutcomesRequirementsRef.current = snapshot;
      setSaveMessage("Learning outcomes and requirements saved.");
      return;
    }
    if (step === 3) {
      if (!editingId) throw new Error("Save course details before adding a weekly plan.");
      if (
        editingId &&
        originalWeeklyPlanRef.current !== null &&
        JSON.stringify(course.weeklyPlan) === originalWeeklyPlanRef.current
      )
        return;
      await api.patchCourse(editingId, { weekly_plan: course.weeklyPlan });
      originalWeeklyPlanRef.current = JSON.stringify(course.weeklyPlan);
      setSaveMessage("Learning Plan saved.");
      return;
    }
    if (step !== 2) return;
    if (!editingId) throw new Error("Save course details before adding curriculum.");
    if (
      modules.some(
        (module) =>
          !module.title.trim() ||
          module.lessons.some((lesson) => !lesson.title.trim()),
      )
    ) {
      throw new Error("Every module and lesson needs a title.");
    }
    await saveCurriculum(editingId);
    setSaveMessage("Course content saved.");
  }

  async function goToStep(nextStep: number) {
    if (saving || thumbnailUploading || loadingCourse || loadError || nextStep === step) return;
    setSaveError(null);
    setSaveMessage(null);
    setSaving(true);
    try {
      await saveCurrentStep();
      setStep(nextStep);
    } catch (cause) {
      console.error(`Could not save the ${steps[step]} section:`, cause);
      setSaveError(
        cause instanceof Error ? cause.message : `Could not save the ${steps[step]} section.`,
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveFinalStatus() {
    if (!editingId || saving) return;
    setSaveError(null);
    setSaveMessage(null);
    setSaving(true);
    try {
      if (originalStatusRef.current !== course.status) {
        const response = await api.patchCourse(editingId, { status: course.status });
        const savedCourse = response?.course ?? response;
        const status =
          courseStatuses.find((value) => value === savedCourse?.status) ?? course.status;
        setCourse((current) => ({ ...current, status }));
        originalStatusRef.current = status;
      }
      setSaveMessage("Status saved.");
      onComplete?.();
    } catch (cause) {
      console.error("Could not save course status:", cause);
      setSaveError(cause instanceof Error ? cause.message : "Could not save the course status.");
    } finally {
      setSaving(false);
    }
  }

  if (loadingCourse) {
    return <TutorPageSkeleton variant="builder" />;
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] px-1 pb-24 sm:px-2 lg:pb-8">
      <div className="flex flex-col gap-4 md:flex-row md:gap-6">
        <div className="min-w-0 flex-1">
          <nav
            aria-label="Course setup steps"
            className="mb-6 rounded-[14px] bg-white px-3 py-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:bg-[#111b16] sm:px-10 sm:pb-6 sm:pt-7"
          >
            <ol className="flex list-none items-start m-0 p-0">
              {steps.map((label, index) => {
                const isDone = index < step;
                const isCurrent = index === step;
                return (
                  <li
                    key={label}
                    className="relative flex min-w-0 flex-1 flex-col items-center"
                  >
                    {index > 0 && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute left-[-50%] right-1/2 top-4 h-[3px] sm:top-5 ${
                          index <= step
                            ? "bg-[#00c17a]"
                            : "bg-[#e5e7eb] dark:bg-[#293b30]"
                        }`}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => void goToStep(index)}
                      disabled={saving || thumbnailUploading || loadingCourse || Boolean(loadError)}
                      aria-current={isCurrent ? "step" : undefined}
                      className="group relative z-10 flex w-full flex-col items-center border-0 bg-transparent p-0 text-center outline-none focus-visible:outline-none disabled:cursor-wait disabled:opacity-50"
                    >
                      <span
                        aria-hidden="true"
                        className={`mb-2.5 grid h-8 w-8 place-items-center rounded-full border-2 text-base font-bold transition sm:h-10 sm:w-10 ${
                          isDone
                            ? "border-[#00c17a] bg-[#00c17a] text-white"
                            : isCurrent
                              ? "border-[#00c17a] bg-white text-[#00c17a] dark:bg-[#111b16]"
                              : "border-[#ececec] bg-white text-transparent dark:border-[#293b30] dark:bg-[#111b16]"
                        }`}
                      >
                        {isDone ? (
                          <Check className="h-4 w-4 stroke-[3]" />
                        ) : isCurrent ? (
                          <span className="h-[9px] w-[9px] rounded-full bg-[#00c17a]" />
                        ) : null}
                      </span>
                      <span
                        className={`whitespace-normal text-[11.5px] leading-[1.3] sm:whitespace-nowrap sm:text-sm ${
                          isDone
                            ? "text-[#047857]"
                            : isCurrent
                              ? "font-semibold text-[#00c17a]"
                              : "text-[#9ca3af]"
                        }`}
                      >
                        {label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          {loadError && (
            <p role="alert" className="mb-4 text-sm text-red-600">
              {loadError}
            </p>
          )}

          {step === 0 ? (
            <section className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.1)] dark:border-[#293b30] dark:bg-[#111b16] sm:p-8">
              <h1 className="mb-6 border-b border-[#e5e7eb] pb-4 text-[20px] font-medium text-[#00c17a] dark:border-[#293b30]">
                Details
              </h1>

              <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2">
                <label className="flex flex-col gap-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">Course Title</span>
                  <input
                    value={course.title}
                    onChange={(event) => update("title", event.target.value)}
                    placeholder="e.g Networking Security"
                    className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none placeholder:text-[#9ca3af] focus:border-[#00c17a] focus:ring-[3px] focus:ring-[#00c17a]/10 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                  />
                </label>

                <label className="flex flex-col gap-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">Summary</span>
                  <input
                    value={course.summary}
                    onChange={(event) => update("summary", event.target.value)}
                    placeholder="A short supporting summary"
                    className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none placeholder:text-[#9ca3af] focus:border-[#00c17a] focus:ring-[3px] focus:ring-[#00c17a]/10 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                  />
                </label>

                <label className="flex flex-col gap-2 md:col-span-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">Description</span>
                  <textarea
                    value={course.description}
                    onChange={(event) => update("description", event.target.value)}
                    placeholder="Write a short summary of what the course covers"
                    className="min-h-[100px] w-full resize-y rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none placeholder:text-[#9ca3af] focus:border-[#00c17a] focus:ring-[3px] focus:ring-[#00c17a]/10 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 rounded-lg border border-[#e5e7eb] px-4 py-3 md:col-span-2 dark:border-[#293b30]">
                  <span>
                    <span className="block text-sm font-medium text-[#1f2937] dark:text-white">
                      Offer a certificate
                    </span>
                    <span className="mt-1 block text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                      Automatically issue a certificate when a student completes every lesson.
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={course.certificateEnabled}
                    onChange={(event) => update("certificateEnabled", event.target.checked)}
                    className="h-5 w-5 accent-[#22c55e]"
                  />
                </label>

                {course.certificateEnabled && (
                  <section
                    className="space-y-4 md:col-span-2"
                    aria-labelledby="certificate-template-heading"
                  >
                    <style>{certificateStyles}</style>
                    <div>
                      <h2
                        id="certificate-template-heading"
                        className="text-sm font-semibold text-[#1f2937] dark:text-white"
                      >
                        Official TechBridge certificate
                      </h2>
                      <p className="mt-1 text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                        Every eligible course uses the same branded A4 landscape certificate.
                      </p>
                    </div>
                    <div
                      className="overflow-hidden rounded-lg border border-black/10"
                      aria-label="Official certificate preview"
                    >
                      <div
                        dangerouslySetInnerHTML={{
                          __html: renderCertificateMarkup({
                            studentName: "Student Name",
                            courseName: course.title || "Course Name",
                            date: "[DATE OF AWARD]",
                            year: String(new Date().getFullYear()),
                          }),
                        }}
                      />
                    </div>
                  </section>
                )}

                <label className="flex flex-col gap-2 md:col-span-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">
                    Course timeframe (days)
                  </span>
                  <input
                    type="number"
                    min="1"
                    max="3650"
                    step="1"
                    value={course.timeframeDays}
                    onChange={(event) => update("timeframeDays", event.target.value)}
                    className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                  />
                  <span className="text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                    Students get this many days, followed by one equal-length extension if they have
                    not completed the course.
                  </span>
                </label>

                <div className="space-y-4 md:col-span-2">
                  <label className="flex flex-col gap-2">
                    <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">
                      Upload thumbnail image (WebP, PNG, JPG, SVG; optional)
                    </span>
                    <input
                      type="file"
                      accept=".webp,image/webp,.png,image/png,.jpg,.jpeg,image/jpeg,.svg,image/svg+xml"
                      disabled={thumbnailUploading}
                      onChange={(event) => {
                        const input = event.currentTarget;
                        const file = input.files?.[0];
                        input.value = "";
                        if (file) void handleThumbnailUpload(file);
                      }}
                      className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-sm text-[#1f2937] file:mr-3 file:rounded-md file:border-0 file:bg-[#e6f7f0] file:px-3 file:py-2 file:text-sm file:font-medium file:text-[#047857] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                    />
                  </label>
                  {thumbnailUploading && (
                    <p role="status" className="text-sm text-[#6b7280]">
                      Uploading thumbnail to Supabase Storage...
                    </p>
                  )}
                  {thumbnailUploadError && (
                    <p role="alert" className="text-sm text-red-600">
                      {thumbnailUploadError}
                    </p>
                  )}
                  {course.thumbnailUrl && (
                    <div className="flex items-center gap-4 rounded-lg border border-[#e5e7eb] p-3 dark:border-[#293b30]">
                      <img
                        src={course.thumbnailUrl}
                        alt="Course thumbnail preview"
                        className="h-16 w-24 rounded-md object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => update("thumbnailUrl", "")}
                        disabled={thumbnailUploading}
                        className="text-sm font-medium text-red-600 hover:text-red-700"
                      >
                        Remove thumbnail
                      </button>
                    </div>
                  )}
                  <label className="flex flex-col gap-2">
                    <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">
                      Or paste a thumbnail URL
                    </span>
                    <input
                      type="url"
                      value={course.thumbnailUrl}
                      disabled={thumbnailUploading}
                      onChange={(event) => {
                        setThumbnailUploadError(null);
                        update("thumbnailUrl", event.target.value);
                      }}
                      placeholder="https://example.com/course-thumbnail.jpg"
                      className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none placeholder:text-[#9ca3af] focus:border-[#00c17a] focus:ring-[3px] focus:ring-[#00c17a]/10 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">Category</span>
                  <select
                    value={course.categoryId}
                    onChange={(event) => update("categoryId", event.target.value)}
                    className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                  >
                    <option value="">No category</option>
                    {course.categoryId &&
                      !categories.some((category) => category.id === course.categoryId) && (
                        <option value={course.categoryId}>Current category</option>
                      )}
                    {categories
                      .filter((category) => !category.parent_id)
                      .map((parent) => {
                        const children = categories
                          .filter((category) => category.parent_id === parent.id)
                          .sort((a, b) => a.name.localeCompare(b.name));
                        return children.length > 0 ? (
                          <optgroup key={parent.id} label={parent.name}>
                            {children.map((subcategory) => (
                              <option key={subcategory.id} value={subcategory.id}>
                                {subcategory.name}
                              </option>
                            ))}
                          </optgroup>
                        ) : (
                          <option key={parent.id} value={parent.id}>
                            {parent.name}
                          </option>
                        );
                      })}
                  </select>
                  {categoryError && (
                    <span role="alert" className="text-xs text-red-600">
                      Categories unavailable: {categoryError}
                    </span>
                  )}
                </label>

                <label className="flex flex-col gap-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">Level</span>
                  <select
                    value={course.level}
                    onChange={(event) => {
                      const level = courseLevels.find((value) => value === event.target.value);
                      if (level) update("level", level);
                    }}
                    className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                  >
                    {courseLevels.map((level) => (
                      <option key={level}>{level}</option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">
                    Price (whole number, 0 for free)
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={course.price}
                    onChange={(event) => update("price", event.target.value)}
                    className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none focus:border-[#00c17a] focus:ring-[3px] focus:ring-[#00c17a]/10 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                  />
                </label>

                <label className="flex flex-col gap-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">
                    Currency (optional)
                  </span>
                  <select
                    value={course.currency}
                    onChange={(event) => update("currency", event.target.value)}
                    className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none focus:border-[#00c17a] focus:ring-[3px] focus:ring-[#00c17a]/10 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                  >
                    <option value="">Select a currency</option>
                    {course.currency &&
                      !courseCurrencies.some((currency) => currency.code === course.currency) && (
                        <option value={course.currency}>{course.currency}</option>
                      )}
                    {courseCurrencies.map((currency) => (
                      <option key={currency.code} value={currency.code}>
                        {currency.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>
          ) : (
            <section className="rounded-xl border border-[#e5e7eb] bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.06)] dark:border-[#293b30] dark:bg-[#111b16] sm:p-8">
              <h1 className="border-b border-[#e5e7eb] pb-4 text-[20px] font-medium text-[#00c17a] dark:border-[#293b30]">
                {steps[step]}
              </h1>

              {step === 1 && (
                <div className="mt-6 grid gap-8 lg:grid-cols-2">
                  <StringListEditor
                    title="Learning outcomes"
                    itemLabel="Learning outcome"
                    items={course.outcomes}
                    onChange={(outcomes) => update("outcomes", outcomes)}
                  />
                  <StringListEditor
                    title="Requirements"
                    itemLabel="Requirement"
                    items={course.requirements}
                    onChange={(requirements) => update("requirements", requirements)}
                  />
                </div>
              )}

              {step === 2 && (
                <div className="mt-6 space-y-3">
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs leading-5 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                    For videos, audio, or files, upload them to Supabase Storage first, then paste
                    the link here.
                  </p>
                  {modules.length === 0 && (
                    <p className="rounded-lg border border-dashed border-[#e5e7eb] px-4 py-6 text-center text-sm text-[#6b7280] dark:border-[#293b30] dark:text-[#a6b8aa]">
                      This course has no modules yet.
                    </p>
                  )}
                  {modules.map((module, moduleIndex) => (
                    <div
                      key={module.clientId}
                      className="overflow-hidden rounded-xl border border-[#e5e7eb] dark:border-[#293b30]"
                    >
                      <div
                        className={`flex items-center gap-3 px-4 py-3 ${
                          module.open ? "border-b border-[#e5e7eb] dark:border-[#293b30]" : ""
                        } hover:bg-[#f9fafb] dark:hover:bg-[#17251d]`}
                      >
                        <GripVertical className="h-4 w-4 shrink-0 text-[#9ca3af]" />
                        <button
                          type="button"
                          aria-label={`${module.open ? "Collapse" : "Expand"} module ${moduleIndex + 1}`}
                          aria-expanded={module.open}
                          onClick={() =>
                            updateModules((items) =>
                              items.map((item, index) =>
                                index === moduleIndex ? { ...item, open: !item.open } : item,
                              ),
                            )
                          }
                          className="shrink-0 rounded p-1 text-[#9ca3af] hover:bg-[#f3f4f6] dark:hover:bg-[#1f2f26]"
                        >
                          <ChevronRight
                            className={`h-3.5 w-3.5 transition-transform ${
                              module.open ? "rotate-90" : ""
                            }`}
                          />
                        </button>
                        <input
                          aria-label={`Module ${moduleIndex + 1} title`}
                          value={module.title}
                          onChange={(event) =>
                            updateModules((items) =>
                              items.map((item, index) =>
                                index === moduleIndex
                                  ? { ...item, title: event.target.value }
                                  : item,
                              ),
                            )
                          }
                          placeholder="Module title"
                          className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-[#1f2937] outline-none focus:border-[#00c17a] dark:text-white"
                        />
                        <span className="shrink-0 text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                          {module.lessons.length} lesson{module.lessons.length === 1 ? "" : "s"}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove module ${moduleIndex + 1}`}
                          onClick={() =>
                            updateModules((items) =>
                              items.filter((_, index) => index !== moduleIndex),
                            )
                          }
                          className="text-[#9ca3af] hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      {module.open && (
                        <div className="space-y-2 p-3">
                          <input
                            aria-label={`Module ${moduleIndex + 1} description`}
                            value={module.description}
                            onChange={(event) =>
                              updateModules((items) =>
                                items.map((item, index) =>
                                  index === moduleIndex
                                    ? { ...item, description: event.target.value }
                                    : item,
                                ),
                              )
                            }
                            placeholder="Module description (optional)"
                            className="w-full rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                          />
                          {module.lessons.map((lesson, lessonIndex) => (
                            <div
                              key={lesson.clientId}
                              className="overflow-hidden rounded-lg bg-[#f9fafb] dark:bg-[#17251d]"
                            >
                              <div
                                className={`flex items-center gap-2 px-3 py-2 ${
                                  lesson.open
                                    ? "border-b border-[#e5e7eb] bg-white dark:border-[#293b30] dark:bg-[#111b16]"
                                    : ""
                                }`}
                              >
                                <button
                                  type="button"
                                  aria-label={`${lesson.open ? "Collapse" : "Expand"} lesson ${lessonIndex + 1}`}
                                  aria-expanded={lesson.open}
                                  onClick={() =>
                                    updateModules((items) =>
                                      items.map((item, index) =>
                                        index === moduleIndex
                                          ? {
                                              ...item,
                                              lessons: item.lessons.map((entry, entryIndex) =>
                                                entryIndex === lessonIndex
                                                  ? { ...entry, open: !entry.open }
                                                  : entry,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="shrink-0 rounded p-1 text-[#9ca3af] hover:bg-[#f3f4f6] dark:hover:bg-[#1f2f26]"
                                >
                                  <ChevronRight
                                    className={`h-3.5 w-3.5 transition-transform ${
                                      lesson.open ? "rotate-90" : ""
                                    }`}
                                  />
                                </button>
                                <input
                                  aria-label={`Module ${moduleIndex + 1}, lesson ${lessonIndex + 1} title`}
                                  value={lesson.title}
                                  onChange={(event) =>
                                    updateModules((items) =>
                                      items.map((item, index) =>
                                        index === moduleIndex
                                          ? {
                                              ...item,
                                              lessons: item.lessons.map((entry, entryIndex) =>
                                                entryIndex === lessonIndex
                                                  ? { ...entry, title: event.target.value }
                                                  : entry,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  placeholder="Lesson title"
                                  className="min-w-0 flex-1 rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                                />
                                <span className="shrink-0 text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                                  {lesson.type}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Remove lesson ${lessonIndex + 1}`}
                                  onClick={() =>
                                    updateModules((items) =>
                                      items.map((item, index) =>
                                        index === moduleIndex
                                          ? {
                                              ...item,
                                              lessons: item.lessons.filter(
                                                (_, indexToRemove) => indexToRemove !== lessonIndex,
                                              ),
                                            }
                                          : item,
                                      ),
                                    )
                                  }
                                  className="text-[#9ca3af] hover:text-red-600"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                              {lesson.open && (
                                <div className="space-y-2 px-3 pb-3 pt-2">
                                  <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
                                    <select
                                      aria-label={`Module ${moduleIndex + 1}, lesson ${lessonIndex + 1} type`}
                                      value={lesson.type}
                                      onChange={(event) =>
                                        updateModules((items) =>
                                          items.map((item, index) =>
                                            index === moduleIndex
                                              ? {
                                                  ...item,
                                                  lessons: item.lessons.map((entry, entryIndex) =>
                                                    entryIndex === lessonIndex
                                                      ? {
                                                          ...entry,
                                                          type: event.target
                                                            .value as CurriculumLesson["type"],
                                                        }
                                                      : entry,
                                                  ),
                                                }
                                              : item,
                                          ),
                                        )
                                      }
                                      className="rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                                    >
                                      {["Video", "Audio", "Text", "Pdf", "PPT"].map((type) => (
                                        <option key={type}>{type}</option>
                                      ))}
                                    </select>
                                    <input
                                      aria-label={`Module ${moduleIndex + 1}, lesson ${lessonIndex + 1} content URL`}
                                      type="url"
                                      value={lesson.contentUrl}
                                      onChange={(event) =>
                                        updateModules((items) =>
                                          items.map((item, index) =>
                                            index === moduleIndex
                                              ? {
                                                  ...item,
                                                  lessons: item.lessons.map((entry, entryIndex) =>
                                                    entryIndex === lessonIndex
                                                      ? { ...entry, contentUrl: event.target.value }
                                                      : entry,
                                                  ),
                                                }
                                              : item,
                                          ),
                                        )
                                      }
                                      placeholder="Link to lesson media (optional)"
                                      className="min-w-0 rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                                    />
                                  </div>
                                  <textarea
                                    aria-label={`Module ${moduleIndex + 1}, lesson ${lessonIndex + 1} notes`}
                                    value={lesson.notesText}
                                    onChange={(event) =>
                                      updateModules((items) =>
                                        items.map((item, index) =>
                                          index === moduleIndex
                                            ? {
                                                ...item,
                                                lessons: item.lessons.map((entry, entryIndex) =>
                                                  entryIndex === lessonIndex
                                                    ? { ...entry, notesText: event.target.value }
                                                    : entry,
                                                ),
                                              }
                                            : item,
                                        ),
                                      )
                                    }
                                    rows={2}
                                    placeholder="Lesson notes (optional)"
                                    className="w-full resize-y rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              updateModules((items) =>
                                items.map((item, index) =>
                                  index === moduleIndex
                                    ? {
                                        ...item,
                                        open: true,
                                        lessons: [
                                          ...item.lessons.map((entry) => ({
                                            ...entry,
                                            open: false,
                                          })),
                                          {
                                            clientId: `lesson-${Date.now()}`,
                                            title: "New lesson",
                                            type: "Video",
                                            contentUrl: "",
                                            notesText: "",
                                            xpReward: 0,
                                            open: true,
                                          },
                                        ],
                                      }
                                    : item,
                                ),
                              )
                            }
                            className="inline-flex items-center gap-2 rounded-lg border border-dashed border-[#00c17a]/50 px-3 py-2 text-sm font-medium text-[#00a86b] hover:bg-[#f0fdf4] dark:hover:bg-[#17251d]"
                          >
                            <Plus className="h-4 w-4" /> Add lesson
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      updateModules((items) => [
                        ...items.map((item) => ({
                          ...item,
                          open: false,
                          lessons: item.lessons.map((lesson) => ({ ...lesson, open: false })),
                        })),
                        {
                          clientId: `module-${Date.now()}`,
                          title: "New module",
                          description: "",
                          lessons: [],
                          open: true,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-2 rounded-lg bg-[#22c55e] px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" /> Add module
                  </button>
                </div>
              )}

              {step === 3 && (
                <section className="mt-6 space-y-4" aria-labelledby="weekly-plan-title">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2
                        id="weekly-plan-title"
                        className="text-sm font-semibold text-[#1f2937] dark:text-white"
                      >
                        Learning Plan
                      </h2>
                      <p className="mt-1 text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                        Build weekly goals around the curriculum you just added.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateWeeklyPlan((weeks) => [
                          ...weeks,
                          {
                            week_number: weeks.length + 1,
                            title: `Week ${weeks.length + 1}`,
                            focus: "",
                            tasks: [],
                          },
                        ])
                      }
                      className="inline-flex items-center gap-2 rounded-lg border border-[#00c17a] px-3 py-2 text-sm font-medium text-[#047857] hover:bg-[#f0fdf4] dark:hover:bg-[#17251d]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" /> Add week
                    </button>
                  </div>
                  {course.weeklyPlan.length === 0 && (
                    <p className="rounded-lg border border-dashed border-[#e5e7eb] px-4 py-6 text-center text-sm text-[#6b7280] dark:border-[#293b30] dark:text-[#a6b8aa]">
                      No weekly goals added yet.
                    </p>
                  )}
                  {course.weeklyPlan.map((week, weekIndex) => (
                    <article
                      key={week.week_number}
                      className="space-y-3 rounded-lg border border-[#e5e7eb] p-4 dark:border-[#293b30]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-semibold text-[#1f2937] dark:text-white">
                          Week {week.week_number}
                        </h3>
                        <button
                          type="button"
                          aria-label={`Remove week ${week.week_number}`}
                          onClick={() => {
                            updateWeeklyPlan((weeks) =>
                              weeks.filter((_, index) => index !== weekIndex),
                            );
                            setNewWeeklyTaskTitles({});
                            setNewWeeklySelections({});
                          }}
                          className="text-[#9ca3af] transition hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <input
                        aria-label={`Week ${week.week_number} title`}
                        value={week.title}
                        onChange={(event) =>
                          updateWeeklyPlan((weeks) =>
                            weeks.map((item, index) =>
                              index === weekIndex ? { ...item, title: event.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Weekly goal title"
                        className="w-full rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                      />
                      <textarea
                        aria-label={`Week ${week.week_number} focus`}
                        value={week.focus}
                        onChange={(event) =>
                          updateWeeklyPlan((weeks) =>
                            weeks.map((item, index) =>
                              index === weekIndex ? { ...item, focus: event.target.value } : item,
                            ),
                          )
                        }
                        placeholder="What should students focus on this week?"
                        className="min-h-16 w-full rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                      />
                      <ul className="space-y-2">
                        {week.tasks.map((task, taskIndex) => (
                          <li key={task.id} className="flex items-center gap-2">
                            <input
                              aria-label={`Week ${week.week_number} task ${taskIndex + 1}`}
                              value={task.title}
                              onChange={(event) =>
                                updateWeeklyPlan((weeks) =>
                                  weeks.map((item, index) =>
                                    index === weekIndex
                                      ? {
                                          ...item,
                                          tasks: item.tasks.map((entry, entryIndex) =>
                                            entryIndex === taskIndex
                                              ? { ...entry, title: event.target.value }
                                              : entry,
                                          ),
                                        }
                                      : item,
                                  ),
                                )
                              }
                              className="min-w-0 flex-1 rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                            />
                            <button
                              type="button"
                              aria-label={`Remove week ${week.week_number} task ${taskIndex + 1}`}
                              onClick={() =>
                                updateWeeklyPlan((weeks) =>
                                  weeks.map((item, index) =>
                                    index === weekIndex
                                      ? {
                                          ...item,
                                          tasks: item.tasks.filter(
                                            (_, entryIndex) => entryIndex !== taskIndex,
                                          ),
                                        }
                                      : item,
                                  ),
                                )
                              }
                              className="text-[#9ca3af] transition hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </li>
                        ))}
                      </ul>
                      <div className="space-y-2 rounded-lg border border-dashed border-[#d1d5db] p-3 dark:border-[#3a4b40]">
                        <p className="text-xs font-medium text-[#4b5563] dark:text-[#d1d5db]">
                          Add a task from the curriculum
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <select
                            aria-label={`Week ${week.week_number} curriculum module`}
                            value={newWeeklySelections[weekIndex]?.moduleId ?? ""}
                            disabled={savedModules.length === 0}
                            onChange={(event) =>
                              setNewWeeklySelections((current) => ({
                                ...current,
                                [weekIndex]: { moduleId: event.target.value, lessonId: "" },
                              }))
                            }
                            className="min-w-0 rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm text-[#1f2937] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                          >
                            <option value="">Choose a module</option>
                            {savedModules.map((module) => (
                              <option key={module.id} value={module.id}>
                                {module.title}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label={`Week ${week.week_number} curriculum lesson`}
                            value={newWeeklySelections[weekIndex]?.lessonId ?? ""}
                            disabled={!newWeeklySelections[weekIndex]?.moduleId}
                            onChange={(event) =>
                              setNewWeeklySelections((current) => ({
                                ...current,
                                [weekIndex]: {
                                  moduleId: current[weekIndex]?.moduleId ?? "",
                                  lessonId: event.target.value,
                                },
                              }))
                            }
                            className="min-w-0 rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm text-[#1f2937] disabled:opacity-50 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                          >
                            <option value="">Whole module</option>
                            {modules
                              .find(
                                (module) => module.id === newWeeklySelections[weekIndex]?.moduleId,
                              )
                              ?.lessons.filter((lesson) => lesson.id)
                              .map((lesson) => (
                                <option key={lesson.id} value={lesson.id}>
                                  {lesson.title}
                                </option>
                              ))}
                          </select>
                        </div>
                        {savedModules.length === 0 && (
                          <p className="text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                            Add and save a curriculum module before linking a weekly task.
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => addWeeklyCurriculumTask(weekIndex)}
                          disabled={!newWeeklySelections[weekIndex]?.moduleId}
                          className="rounded-lg border border-[#00c17a] px-3 py-2 text-sm font-medium text-[#047857] disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#86efac]"
                        >
                          Add selected curriculum item
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <input
                          aria-label={`New task for week ${week.week_number}`}
                          value={newWeeklyTaskTitles[weekIndex] ?? ""}
                          onChange={(event) =>
                            setNewWeeklyTaskTitles((current) => ({
                              ...current,
                              [weekIndex]: event.target.value,
                            }))
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              addWeeklyTask(weekIndex);
                            }
                          }}
                          placeholder="Add a checklist task"
                          className="min-w-0 flex-1 rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => addWeeklyTask(weekIndex)}
                          disabled={!(newWeeklyTaskTitles[weekIndex] ?? "").trim()}
                          className="rounded-lg bg-[#22c55e] px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                        >
                          Add task
                        </button>
                      </div>
                    </article>
                  ))}
                </section>
              )}

              {step === 4 && (
                <div className="mt-6">
                  <div className="rounded-xl border border-[#e5e7eb] p-5 dark:border-[#293b30]">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#059669]">
                      {course.status}
                    </p>
                    <h2 className="mt-2 text-xl font-semibold text-[#1f2937] dark:text-white">
                      {course.title || "Untitled Course"}
                    </h2>
                    <p className="mt-1 text-sm text-[#6b7280] dark:text-[#a6b8aa]">
                      {course.summary || "Add a summary to introduce your course."}
                    </p>
                    <p className="mt-4 text-sm leading-6 text-[#4b5563] dark:text-[#d1d5db]">
                      {course.description || "No description added yet."}
                    </p>
                    {(course.outcomes.length > 0 || course.requirements.length > 0) && (
                      <div className="mt-5">
                        {course.outcomes.length > 0 && (
                          <div>
                            <h3 className="text-sm font-semibold text-[#1f2937] dark:text-white">
                              Learning outcomes
                            </h3>
                            <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-[#4b5563] dark:text-[#d1d5db]">
                              {course.outcomes.map((outcome, index) => (
                                <li key={`${index}-${outcome}`}>{outcome}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {course.requirements.length > 0 && (
                          <div className={course.outcomes.length > 0 ? "mt-4" : ""}>
                            <h3 className="text-sm font-semibold text-[#1f2937] dark:text-white">
                              Requirements
                            </h3>
                            <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-[#4b5563] dark:text-[#d1d5db]">
                              {course.requirements.map((requirement, index) => (
                                <li key={`${index}-${requirement}`}>{requirement}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        [
                          "Category",
                          categories.find((category) => category.id === course.categoryId)?.name ??
                            (course.categoryId ? "Current category" : "Not set"),
                        ],
                        ["Level", course.level],
                        ["Price", `${course.currency.trim()} ${course.price || "0"}`.trim()],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-lg bg-[#f9fafb] p-3 dark:bg-[#17251d]">
                          <p className="text-[11px] text-[#9ca3af]">{label}</p>
                          <p className="mt-1 text-sm font-medium text-[#1f2937] dark:text-white">
                            {value}
                          </p>
                        </div>
                      ))}
                    </div>
                    <label className="mt-5 flex max-w-xs flex-col gap-2">
                      <span className="text-sm font-medium text-[#1f2937] dark:text-white">
                        Course status
                      </span>
                      <select
                        value={course.status}
                        onChange={(event) => {
                          const status = courseStatuses.find(
                            (value) => value === event.target.value,
                          );
                          if (status) update("status", status);
                        }}
                        className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                      >
                        {courseStatuses.map((status) => (
                          <option key={status}>{status}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => void saveFinalStatus()}
                      disabled={saving || loadingCourse || Boolean(loadError) || !editingId}
                      className={`mt-4 inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white transition disabled:cursor-wait disabled:opacity-50 ${
                        saveMessage === "Status saved."
                          ? "bg-[#16a34a] hover:bg-[#22c55e]"
                          : "bg-[#22c55e] hover:bg-[#16a34a]"
                      }`}
                    >
                      {saving ? (
                        "Saving..."
                      ) : saveMessage === "Status saved." ? (
                        <>
                          <Check className="h-4 w-4" /> Saved
                        </>
                      ) : (
                        "Save status"
                      )}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          <div className="mt-6 flex items-center justify-between rounded-xl border border-[#e5e7eb] bg-white px-6 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)] dark:border-[#293b30] dark:bg-[#111b16]">
            <span className="text-[15px] text-[#6b7280] dark:text-[#a6b8aa]">
              {step + 1} of {steps.length} Steps
            </span>
            <div className="flex flex-col items-end gap-2">
              {saveError && (
                <p role="alert" className="max-w-sm text-right text-xs text-red-600">
                  {saveError}
                </p>
              )}
              {saveMessage && (
                <p role="status" className="text-xs text-emerald-700 dark:text-emerald-300">
                  {saveMessage}
                </p>
              )}
              {step < steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => void goToStep(Math.min(step + 1, steps.length - 1))}
                  disabled={saving || thumbnailUploading || loadingCourse || Boolean(loadError)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#22c55e] px-6 py-2.5 text-base font-medium text-white transition hover:bg-[#16a34a] disabled:cursor-wait disabled:opacity-50"
                >
                  {saving ? (
                    "Saving..."
                  ) : (
                    <>
                      Next <ChevronRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              ) : (
                <span className="text-sm text-[#6b7280] dark:text-[#a6b8aa]">
                  Save the selected status from the preview.
                </span>
              )}
            </div>
          </div>
        </div>

        <aside className="order-first h-fit rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.1)] dark:border-[#293b30] dark:bg-[#111b16] md:order-none md:w-[320px] md:flex-shrink-0 md:p-6">
          <div>
            <p className="text-[14px] font-normal text-[#6b7280] dark:text-[#a6b8aa]">
              Courses Overview
            </p>
            <h2 className="mt-1 text-[18px] font-medium text-[#1f2937] dark:text-white">
              {course.title || "Untitled Course"}
            </h2>
          </div>
          <p className="mt-3 border-b border-[#e5e7eb] pb-4 text-[13px] leading-[1.5] text-[#6b7280] dark:border-[#293b30] dark:text-[#a6b8aa]">
            {course.summary || "Add a summary to introduce your course."}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="flex flex-col items-center justify-center gap-1 rounded-lg bg-[#f0fdf4] px-3 py-4 dark:bg-[#17251d]">
              <span className="text-[13px] text-[#6b7280] dark:text-[#a6b8aa]">Modules</span>
              <span className="text-[18px] font-medium text-[#1f2937] dark:text-white">
                {modules.length}
              </span>
            </div>
            <div className="flex flex-col items-center justify-center gap-1 rounded-lg bg-[#f0fdf4] px-3 py-4 dark:bg-[#17251d]">
              <span className="text-[13px] text-[#6b7280] dark:text-[#a6b8aa]">Lessons</span>
              <span className="text-[18px] font-medium text-[#1f2937] dark:text-white">
                {lessonCount}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
