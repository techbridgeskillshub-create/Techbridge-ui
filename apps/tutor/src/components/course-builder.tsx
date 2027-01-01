import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GripVertical,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  createCourse,
  createTutorLesson,
  createTutorModule,
  deleteTutorLesson,
  deleteTutorModule,
  getCourse,
  getCourseCategories,
  getCourseReviewHistory,
  patchCourse,
  resolveTutorMedia,
  uploadCourseLessonFile,
  uploadCourseThumbnail,
  uploadPptPresentation,
  updateTutorLesson,
  updateTutorModule,
  type CourseCategory,
  type CourseReviewRecord,
  type CourseWritePayload,
  type WeeklyPlanWeek,
} from "../lib/api";
import { TutorPageSkeleton } from "./tutor-page-skeleton";
import { RichTextEditor } from "./rich-text-editor";
// import { AdSenseSlot } from "../../../adsense"; Temporarily disabled.
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  certificateStyles,
  normalizeCertificateTemplate,
  renderCertificateMarkup,
  type CertificateTemplateId,
} from "../../../student/src/lib/certificate-designs";

const PptEditor = lazy(() =>
  import("./ppt-editor").then(({ PptEditor }) => ({ default: PptEditor })),
);

export type CourseBuilderApi = {
  createCourse: typeof createCourse;
  createTutorLesson: typeof createTutorLesson;
  createTutorModule: typeof createTutorModule;
  deleteTutorLesson: typeof deleteTutorLesson;
  deleteTutorModule: typeof deleteTutorModule;
  getCourse: typeof getCourse;
  getCourseCategories: typeof getCourseCategories;
  getCourseModules: (courseId: string) => Promise<CourseBuilderModuleRecord[]>;
  getCourseReviewHistory?: typeof getCourseReviewHistory;
  patchCourse: typeof patchCourse;
  resolveTutorMedia: typeof resolveTutorMedia;
  uploadCourseThumbnail: typeof uploadCourseThumbnail;
  uploadCourseLessonFile: typeof uploadCourseLessonFile;
  uploadPptPresentation: typeof uploadPptPresentation;
  updateTutorLesson: typeof updateTutorLesson;
  updateTutorModule: typeof updateTutorModule;
};

type CourseBuilderLessonRecord = {
  id?: unknown;
  title?: unknown;
  position?: unknown;
  type?: unknown;
  contentUrl?: unknown;
  notesText?: unknown;
  xpReward?: unknown;
  comments_enabled?: unknown;
};

type CourseBuilderModuleRecord = {
  id?: unknown;
  title?: unknown;
  position?: unknown;
  description?: unknown;
  lessons?: CourseBuilderLessonRecord[] | null;
};

const steps = ["Details", "Outcomes & Requirements", "Curriculum", "Weekly Plan", "Preview"];
const courseLevels = ["General", "Fundamental", "Intermediate", "Advanced"] as const;
const curriculumLessonTypes = ["Video", "Audio", "Text", "Pdf", "PPT", "Word"] as const;
const courseLanguages = [
  "English",
  "Arabic",
  "Chinese",
  "French",
  "German",
  "Hindi",
  "Japanese",
  "Portuguese",
  "Spanish",
  "Swahili",
];
const courseStatuses = ["Draft", "Pending Approval", "Published", "Cancelled"] as const;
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
  language: string;
  categoryId: string;
  thumbnailUrl: string;
  level: CourseWritePayload["level"];
  status: NonNullable<CourseWritePayload["status"]>;
  outcomes: string[];
  requirements: string[];
  price: string;
  currency: string;
  certificateEnabled: boolean;
  certificatePrice: string;
  certificateTemplateId: CertificateTemplateId;
  timeframeDays: string;
  weeklyPlan: WeeklyPlanWeek[];
};

type CurriculumLesson = {
  clientId: string;
  id?: string;
  position?: number;
  title: string;
  type: "Video" | "Audio" | "Text" | "Pdf" | "PPT" | "Word";
  contentUrl: string;
  notesText: string;
  xpReward: number;
  commentsEnabled: boolean;
  open: boolean;
};

type CurriculumModule = {
  clientId: string;
  id?: string;
  position?: number;
  title: string;
  description: string;
  lessons: CurriculumLesson[];
  open: boolean;
};

function isCurriculumLessonType(value: unknown): value is CurriculumLesson["type"] {
  return (
    value === "Video" ||
    value === "Audio" ||
    value === "Text" ||
    value === "Pdf" ||
    value === "PPT" ||
    value === "Word"
  );
}

const emptyCourse: BuilderCourse = {
  title: "",
  summary: "",
  description: "",
  language: "English",
  categoryId: "",
  thumbnailUrl: "",
  level: "Fundamental",
  status: "Draft",
  outcomes: [],
  requirements: [],
  price: "0",
  currency: "",
  certificateEnabled: false,
  certificatePrice: "0",
  certificateTemplateId: "techbridge-achievement",
  timeframeDays: "30",
  weeklyPlan: [],
};

function courseDetailsSnapshot(course: BuilderCourse): string {
  return JSON.stringify({
    title: course.title.trim(),
    summary: course.summary.trim(),
    description: course.description.trim(),
    language: course.language.trim(),
    categoryId: course.categoryId,
    thumbnailUrl: course.thumbnailUrl.trim(),
    level: course.level,
    price: course.price,
    currency: course.currency.trim(),
    certificateEnabled: course.certificateEnabled,
    certificatePrice: course.certificatePrice,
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
        commentsEnabled: lesson.commentsEnabled,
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
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  function addItem() {
    const item = newItem.trim();
    if (!item) return;
    onChange([...items, item]);
    setNewItem("");
  }

  function moveItem(fromIndex: number, toIndex: number) {
    if (toIndex < 0 || toIndex >= items.length || fromIndex === toIndex) return;
    const nextItems = [...items];
    const [movedItem] = nextItems.splice(fromIndex, 1);
    nextItems.splice(toIndex, 0, movedItem);
    onChange(nextItems);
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
              key={index}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (draggedIndex !== null) moveItem(draggedIndex, index);
                setDraggedIndex(null);
              }}
              className={`flex items-center gap-2 rounded-lg border border-[#e5e7eb] p-3 transition dark:border-[#293b30] ${
                draggedIndex === index ? "border-[#00c17a] bg-[#f0fdf4] dark:bg-[#17251d]" : ""
              }`}
            >
              <button
                type="button"
                draggable
                aria-label={`Drag ${itemLabel.toLowerCase()} ${index + 1} to reorder`}
                title="Drag to reorder"
                onDragStart={(event) => {
                  setDraggedIndex(index);
                  event.dataTransfer.effectAllowed = "move";
                }}
                onDragEnd={() => setDraggedIndex(null)}
                className="shrink-0 cursor-grab touch-none text-[#9ca3af] active:cursor-grabbing"
              >
                <GripVertical className="h-4 w-4" />
              </button>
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
              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  aria-label={`Move ${itemLabel.toLowerCase()} ${index + 1} up`}
                  title="Move up"
                  disabled={index === 0}
                  onClick={() => moveItem(index, index - 1)}
                  className="rounded p-1 text-[#9ca3af] hover:bg-[#f3f4f6] hover:text-[#059669] disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-[#293b30]"
                >
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${itemLabel.toLowerCase()} ${index + 1} down`}
                  title="Move down"
                  disabled={index === items.length - 1}
                  onClick={() => moveItem(index, index + 1)}
                  className="rounded p-1 text-[#9ca3af] hover:bg-[#f3f4f6] hover:text-[#059669] disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-[#293b30]"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </div>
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
  isAdmin = false,
}: {
  courseId?: string;
  api: CourseBuilderApi;
  onComplete?: () => void;
  isAdmin?: boolean;
}) {
  const [step, setStep] = useState(0);
  const [course, setCourse] = useState(() =>
    isAdmin ? { ...emptyCourse, status: "Published" as const } : emptyCourse,
  );
  const [editingId, setEditingId] = useState(courseId);
  const [loadingCourse, setLoadingCourse] = useState(Boolean(courseId));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [reviewHistory, setReviewHistory] = useState<CourseReviewRecord[]>([]);
  const [reviewHistoryError, setReviewHistoryError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [thumbnailUploading, setThumbnailUploading] = useState(false);
  const [pendingLessonUploads, setPendingLessonUploads] = useState(0);
  const [thumbnailUploadError, setThumbnailUploadError] = useState<string | null>(null);
  const [pptEditorTarget, setPptEditorTarget] = useState<{
    moduleClientId: string;
    lessonClientId: string;
  } | null>(null);
  const [pptEditorLoaded, setPptEditorLoaded] = useState(false);
  const [pptUploadError, setPptUploadError] = useState<string | null>(null);
  const originalModulesRef = useRef<CurriculumModule[]>([]);
  const originalCourseDetailsRef = useRef<string | null>(null);
  const originalOutcomesRequirementsRef = useRef<string | null>(null);
  const originalWeeklyPlanRef = useRef<string | null>(null);
  const originalStatusRef = useRef<string | null>(null);
  const [categories, setCategories] = useState<CourseCategory[]>([]);
  const [categorySearch, setCategorySearch] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [modules, setModules] = useState<CurriculumModule[]>([]);
  const [draggedModuleIndex, setDraggedModuleIndex] = useState<number | null>(null);
  const [draggedLesson, setDraggedLesson] = useState<{ moduleIndex: number; lessonIndex: number } | null>(null);
  const [newWeeklyTaskTitles, setNewWeeklyTaskTitles] = useState<Record<number, string>>({});
  const [newWeeklySelections, setNewWeeklySelections] = useState<
    Record<number, { moduleId: string; lessonId: string }>
  >({});
  const normalizedCategorySearch = categorySearch.trim().toLowerCase();
  const categoryGroups = categories
    .filter((category) => !category.parent_id)
    .map((parent) => {
      const parentMatches = parent.name.toLowerCase().includes(normalizedCategorySearch);
      const children = categories
        .filter((category) => category.parent_id === parent.id)
        .sort((a, b) => a.name.localeCompare(b.name));
      return {
        parent,
        children:
          !normalizedCategorySearch || parentMatches
            ? children
            : children.filter((child) =>
                child.name.toLowerCase().includes(normalizedCategorySearch),
              ),
        parentMatches,
      };
    })
    .filter(
      ({ children, parentMatches }) =>
        !normalizedCategorySearch || parentMatches || children.length > 0,
    );

  const lessonCount = modules.reduce((count, module) => count + module.lessons.length, 0);
  const savedModules = modules.filter(
    (module): module is CurriculumModule & { id: string } => Boolean(module.id),
  );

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

  const updateLessonContentUrl = (
    moduleClientId: string,
    lessonClientId: string,
    contentUrl: string,
  ) => {
    updateModules((current) =>
      current.map((module) =>
        module.clientId !== moduleClientId
          ? module
          : {
              ...module,
              lessons: module.lessons.map((lesson) =>
                lesson.clientId === lessonClientId ? { ...lesson, contentUrl } : lesson,
              ),
            },
      ),
    );
  };

  async function uploadLessonFile(
    file: File,
    target: { moduleClientId: string; lessonClientId: string },
    upload: (file: File) => Promise<string> = api.uploadCourseLessonFile,
    rethrowError = false,
  ) {
    setPendingLessonUploads((count) => count + 1);
    setPptUploadError(null);
    try {
      const contentUrl = await upload(file);
      updateLessonContentUrl(target.moduleClientId, target.lessonClientId, contentUrl);
    } catch (cause) {
      setPptUploadError(
        cause instanceof Error ? cause.message : "Could not upload the course file.",
      );
      if (rethrowError) throw cause;
    } finally {
      setPendingLessonUploads((count) => Math.max(0, count - 1));
    }
  }

  const moveModule = (fromIndex: number, toIndex: number) => {
    updateModules((current) => {
      if (toIndex < 0 || toIndex >= current.length || fromIndex === toIndex) return current;
      const next = [...current];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const moveLesson = (moduleIndex: number, fromIndex: number, toIndex: number) => {
    updateModules((current) =>
      current.map((module, index) => {
        if (index !== moduleIndex || toIndex < 0 || toIndex >= module.lessons.length || fromIndex === toIndex) {
          return module;
        }
        const lessons = [...module.lessons];
        const [moved] = lessons.splice(fromIndex, 1);
        lessons.splice(toIndex, 0, moved);
        return { ...module, lessons };
      }),
    );
  };

  useEffect(() => {
    let active = true;
    setEditingId(courseId);
    setStep(0);
    setCourse(isAdmin ? { ...emptyCourse, status: "Published" } : { ...emptyCourse });
    setModules([]);
    setPptEditorTarget(null);
    setPptUploadError(null);
    setNewWeeklyTaskTitles({});
    setNewWeeklySelections({});
    originalModulesRef.current = [];
    setCategories([]);
    setCategoryError(null);
    setLoadError(null);
    setSaveError(null);
    setSaveMessage(null);
    setReviewHistory([]);
    setReviewHistoryError(null);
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
            position: Number(module.position ?? moduleIndex + 1),
            title: String(module.title ?? ""),
            description: String(module.description ?? ""),
            open: true,
            lessons: (module.lessons ?? []).map((lesson, lessonIndex) => ({
              clientId: String(lesson.id ?? `${module.id}-lesson-${lessonIndex}`),
              id: String(lesson.id),
              position: Number(lesson.position ?? lessonIndex + 1),
              title: String(lesson.title ?? ""),
              type: isCurriculumLessonType(lesson.type) ? lesson.type : "Video",
              contentUrl: String(lesson.contentUrl ?? ""),
              notesText: String(lesson.notesText ?? ""),
              xpReward: Number(lesson.xpReward ?? 0),
              commentsEnabled: Boolean(lesson.comments_enabled),
              open: false,
            })),
          }));
          const level = courseLevels.find((value) => value === data?.level) ?? "Fundamental";
          const status = courseStatuses.find((value) => value === data?.status) ?? "Draft";
          const loadedCourse = {
            title: String(data?.title ?? ""),
            summary: String(data?.summary ?? ""),
            description: String(data?.description ?? ""),
            language: String(data?.language ?? "English"),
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
            certificatePrice: String(data?.certificate_price ?? 0),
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
          if (api.getCourseReviewHistory && data?.id) {
            void api
              .getCourseReviewHistory(String(data.id))
              .then((history) => {
                if (active) setReviewHistory(history);
              })
              .catch((cause: unknown) => {
                if (active) {
                  setReviewHistoryError(
                    cause instanceof Error
                      ? cause.message
                      : "Could not load course review history.",
                  );
                }
              });
          }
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
  }, [api, courseId, isAdmin]);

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

    const persistedModules = modules.filter(
      (module): module is CurriculumModule & { id: string } =>
        typeof module.id === "string" && Boolean(module.id),
    );
    const originalPersistedModuleIds = originalModulesRef.current
      .filter((module) => modules.some((current) => current.id === module.id))
      .map((module) => module.id)
      .filter((id): id is string => Boolean(id));
    const currentPersistedModuleIds = persistedModules.map((module) => module.id);
    const newModuleBeforePersisted = modules.some(
      (module, index) =>
        !module.id && modules.slice(index + 1).some((nextModule) => Boolean(nextModule.id)),
    );
    const modulesNeedPositionStaging =
      newModuleBeforePersisted ||
      JSON.stringify(currentPersistedModuleIds) !== JSON.stringify(originalPersistedModuleIds);
    if (modulesNeedPositionStaging) {
      for (const [temporaryIndex, module] of persistedModules.entries()) {
        await api.updateTutorModule(module.id, {
          position: 1_000_000 + temporaryIndex,
        });
      }
    }

    const savedModules: CurriculumModule[] = [];
    for (const [moduleIndex, currentModule] of modules.entries()) {
      const originalModule = originalModulesRef.current.find(
        (module) => module.id === currentModule.id,
      );
      const modulePayload = {
        title: currentModule.title.trim(),
        description: currentModule.description.trim(),
        position: moduleIndex + 1,
      };
      const moduleChanges: Record<string, unknown> = {};
      if (!originalModule || originalModule.title.trim() !== modulePayload.title) {
        moduleChanges.title = modulePayload.title;
      }
      if (!originalModule || originalModule.description.trim() !== modulePayload.description) {
        moduleChanges.description = modulePayload.description;
      }
      if (
        !originalModule ||
        modulesNeedPositionStaging ||
        originalModule.position !== modulePayload.position
      ) {
        moduleChanges.position = modulePayload.position;
      }
      let savedModule: { id?: unknown } | null = originalModule ?? currentModule;
      if (currentModule.id) {
        if (Object.keys(moduleChanges).length > 0) {
          const response = await api.updateTutorModule(currentModule.id, moduleChanges);
          savedModule = response?.module ?? response ?? savedModule;
        }
      } else {
        const response = await api.createTutorModule(courseId, modulePayload);
        savedModule = response?.module ?? response;
      }
      const moduleId = String(savedModule?.id ?? currentModule.id ?? "");
      if (!moduleId)
        throw new Error(`The API did not return an ID for module "${modulePayload.title}".`);
      const moduleWithId = {
        ...currentModule,
        id: moduleId,
        position: modulePayload.position,
      };
      if (!currentModule.id) {
        setModules((current) =>
          current.map((module) =>
            module.clientId === currentModule.clientId ? moduleWithId : module,
          ),
        );
      }

      for (const originalLesson of originalModule?.lessons ?? []) {
        if (
          modules.some((module) => module.lessons.some((lesson) => lesson.id === originalLesson.id)) ||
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
      const persistedLessons = currentModule.lessons.filter(
        (lesson) => typeof lesson.id === "string" && lesson.id,
      );
      const currentPersistedLessonIds = persistedLessons.map((lesson) => lesson.id);
      const originalPersistedLessonIds = (originalModule?.lessons ?? [])
        .filter((lesson) => currentPersistedLessonIds.includes(lesson.id))
        .map((lesson) => lesson.id);
      const newLessonBeforePersisted = currentModule.lessons.some(
        (lesson, index) =>
          !lesson.id && currentModule.lessons.slice(index + 1).some((nextLesson) => Boolean(nextLesson.id)),
      );
      const lessonsNeedPositionStaging =
        newLessonBeforePersisted ||
        JSON.stringify(currentPersistedLessonIds) !== JSON.stringify(originalPersistedLessonIds);
      if (lessonsNeedPositionStaging) {
        for (const [temporaryIndex, lesson] of persistedLessons.entries()) {
          if (!lesson.id) continue;
          await api.updateTutorLesson(lesson.id, {
            position: 1_000_000 + temporaryIndex,
          });
        }
      }
      for (const [lessonIndex, currentLesson] of currentModule.lessons.entries()) {
        const originalLesson = originalModule?.lessons.find(
          (lesson) => lesson.id === currentLesson.id,
        );
        const title = currentLesson.title.trim();
        const notesText = currentLesson.notesText.trim();
        const contentUrl = currentLesson.contentUrl.trim();
        const lessonPosition = lessonIndex + 1;
        const lessonPayload = {
          title,
          position: lessonPosition,
          type: currentLesson.type,
          notes: notesText ? { text: notesText } : {},
          content_url: contentUrl || null,
          xp_value: currentLesson.xpReward,
          comments_enabled: currentLesson.commentsEnabled,
        };
        const lessonChanges: Record<string, unknown> = {};
        if (!originalLesson || originalLesson.title.trim() !== title) {
          lessonChanges.title = title;
        }
        if (
          !originalLesson ||
          lessonsNeedPositionStaging ||
          originalLesson.position !== lessonPosition
        ) {
          lessonChanges.position = lessonPosition;
        }
        if (!originalLesson || originalLesson.type !== currentLesson.type) {
          lessonChanges.type = currentLesson.type;
        }
        if (!originalLesson || originalLesson.notesText.trim() !== notesText) {
          lessonChanges.notes = lessonPayload.notes;
        }
        if (!originalLesson || originalLesson.commentsEnabled !== currentLesson.commentsEnabled) {
          lessonChanges.comments_enabled = currentLesson.commentsEnabled;
        }
        if (!originalLesson || originalLesson.contentUrl.trim() !== contentUrl) {
          lessonChanges.content_url = lessonPayload.content_url;
        }
        if (!originalLesson) {
          lessonChanges.xp_value = currentLesson.xpReward;
        }
        let savedLesson: { id?: unknown } | null = originalLesson ?? currentLesson;
        if (currentLesson.id) {
          if (Object.keys(lessonChanges).length > 0) {
            const response = await api.updateTutorLesson(currentLesson.id, lessonChanges);
            savedLesson = response?.lesson ?? response ?? savedLesson;
          }
        } else {
          const response = await api.createTutorLesson(moduleId, lessonPayload);
          savedLesson = response?.lesson ?? response;
        }
        const lessonId = String(savedLesson?.id ?? currentLesson.id ?? "");
        if (!lessonId)
          throw new Error(`The API did not return an ID for lesson "${lessonPayload.title}".`);
        const lessonWithId = {
          ...currentLesson,
          id: lessonId,
          position: lessonPosition,
        };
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

    const language = course.language.trim();
    if (!language || language.length > 100) {
      throw new Error("Enter a course language using 1 to 100 characters.");
    }

    const certificatePrice = Number(course.certificatePrice);
    if (
      !course.certificatePrice.trim() ||
      !Number.isInteger(certificatePrice) ||
      certificatePrice < 0 ||
      certificatePrice > 10_000_000 ||
      (certificatePrice > 0 && certificatePrice < 500)
    ) {
      throw new Error("Certificate price must be 0 or a whole number of at least UGX 500.");
    }
    if (course.certificateEnabled && price === 0 && certificatePrice < 500) {
      throw new Error("Free courses offering certificates need a tutor-set fee of at least UGX 500.");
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
      language,
      thumbnail_url: course.thumbnailUrl.trim() || null,
      level: course.level,
      category_id: course.categoryId || null,
      price,
      currency: course.currency.trim() || null,
      certificate: course.certificateEnabled,
      certificate_price: course.certificateEnabled && price === 0 ? certificatePrice : 0,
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
    if (
      saving ||
      thumbnailUploading ||
      pendingLessonUploads > 0 ||
      Boolean(pptEditorTarget) ||
      loadingCourse ||
      loadError ||
      nextStep === step
    )
      return;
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
    if (!editingId || saving || pendingLessonUploads > 0 || pptEditorTarget) return;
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
        if (api.getCourseReviewHistory) {
          setReviewHistory(await api.getCourseReviewHistory(editingId));
          setReviewHistoryError(null);
        }
        setSaveMessage(
          status === "Pending Approval"
            ? "Submitted for admin approval. Students cannot access it until it is approved."
            : "Status saved.",
        );
      } else {
        setSaveMessage(
          course.status === "Pending Approval"
            ? "This course is waiting for admin approval."
            : "Status saved.",
        );
      }
      onComplete?.();
    } catch (cause) {
      console.error("Could not save course status:", cause);
      setSaveError(cause instanceof Error ? cause.message : "Could not save the course status.");
    } finally {
      setSaving(false);
    }
  }

  const hasPreviousApproval = reviewHistory.some((review) => review.action === "approved");

  if (loadingCourse) {
    return <TutorPageSkeleton variant="builder" />;
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] px-1 pb-24 sm:px-2 lg:pb-8">
      <div className="flex flex-col gap-4 md:flex-row md:gap-6">
        <fieldset
          disabled={saving || pendingLessonUploads > 0 || Boolean(pptEditorTarget)}
          aria-busy={saving || pendingLessonUploads > 0}
          className="min-w-0 flex-1 border-0 p-0"
        >
          <legend className="sr-only">Course builder fields</legend>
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
                      disabled={
                        saving ||
                        thumbnailUploading ||
                        pendingLessonUploads > 0 ||
                        Boolean(pptEditorTarget) ||
                        loadingCourse ||
                        Boolean(loadError)
                      }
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

                <label className="flex flex-col gap-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">
                    Language of instruction
                  </span>
                  <input
                    list="course-language-options"
                    value={course.language}
                    onChange={(event) => update("language", event.target.value)}
                    maxLength={100}
                    placeholder="e.g. English"
                    className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                  />
                  <datalist id="course-language-options">
                    {courseLanguages.map((language) => <option key={language} value={language} />)}
                  </datalist>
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

                {course.certificateEnabled && Number(course.price) === 0 && (
                  <label className="flex max-w-md flex-col gap-2 md:col-span-2">
                    <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">
                      Certificate fee (UGX)
                    </span>
                    <input
                      type="number"
                      min="500"
                      max="10000000"
                      step="1"
                      value={course.certificatePrice}
                      onChange={(event) => update("certificatePrice", event.target.value)}
                      className="w-full rounded-lg border border-[#e5e7eb] bg-white px-4 py-3 text-[15px] text-[#1f2937] outline-none focus:border-[#00c17a] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                    />
                    <span className="text-xs text-[#6b7280] dark:text-[#a6b8aa]">
                      Certificate download requires this fee. Paid courses include their
                      certificate in the course price.
                    </span>
                  </label>
                )}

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

                <div className="flex flex-col gap-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">Category</span>
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]"
                    />
                    <input
                      type="search"
                      aria-label="Search course categories"
                      value={categorySearch}
                      onChange={(event) => setCategorySearch(event.target.value)}
                      placeholder="Search categories..."
                      className="h-11 w-full rounded-lg border border-[#e5e7eb] bg-white pl-10 pr-4 text-sm text-[#1f2937] outline-none placeholder:text-[#9ca3af] focus:border-[#00c17a] focus:ring-[3px] focus:ring-[#00c17a]/10 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                    />
                  </div>
                  <Select
                    value={course.categoryId || "none"}
                    onValueChange={(value) => update("categoryId", value === "none" ? "" : value)}
                  >
                    <SelectTrigger
                      aria-label="Course category"
                      className="h-12 rounded-lg border-[#e5e7eb] bg-white px-4 text-[15px] text-[#1f2937] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No category</SelectItem>
                      {course.categoryId &&
                        !categories.some((category) => category.id === course.categoryId) && (
                          <SelectItem value={course.categoryId}>Current category</SelectItem>
                        )}
                      {categoryGroups.length ? (
                        categoryGroups.map(({ parent, children }) =>
                          children.length > 0 ? (
                            <SelectGroup key={parent.id}>
                              <SelectLabel>{parent.name}</SelectLabel>
                              {children.map((subcategory) => (
                                <SelectItem key={subcategory.id} value={subcategory.id}>
                                  {subcategory.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          ) : (
                            <SelectItem key={parent.id} value={parent.id}>
                              {parent.name}
                            </SelectItem>
                          ),
                        )
                      ) : (
                        <SelectGroup>
                          <SelectLabel>No categories match your search.</SelectLabel>
                        </SelectGroup>
                      )}
                    </SelectContent>
                  </Select>
                  {categoryError && (
                    <span role="alert" className="text-xs text-red-600">
                      Categories unavailable: {categoryError}
                    </span>
                  )}
                </div>

                <label className="flex flex-col gap-2">
                  <span className="text-sm text-[#1f2937] dark:text-[#e5e7eb]">Level</span>
                  <Select
                    value={course.level}
                    onValueChange={(value) => {
                      const level = courseLevels.find((candidate) => candidate === value);
                      if (level) update("level", level);
                    }}
                  >
                    <SelectTrigger
                      aria-label="Course level"
                      className="h-12 rounded-lg border-[#e5e7eb] bg-white px-4 text-[15px] text-[#1f2937] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {courseLevels.map((level) => (
                        <SelectItem key={level} value={level}>
                          {level}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
                  <Select
                    value={course.currency || "none"}
                    onValueChange={(value) => update("currency", value === "none" ? "" : value)}
                  >
                    <SelectTrigger
                      aria-label="Course currency"
                      className="h-12 rounded-lg border-[#e5e7eb] bg-white px-4 text-[15px] text-[#1f2937] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                    >
                      <SelectValue placeholder="Select a currency" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Select a currency</SelectItem>
                      {course.currency &&
                        !courseCurrencies.some((currency) => currency.code === course.currency) && (
                          <SelectItem value={course.currency}>{course.currency}</SelectItem>
                        )}
                      {courseCurrencies.map((currency) => (
                        <SelectItem key={currency.code} value={currency.code}>
                          {currency.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
                  {modules.length === 0 && (
                    <p className="rounded-lg border border-dashed border-[#e5e7eb] px-4 py-6 text-center text-sm text-[#6b7280] dark:border-[#293b30] dark:text-[#a6b8aa]">
                      This course has no modules yet.
                    </p>
                  )}
                  {modules.map((module, moduleIndex) => (
                    <div
                      key={module.clientId}
                      onDragOver={(event) => {
                        if (draggedModuleIndex !== null) event.preventDefault();
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (draggedModuleIndex !== null) moveModule(draggedModuleIndex, moduleIndex);
                        setDraggedModuleIndex(null);
                      }}
                      className={`overflow-hidden rounded-xl border transition dark:border-[#293b30] ${
                        draggedModuleIndex === moduleIndex
                          ? "border-[#00c17a] bg-[#f0fdf4] dark:bg-[#17251d]"
                          : "border-[#e5e7eb]"
                      }`}
                    >
                      <div
                        className={`flex items-center gap-3 px-4 py-3 ${
                          module.open ? "border-b border-[#e5e7eb] dark:border-[#293b30]" : ""
                        } hover:bg-[#f9fafb] dark:hover:bg-[#17251d]`}
                      >
                        <button
                          type="button"
                          draggable
                          aria-label={`Drag module ${moduleIndex + 1} to reorder`}
                          title="Drag to reorder modules"
                          onDragStart={(event) => {
                            event.stopPropagation();
                            setDraggedModuleIndex(moduleIndex);
                            event.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => setDraggedModuleIndex(null)}
                          onClick={(event) => event.stopPropagation()}
                          className="shrink-0 cursor-grab touch-none text-[#9ca3af] active:cursor-grabbing"
                        >
                          <GripVertical className="h-4 w-4" />
                        </button>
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
                          disabled={moduleIndex === 0}
                          aria-label={`Move module ${moduleIndex + 1} up`}
                          onClick={() => moveModule(moduleIndex, moduleIndex - 1)}
                          className="rounded p-1 text-[#9ca3af] hover:bg-[#e5e7eb] disabled:opacity-30 dark:hover:bg-[#293b30]"
                        >
                          <ChevronUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={moduleIndex === modules.length - 1}
                          aria-label={`Move module ${moduleIndex + 1} down`}
                          onClick={() => moveModule(moduleIndex, moduleIndex + 1)}
                          className="rounded p-1 text-[#9ca3af] hover:bg-[#e5e7eb] disabled:opacity-30 dark:hover:bg-[#293b30]"
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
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
                              onDragOver={(event) => {
                                if (draggedLesson?.moduleIndex === moduleIndex) event.preventDefault();
                              }}
                              onDrop={(event) => {
                                if (draggedLesson?.moduleIndex !== moduleIndex) return;
                                event.preventDefault();
                                event.stopPropagation();
                                moveLesson(moduleIndex, draggedLesson.lessonIndex, lessonIndex);
                                setDraggedLesson(null);
                              }}
                              className={`overflow-hidden rounded-lg transition dark:bg-[#17251d] ${
                                draggedLesson?.moduleIndex === moduleIndex &&
                                draggedLesson.lessonIndex === lessonIndex
                                  ? "bg-[#e6f7f0] dark:bg-[#1e3328]"
                                  : "bg-[#f9fafb]"
                              }`}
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
                                  draggable
                                  aria-label={`Drag lesson ${lessonIndex + 1} to reorder`}
                                  title="Drag to reorder lessons"
                                  onDragStart={(event) => {
                                    event.stopPropagation();
                                    setDraggedLesson({ moduleIndex, lessonIndex });
                                    event.dataTransfer.effectAllowed = "move";
                                  }}
                                  onDragEnd={() => setDraggedLesson(null)}
                                  onClick={(event) => event.stopPropagation()}
                                  className="shrink-0 cursor-grab touch-none text-[#9ca3af] active:cursor-grabbing"
                                >
                                  <GripVertical className="h-4 w-4" />
                                </button>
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
                                  disabled={lessonIndex === 0}
                                  aria-label={`Move lesson ${lessonIndex + 1} up`}
                                  onClick={() =>
                                    updateModules((items) =>
                                      items.map((item, index) => {
                                        if (index !== moduleIndex) return item;
                                        const lessons = [...item.lessons];
                                        [lessons[lessonIndex - 1], lessons[lessonIndex]] =
                                          [lessons[lessonIndex], lessons[lessonIndex - 1]];
                                        return { ...item, lessons };
                                      }),
                                    )
                                  }
                                  className="rounded p-1 text-[#9ca3af] hover:bg-[#e5e7eb] disabled:opacity-30 dark:hover:bg-[#293b30]"
                                >
                                  <ChevronUp className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={lessonIndex === module.lessons.length - 1}
                                  aria-label={`Move lesson ${lessonIndex + 1} down`}
                                  onClick={() =>
                                    updateModules((items) =>
                                      items.map((item, index) => {
                                        if (index !== moduleIndex) return item;
                                        const lessons = [...item.lessons];
                                        [lessons[lessonIndex], lessons[lessonIndex + 1]] =
                                          [lessons[lessonIndex + 1], lessons[lessonIndex]];
                                        return { ...item, lessons };
                                      }),
                                    )
                                  }
                                  className="rounded p-1 text-[#9ca3af] hover:bg-[#e5e7eb] disabled:opacity-30 dark:hover:bg-[#293b30]"
                                >
                                  <ChevronDown className="h-4 w-4" />
                                </button>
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
                                  <Select
                                    value={lesson.type}
                                    onValueChange={(value) => {
                                      const type = curriculumLessonTypes.find(
                                        (candidate) => candidate === value,
                                      );
                                      if (!type) return;
                                      updateModules((items) =>
                                        items.map((item, index) =>
                                          index === moduleIndex
                                            ? {
                                                ...item,
                                                lessons: item.lessons.map((entry, entryIndex) =>
                                                  entryIndex === lessonIndex
                                                    ? { ...entry, type }
                                                    : entry,
                                                ),
                                              }
                                            : item,
                                        ),
                                      );
                                    }}
                                  >
                                    <SelectTrigger
                                      aria-label={`Module ${moduleIndex + 1}, lesson ${lessonIndex + 1} type`}
                                      className="h-10 rounded-lg border-[#e5e7eb] bg-white text-sm dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                                    >
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {curriculumLessonTypes.map((type) => (
                                        <SelectItem key={type} value={type}>
                                          {type}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  {lesson.type === "Text" ? (
                                    <RichTextEditor
                                      value={lesson.notesText}
                                      label={`Module ${moduleIndex + 1}, lesson ${lessonIndex + 1} text content`}
                                      disabled={
                                        saving ||
                                        pendingLessonUploads > 0 ||
                                        Boolean(pptEditorTarget)
                                      }
                                      onChange={(html) =>
                                        updateModules((items) =>
                                          items.map((item, index) =>
                                            index === moduleIndex
                                              ? {
                                                  ...item,
                                                  lessons: item.lessons.map((entry, entryIndex) =>
                                                    entryIndex === lessonIndex
                                                      ? { ...entry, notesText: html }
                                                      : entry,
                                                  ),
                                                }
                                              : item,
                                          ),
                                        )
                                      }
                                    />
                                  ) : (
                                    <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
                                      {(lesson.type === "PPT" || lesson.type === "Word") && (
                                        <>
                                          <label className="flex cursor-pointer flex-col gap-1 rounded-lg border border-dashed border-emerald-600/50 px-3 py-2 text-sm text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950 sm:col-span-2">
                                            <span className="font-semibold">
                                              Upload existing {lesson.type === "PPT" ? "PowerPoint" : "Word"} file
                                            </span>
                                            <span className="text-xs opacity-75">
                                              {lesson.type === "PPT" ? ".ppt or .pptx" : ".doc or .docx"}; maximum 100 MB
                                            </span>
                                            <input
                                              type="file"
                                              accept={lesson.type === "PPT" ? ".ppt,.pptx" : ".doc,.docx"}
                                              className="sr-only"
                                              onChange={(event) => {
                                                const input = event.currentTarget;
                                                const file = input.files?.[0];
                                                input.value = "";
                                                if (file) {
                                                  void uploadLessonFile(file, {
                                                    moduleClientId: module.clientId,
                                                    lessonClientId: lesson.clientId,
                                                  });
                                                }
                                              }}
                                            />
                                          </label>
                                          {lesson.type === "PPT" && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setPptEditorLoaded(true);
                                            setPptEditorTarget({
                                              moduleClientId: module.clientId,
                                              lessonClientId: lesson.clientId,
                                            });
                                          }}
                                          className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 sm:col-span-2"
                                        >
                                          Create presentation (editor)
                                        </button>
                                          )}
                                        </>
                                      )}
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
                                        className="min-w-0 rounded-lg border border-[#e5e7eb] bg-white px-3 py-2 text-sm dark:border-[#293b30] dark:bg-[#111b16] dark:text-white sm:col-span-2"
                                      />
                                    </div>
                                  )}
                                  {lesson.type !== "Text" && (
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
                                  )}
                                  <label className="flex items-start gap-2 rounded-lg border border-[#e5e7eb] px-3 py-2 text-sm dark:border-[#293b30]">
                                    <input
                                      type="checkbox"
                                      checked={lesson.commentsEnabled}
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
                                                          commentsEnabled: event.target.checked,
                                                        }
                                                      : entry,
                                                  ),
                                                }
                                              : item,
                                          ),
                                        )
                                      }
                                      aria-label={`Module ${moduleIndex + 1}, lesson ${lessonIndex + 1} enable comments`}
                                      className="mt-0.5 accent-[#00a86b]"
                                    />
                                    <span>
                                      <span className="block font-medium">Enable lesson comments</span>
                                      <span className="block text-xs text-[#6b7280] dark:text-[#a3b3a7]">
                                        Allow enrolled students to discuss this lesson.
                                      </span>
                                    </span>
                                  </label>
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
                                            clientId: `lesson-${crypto.randomUUID()}`,
                                            title: "New lesson",
                                            type: "Video",
                                            contentUrl: "",
                                            notesText: "",
                                            xpReward: 0,
                                            commentsEnabled: false,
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
                          clientId: `module-${crypto.randomUUID()}`,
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
                          <Select
                            value={newWeeklySelections[weekIndex]?.moduleId || "none"}
                            disabled={savedModules.length === 0}
                            onValueChange={(value) =>
                              setNewWeeklySelections((current) => ({
                                ...current,
                                [weekIndex]: {
                                  moduleId: value === "none" ? "" : value,
                                  lessonId: "",
                                },
                              }))
                            }
                          >
                            <SelectTrigger
                              aria-label={`Week ${week.week_number} curriculum module`}
                              className="h-10 min-w-0 rounded-lg border-[#e5e7eb] bg-white text-sm text-[#1f2937] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                            >
                              <SelectValue placeholder="Choose a module" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Choose a module</SelectItem>
                              {savedModules.map((module) => (
                                <SelectItem key={module.id} value={module.id}>
                                  {module.title}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Select
                            value={newWeeklySelections[weekIndex]?.lessonId || "whole-module"}
                            disabled={!newWeeklySelections[weekIndex]?.moduleId}
                            onValueChange={(value) =>
                              setNewWeeklySelections((current) => ({
                                ...current,
                                [weekIndex]: {
                                  moduleId: current[weekIndex]?.moduleId ?? "",
                                  lessonId: value === "whole-module" ? "" : value,
                                },
                              }))
                            }
                          >
                            <SelectTrigger
                              aria-label={`Week ${week.week_number} curriculum lesson`}
                              className="h-10 min-w-0 rounded-lg border-[#e5e7eb] bg-white text-sm text-[#1f2937] disabled:opacity-50 dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                            >
                              <SelectValue placeholder="Whole module" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="whole-module">Whole module</SelectItem>
                              {modules
                                .find(
                                  (module) =>
                                    module.id === newWeeklySelections[weekIndex]?.moduleId,
                                )
                                ?.lessons.filter(
                                  (lesson): lesson is CurriculumLesson & { id: string } =>
                                    Boolean(lesson.id),
                                )
                                .map((lesson) => (
                                  <SelectItem key={lesson.id} value={lesson.id}>
                                    {lesson.title}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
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
                      <Select
                        value={course.status}
                        disabled={
                          !isAdmin && course.status === "Pending Approval" && !hasPreviousApproval
                        }
                        onValueChange={(value) => {
                          const status = courseStatuses.find((candidate) => candidate === value);
                          if (status) update("status", status);
                        }}
                      >
                        <SelectTrigger
                          aria-label="Course status"
                          className="h-12 rounded-lg border-[#e5e7eb] bg-white px-4 text-[15px] text-[#1f2937] dark:border-[#293b30] dark:bg-[#111b16] dark:text-white"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {courseStatuses.map((status) => (
                            <SelectItem
                              key={status}
                              value={status}
                              disabled={
                                (status === "Pending Approval" && !isAdmin) ||
                                (status === "Published" &&
                                  isAdmin &&
                                  originalStatusRef.current === "Pending Approval")
                              }
                            >
                              {status === "Published" &&
                              isAdmin &&
                              originalStatusRef.current === "Pending Approval"
                                ? "Published (use review rubric)"
                                : status === "Published" && !isAdmin
                                  ? hasPreviousApproval
                                    ? "Publish (already approved)"
                                    : "Submit for approval"
                                  : status === "Pending Approval" && isAdmin
                                    ? "Pending approval"
                                    : status}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </label>
                    {isAdmin && course.status === "Published" && (
                      <p className="mt-2 max-w-xl text-sm text-emerald-700 dark:text-emerald-300">
                        Admin-created courses can be published immediately and do not enter the
                        tutor approval queue.
                      </p>
                    )}
                    {isAdmin && originalStatusRef.current === "Pending Approval" && (
                      <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                        Use the review rubric to approve and publish this submission.
                      </p>
                    )}
                    {course.status === "Pending Approval" && !isAdmin && !hasPreviousApproval && (
                      <p className="mt-2 max-w-xl text-sm text-amber-700 dark:text-amber-300">
                        Your course is waiting for admin review. You can keep editing its content;
                        changes remain pending until approval.
                      </p>
                    )}
                    {hasPreviousApproval && !isAdmin && (
                      <p className="mt-2 max-w-xl text-sm text-emerald-700 dark:text-emerald-300">
                        This course has already been approved.{" "}
                        {course.status === "Pending Approval"
                          ? "You can republish it without another review, or continue editing its content."
                          : "Publishing it again does not require another review."}
                      </p>
                    )}
                    {!isAdmin && editingId && (
                      <section
                        className="mt-5 max-w-2xl rounded-lg border border-[#e5e7eb] p-4 dark:border-[#293b30]"
                        aria-labelledby="course-review-history-title"
                      >
                        <h3
                          id="course-review-history-title"
                          className="text-sm font-semibold text-[#1f2937] dark:text-white"
                        >
                          Review history
                        </h3>
                        {reviewHistoryError && (
                          <p role="alert" className="mt-2 text-sm text-red-600">
                            {reviewHistoryError}
                          </p>
                        )}
                        {reviewHistory.length ? (
                          <ol className="mt-3 space-y-3">
                            {reviewHistory.map((review) => (
                              <li
                                key={review.id}
                                className="border-t border-[#edf0ed] pt-3 first:border-0 first:pt-0 dark:border-[#293b30]"
                              >
                                <p className="text-sm font-medium text-[#344239] dark:text-[#d1d5db]">
                                  {review.action === "submitted"
                                    ? "Submitted for review"
                                    : review.action === "approved"
                                      ? "Approved"
                                      : "Changes requested"}
                                  <span className="ml-2 font-normal text-[#66736b] dark:text-[#a6b8aa]">
                                    {new Date(review.created_at).toLocaleString()}
                                  </span>
                                </p>
                                {review.feedback && (
                                  <p className="mt-1 whitespace-pre-wrap text-sm text-[#66736b] dark:text-[#a6b8aa]">
                                    {review.feedback}
                                  </p>
                                )}
                              </li>
                            ))}
                          </ol>
                        ) : (
                          !reviewHistoryError && (
                            <p className="mt-2 text-sm text-[#66736b] dark:text-[#a6b8aa]">
                              No review decisions have been recorded for this course.
                            </p>
                          )
                        )}
                      </section>
                    )}
                    <button
                      type="button"
                      onClick={() => void saveFinalStatus()}
                      disabled={
                        saving ||
                        pendingLessonUploads > 0 ||
                        Boolean(pptEditorTarget) ||
                        loadingCourse ||
                        Boolean(loadError) ||
                        !editingId
                      }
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
                      ) : isAdmin &&
                        originalStatusRef.current === "Pending Approval" &&
                        course.status === "Published" ? (
                        "Approve and publish"
                      ) : course.status === "Published" && !isAdmin ? (
                        hasPreviousApproval ? (
                          "Publish course"
                        ) : (
                          "Submit for approval"
                        )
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
              {pendingLessonUploads > 0 && (
                <p
                  role="status"
                  className="text-right text-xs text-[#047857] dark:text-emerald-300"
                >
                  Uploading course file; navigation is paused.
                </p>
              )}
              {step < steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => void goToStep(Math.min(step + 1, steps.length - 1))}
                  disabled={
                    saving ||
                    thumbnailUploading ||
                    pendingLessonUploads > 0 ||
                    Boolean(pptEditorTarget) ||
                    loadingCourse ||
                    Boolean(loadError)
                  }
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
        </fieldset>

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
          {/*
          <AdSenseSlot placement="vertical" className="mt-6 hidden md:block" />
          */}
        </aside>
      </div>
      {pptEditorLoaded && (
        <Suspense fallback={<div className="fixed inset-0 z-[100] bg-black/40" aria-busy="true" />}>
          <PptEditor
            open={Boolean(pptEditorTarget)}
            onClose={() => setPptEditorTarget(null)}
            onSave={async (file) => {
              if (!pptEditorTarget) return;
              await uploadLessonFile(file, pptEditorTarget, api.uploadPptPresentation, true);
            }}
          />
        </Suspense>
      )}
      {pptUploadError && (
        <p role="alert" className="fixed bottom-4 left-1/2 z-[110] -translate-x-1/2 rounded-lg bg-red-600 px-4 py-2 text-sm text-white shadow-xl">
          {pptUploadError}
        </p>
      )}
    </div>
  );
}
