// apps/student/src/routes/student.explore.tsx
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  Clock,
  Filter,
  Play,
  Search,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CourseThumb } from "@/components/course-thumb";
import { StudentCoursesSkeleton } from "@/components/student-courses-skeleton";
import {
  getCategories,
  getCourseCatalogStats,
  getCourses,
  getLocalWishlistCourses,
  getMyEnrollments,
  toggleLocalWishlist,
  type Course,
  type CourseCategory,
} from "@/lib/api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/student/explore")({
  component: Explore,
  pendingComponent: StudentCoursesSkeleton,
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q : "",
  }),
});

// Types
const levels = ["Any level", "General", "Beginner", "Intermediate", "Advanced"];
const sortOptions = ["Newest", "Title A-Z"];
type CourseTab = "my-courses" | "all" | "saved" | "recommended";

function Explore() {
  const routeSearch = Route.useSearch();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseCategories, setCourseCategories] = useState<CourseCategory[]>([]);
  const [filteredCourses, setFilteredCourses] = useState<Course[]>([]);
  const [enrolledSlugs, setEnrolledSlugs] = useState<Set<string>>(new Set());
  const [cat, setCat] = useState("All");
  const [subcategory, setSubcategory] = useState("");
  const [level, setLevel] = useState("Any level");
  const [q, setQ] = useState(routeSearch.q);
  const [sortBy, setSortBy] = useState("Newest");
  const [activeTab, setActiveTab] = useState<CourseTab>("my-courses");
  const [savedSlugs, setSavedSlugs] = useState<Set<string>>(new Set());
  const [showFilters, setShowFilters] = useState(true);
  const [loading, setLoading] = useState(true);
  const [enrollmentsLoading, setEnrollmentsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [courseStatsError, setCourseStatsError] = useState<string | null>(null);
  const courseCategoryNames = useRef<Map<string, string>>(new Map());
  const categoriesById = useMemo(
    () => new Map(courseCategories.map((category) => [category.id, category])),
    [courseCategories],
  );
  const mainCategories = useMemo(
    () =>
      courseCategories
        .filter((category) => !category.parent_id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [courseCategories],
  );
  const subcategories = useMemo(
    () =>
      courseCategories
        .filter((category) => category.parent_id === cat)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [courseCategories, cat],
  );
  const selectedCategory = categoriesById.get(cat);
  const selectedSubcategory = categoriesById.get(subcategory);

  useEffect(() => {
    setQ(routeSearch.q);
  }, [routeSearch.q]);

  useEffect(() => {
    let active = true;

    async function loadCourseStats(courses: Course[]) {
      let failedCourseStats = false;
      const coursesWithStats = await Promise.all(
        courses.map(async (course) => {
          if (!course.id || course.lessons > 0) return course;
          try {
            const stats = await getCourseCatalogStats(course.id);
            const lessonCount = course.lessons > 0 ? course.lessons : stats.lessonCount;
            return {
              ...course,
              lessons: lessonCount,
              duration: course.duration || stats.duration,
              raw: { ...course.raw, total_lessons: lessonCount },
            };
          } catch (cause) {
            failedCourseStats = true;
            console.error(`Could not load lesson details for course ${course.id}:`, cause);
            return course;
          }
        }),
      );
      if (!active) return;
      const coursesById = new Map(coursesWithStats.map((course) => [course.id, course]));
      setCourses((current) =>
        current.map((course) => {
          const enriched = coursesById.get(course.id);
          if (!enriched) return course;
          return {
            ...course,
            lessons: enriched.lessons,
            duration: enriched.duration,
            raw: { ...course.raw, total_lessons: enriched.lessons },
          };
        }),
      );
      if (failedCourseStats) setCourseStatsError("Some course lesson details could not be loaded.");
    }

    async function loadCourses() {
      try {
        const availableCourses = await getCourses();
        if (!active) return;
        setCourses(
          availableCourses.map((course) => {
            const categoryId = String(course.raw?.category_id ?? "");
            const categoryName = courseCategoryNames.current.get(categoryId);
            return categoryName ? { ...course, category: categoryName } : course;
          }),
        );
        setSavedSlugs(new Set(getLocalWishlistCourses().map((course) => course.slug)));
        void loadCourseStats(availableCourses);

        void getMyEnrollments(availableCourses)
          .then((enrollments) => {
            if (active) {
              setEnrolledSlugs(
                new Set(
                  enrollments.flatMap((enrollment) =>
                    enrollment.course ? [enrollment.course.slug] : [],
                  ),
                ),
              );
            }
          })
          .catch((cause: unknown) => {
            if (active)
              setError(cause instanceof Error ? cause.message : "Could not load your enrollments.");
          })
          .finally(() => {
            if (active) setEnrollmentsLoading(false);
          });

        void getCategories()
          .then((categories) => {
            if (!active) return;
            setCourseCategories(categories);
            courseCategoryNames.current = new Map(
              categories.map((category) => [category.id, category.name]),
            );
            setCourses((current) =>
              current.map((course) => {
                const categoryId = String(course.raw?.category_id ?? "");
                const categoryName = courseCategoryNames.current.get(categoryId);
                return categoryName ? { ...course, category: categoryName } : course;
              }),
            );
          })
          .catch((cause: unknown) => {
            if (active)
              setCategoryError(
                cause instanceof Error ? cause.message : "Could not load course categories.",
              );
          });
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load courses.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadCourses();
    return () => {
      active = false;
    };
  }, []);

  // Filter and sort courses
  useEffect(() => {
    let filtered = [...courses];

    // Search filter
    if (q) {
      const query = q.toLowerCase();
      filtered = filtered.filter((c) => {
        const categoryId = String(c.raw?.category_id ?? "");
        const courseCategory = categoriesById.get(categoryId);
        const parentCategory = courseCategory?.parent_id
          ? categoriesById.get(courseCategory.parent_id)
          : undefined;
        return (
          c.title?.toLowerCase().includes(query) ||
          c.instructor?.toLowerCase().includes(query) ||
          `${c.category ?? ""} ${parentCategory?.name ?? ""}`.toLowerCase().includes(query) ||
          c.description?.toLowerCase().includes(query)
        );
      });
    }

    // Category filter
    if (cat !== "All") {
      filtered = filtered.filter((course) => {
        const categoryId = String(course.raw?.category_id ?? "");
        const courseCategory = categoriesById.get(categoryId);
        return categoryId === cat || courseCategory?.parent_id === cat;
      });
    }
    if (subcategory) {
      filtered = filtered.filter((course) => String(course.raw?.category_id ?? "") === subcategory);
    }

    // Level filter
    if (level !== "Any level") {
      filtered = filtered.filter((c) => c.level?.toLowerCase() === level.toLowerCase());
    }

    // Sort
    switch (sortBy) {
      case "Newest":
        filtered.sort((a, b) => Date.parse(b.createdAt ?? "") - Date.parse(a.createdAt ?? ""));
        break;
      case "Title A-Z":
        filtered.sort((a, b) => a.title.localeCompare(b.title));
        break;
      default:
        break;
    }

    setFilteredCourses(filtered);
  }, [courses, categoriesById, q, cat, subcategory, level, sortBy]);

  const clearFilters = () => {
    setQ("");
    setCat("All");
    setSubcategory("");
    setLevel("Any level");
    setSortBy("Newest");
  };

  const hasActiveFilters = q || cat !== "All" || subcategory || level !== "Any level";
  const myCourses = filteredCourses.filter((course) => enrolledSlugs.has(course.slug));
  const savedCourses = filteredCourses.filter((course) => savedSlugs.has(course.slug));
  const recommendedCourses = filteredCourses
    .filter((course) => !enrolledSlugs.has(course.slug))
    .sort((a, b) => b.rating - a.rating || b.students - a.students)
    .slice(0, 3);
  const visibleCourses =
    activeTab === "my-courses"
      ? myCourses
      : activeTab === "saved"
        ? savedCourses
        : activeTab === "recommended"
          ? recommendedCourses
          : filteredCourses;
  useEffect(() => {
    if (
      activeTab === "my-courses" &&
      !enrollmentsLoading &&
      myCourses.length === 0 &&
      filteredCourses.length > 0
    ) {
      setActiveTab("all");
    }
  }, [activeTab, enrollmentsLoading, myCourses.length, filteredCourses.length]);

  const toggleSaved = (slug: string) => {
    const course = courses.find((item) => item.slug === slug);
    if (!course) return;
    toggleLocalWishlist(course);
    setSavedSlugs((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  if (loading) {
    return <StudentCoursesSkeleton />;
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-3 sm:space-y-6 sm:px-4 md:px-6 lg:px-8 lg:py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground">
            Explore courses
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Browse {courses.length} courses taught by industry experts
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] sm:text-xs text-muted-foreground bg-secondary px-2.5 py-1 rounded-full">
            {visibleCourses.length} results
          </span>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="rounded-xl border border-border bg-card p-3 shadow-sm sm:rounded-2xl sm:p-4 md:p-5">
        {categoryError && (
          <p
            role="alert"
            className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            {categoryError}
          </p>
        )}
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search courses"
              enterKeyHint="search"
              placeholder="Search by topic, tool or instructor…"
              className="w-full rounded-xl border border-border bg-background py-3 pl-10 pr-10 text-base text-foreground transition-all placeholder:text-muted-foreground focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary sm:py-3 sm:text-sm"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                aria-label="Clear course search"
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <FilterMenu
              fullWidth
              label={level}
              options={levels}
              onChange={setLevel}
              icon={<ChevronDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
            />

            <button
              onClick={() => setShowFilters(!showFilters)}
              aria-expanded={showFilters}
              aria-controls="course-category-filters"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary active:scale-95 touch-manipulation sm:w-auto sm:gap-2 sm:px-4 sm:py-3 sm:text-sm"
            >
              <Filter className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Filters</span>
            </button>
          </div>
        </div>

        {/* Category Filters */}
        {showFilters && (
          <div id="course-category-filters" className="mt-3 grid gap-3 sm:mt-4 sm:grid-cols-2">
            <label className="text-xs font-medium text-muted-foreground">
              Main category
              <Select
                value={cat}
                onValueChange={(value) => {
                  setCat(value);
                  setSubcategory("");
                }}
              >
                <SelectTrigger className="mt-1.5 h-11 rounded-xl border-border bg-background px-3 text-sm text-foreground shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-[320px]">
                  <SelectItem value="All">All categories</SelectItem>
                  {mainCategories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              Subcategory
              <Select
                value={subcategory || "all"}
                onValueChange={(value) => setSubcategory(value === "all" ? "" : value)}
                disabled={cat === "All"}
              >
                <SelectTrigger className="mt-1.5 h-11 rounded-xl border-border bg-background px-3 text-sm text-foreground shadow-none disabled:cursor-not-allowed disabled:opacity-50">
                  <SelectValue placeholder="All subcategories" />
                </SelectTrigger>
                <SelectContent className="max-h-[320px]">
                  <SelectItem value="all">All subcategories</SelectItem>
                  {subcategories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </div>
        )}

        {/* Active Filters */}
        {hasActiveFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[10px] sm:text-xs text-muted-foreground">Active filters:</span>
            {q && (
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-primary sm:text-xs">
                Search: {q}
                <button onClick={() => setQ("")} className="hover:text-primary-dark">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {cat !== "All" && selectedCategory && (
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-primary sm:text-xs">
                {selectedCategory.name}
                <button
                  onClick={() => {
                    setCat("All");
                    setSubcategory("");
                  }}
                  className="hover:text-primary-dark"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {selectedSubcategory && (
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-primary sm:text-xs">
                {selectedSubcategory.name}
                <button onClick={() => setSubcategory("")} className="hover:text-primary-dark">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {level !== "Any level" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-primary sm:text-xs">
                {level}
                <button onClick={() => setLevel("Any level")} className="hover:text-primary-dark">
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            <button
              onClick={clearFilters}
              className="text-[10px] text-muted-foreground hover:text-foreground sm:text-xs"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Course tabs */}
      <div
        className="mx-auto flex max-w-[1000px] items-center justify-start gap-5 overflow-x-auto border-b border-border sm:justify-center sm:gap-10 lg:gap-12"
        role="tablist"
        aria-label="Course collections"
      >
        {[
          {
            id: "my-courses" as const,
            label: "My Courses",
            count: enrollmentsLoading ? "…" : myCourses.length,
          },
          { id: "all" as const, label: "All Courses", count: filteredCourses.length },
          { id: "saved" as const, label: "Saved Courses", count: savedCourses.length },
          {
            id: "recommended" as const,
            label: "Recommended Courses",
            count: recommendedCourses.length,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`relative shrink-0 whitespace-nowrap border-b-[3px] px-1 pb-3 text-xs font-medium transition-colors sm:text-sm ${
              activeTab === tab.id
                ? "border-primary font-semibold text-primary"
                : "border-transparent text-foreground hover:text-primary"
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground sm:text-sm">
          <span className="font-semibold text-foreground">{visibleCourses.length}</span> results
        </p>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground sm:text-xs">Sort by</span>
          <FilterMenu
            label={sortBy}
            options={sortOptions}
            onChange={setSortBy}
            icon={<ChevronDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
          />
        </div>
      </div>

      {courseStatsError && (
        <p
          role="status"
          className="rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground"
        >
          {courseStatsError}
        </p>
      )}

      {/* Course Grid */}
      {error && courses.length > 0 && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {error && courses.length === 0 ? (
        <p
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          {error}
        </p>
      ) : activeTab === "my-courses" && enrollmentsLoading ? (
        <p
          className="py-12 text-center text-sm text-muted-foreground"
          role="status"
          aria-busy="true"
        >
          Loading your enrollments…
        </p>
      ) : visibleCourses.length === 0 ? (
        <div className="text-center py-12 sm:py-16 md:py-20">
          <Search className="mx-auto mb-3 h-12 w-12 text-muted-foreground sm:h-16 sm:w-16" />
          <p className="font-medium text-foreground">
            {activeTab === "my-courses"
              ? "No courses in your learning list"
              : activeTab === "saved"
                ? "No saved courses yet"
                : activeTab === "recommended"
                  ? "No recommended courses match these filters"
                  : "No courses found"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Try adjusting your search or filters
          </p>
          <button
            onClick={clearFilters}
            className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground transition-colors hover:bg-primary-dark"
          >
            Clear all filters
          </button>
        </div>
      ) : (
        <div className="grid w-full grid-cols-1 gap-3 px-1 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
          {visibleCourses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              isEnrolled={enrolledSlugs.has(course.slug)}
              isSaved={savedSlugs.has(course.slug)}
              onToggleSaved={toggleSaved}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// Filter Menu Component
function FilterMenu({
  label,
  options,
  onChange,
  icon,
  fullWidth = false,
}: {
  label: string;
  options: string[];
  onChange: (v: string) => void;
  icon?: React.ReactNode;
  fullWidth?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={`relative ${fullWidth ? "w-full sm:w-auto" : ""}`}>
      <button
        onClick={() => setOpen(!open)}
        className={`inline-flex items-center justify-between gap-1.5 rounded-xl border border-border bg-background px-3 py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary active:scale-95 touch-manipulation sm:gap-2 sm:px-4 sm:py-3 sm:text-sm sm:min-w-[120px] ${
          fullWidth ? "w-full sm:w-auto" : ""
        }`}
      >
        <span className="truncate">{label}</span>
        {icon || <ChevronDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-1 w-48 overflow-hidden rounded-xl border border-border bg-card shadow-lg sm:mt-2 sm:w-52">
            {options.map((o) => (
              <button
                key={o}
                onClick={() => {
                  onChange(o);
                  setOpen(false);
                }}
                className={`block w-full px-3 py-2 text-left text-xs transition-colors hover:bg-secondary sm:px-4 sm:py-2.5 sm:text-sm ${
                  o === label ? "bg-secondary font-medium text-primary" : "text-foreground"
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// Course Card Component
function CourseCard({
  course,
  isEnrolled,
  isSaved,
  onToggleSaved,
}: {
  course: Course;
  isEnrolled: boolean;
  isSaved: boolean;
  onToggleSaved: (slug: string) => void;
}) {
  const studentCount =
    readCourseMetric(course, [
      "total_students",
      "students",
      "students_enrolled",
      "enrollment_count",
    ]) ?? (course.students > 0 ? course.students : undefined);
  const lessonCount =
    readCourseMetric(course, ["total_lessons", "lesson_count", "lessons_count"]) ??
    (course.lessons > 0 ? course.lessons : undefined);

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-[10px] border border-border bg-card transition-all hover:-translate-y-0.5 hover:shadow-hover">
      <div className="relative h-[105px] shrink-0 overflow-hidden bg-secondary sm:h-[140px]">
        <CourseThumb
          variant={course.image}
          color={course.color}
          thumbnail={course.thumbnail}
          title={course.title}
          className="h-full transition-transform duration-200 group-hover:scale-[1.02]"
        />
        <button
          type="button"
          onClick={() => onToggleSaved(course.slug)}
          aria-label={
            isSaved ? `Remove ${course.title} from saved courses` : `Save ${course.title}`
          }
          aria-pressed={isSaved}
          className="absolute right-2.5 top-2.5 z-10 grid h-[30px] w-[30px] place-items-center rounded-full border-2 border-white bg-primary text-primary-foreground shadow-sm transition hover:scale-105"
        >
          {isSaved ? (
            <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
        <span
          className="absolute bottom-2.5 left-2.5 z-[2] rounded px-2.5 py-1 text-[10px] font-semibold tracking-wide text-primary-foreground shadow-sm"
          style={{ backgroundColor: "var(--primary-dark)" }}
        >
          {course.level}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-2.5 sm:p-3">
        <div className="mb-1 flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:justify-between sm:gap-2">
          <h3 className="line-clamp-2 min-h-9 w-full min-w-0 text-sm font-semibold text-foreground sm:min-h-0 sm:w-auto sm:flex-1 sm:truncate sm:text-[15px]">
            {course.title}
          </h3>
          <span className="max-w-full truncate rounded bg-secondary px-2 py-0.5 text-[9px] font-semibold text-primary sm:shrink-0 sm:text-[10px]">
            {course.category}
          </span>
        </div>
        <p className="mb-3 truncate text-[10px] text-muted-foreground sm:text-[11px]">
          By {course.instructor && !/^(Instructor|Tutor)$/i.test(course.instructor) ? course.instructor : "Tutor"}
        </p>

        <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-medium text-muted-foreground sm:gap-3 sm:text-[11px]">
          <span className="inline-flex items-center gap-1">
            <Users className="h-3 w-3 text-primary sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            {studentCount !== undefined
              ? new Intl.NumberFormat("en", {
                  notation: "compact",
                  maximumFractionDigits: 1,
                }).format(studentCount)
              : "—"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Play className="h-3 w-3 text-teal-500" aria-hidden="true" />
            {lessonCount !== undefined ? `${lessonCount} Lessons` : "Lessons —"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {course.duration || "Time unavailable"}
          </span>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-foreground">{course.price}</span>
          {isEnrolled ? (
            <Link
              to="/student/course/$slug"
              params={{ slug: course.slug }}
              className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-2 text-[10px] font-semibold text-primary-foreground transition-colors hover:bg-primary-dark sm:gap-1.5 sm:px-3 sm:text-xs"
            >
              View course
            </Link>
          ) : (
            <Link
              to="/student/course/$slug"
              params={{ slug: course.slug }}
              className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-2 text-[10px] font-semibold text-primary-foreground transition-colors hover:bg-primary-dark sm:gap-1.5 sm:px-3 sm:text-xs"
            >
              {course.price.toLowerCase() === "free" ? "Enroll" : "Buy Course"}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

function readCourseMetric(course: Course, fields: string[]): number | undefined {
  for (const field of fields) {
    const value = course.raw?.[field];
    if (value === null || value === undefined || value === "") continue;
    const numericValue = Number(value);
    if (Number.isFinite(numericValue)) return numericValue;
  }
  return undefined;
}

export default Explore;
