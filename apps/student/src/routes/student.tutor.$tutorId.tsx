import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, Globe } from "lucide-react";
import { resolveCourseThumbnail } from "@/components/course-thumb";
import { StudentPageSkeleton } from "@/components/student-page-skeleton";
import {
  getCourseCatalogStats,
  getCourseInstructor,
  getCourses,
  resolveTutorAvatar,
  type Course,
  type CourseInstructor,
} from "@/lib/api";
import { EmeraldCourseCard, InitialsAvatar } from "../../../emerald-ui";

export const Route = createFileRoute("/student/tutor/$tutorId")({
  loader: async ({ params }) => {
    const courses = await getCourses();
    const tutorCourses = courses.filter((course) => {
      const raw = course.raw ?? {};
      const rawInstructor =
        typeof raw.instructor === "object" && raw.instructor !== null ? raw.instructor : {};
      return (
        String(
          raw.instructor_id ?? raw.instructorId ?? (rawInstructor as { id?: unknown }).id ?? "",
        ) === params.tutorId
      );
    });
    if (!tutorCourses.length) throw notFound();
    const tutorCoursesWithStats = await Promise.all(
      tutorCourses.map(async (course) => {
        if (course.lessons > 0) return course;
        try {
          const stats = await getCourseCatalogStats(course.id);
          const lessonCount = Math.max(course.lessons, stats.lessonCount);
          return {
            ...course,
            lessons: lessonCount,
            duration: course.duration || stats.duration,
            raw: { ...course.raw, total_lessons: lessonCount },
          };
        } catch (cause) {
          console.error(`Could not load lesson details for course ${course.id}:`, cause);
          return course;
        }
      }),
    );

    let instructor: CourseInstructor;
    try {
      instructor = await getCourseInstructor(tutorCoursesWithStats[0].id);
    } catch {
      throw notFound();
    }
    return { instructor, tutorCourses: tutorCoursesWithStats };
  },
  component: TutorChannel,
  pendingComponent: () => <StudentPageSkeleton variant="tutor-profile" />,
  notFoundComponent: () => (
    <div className="mx-auto max-w-3xl p-8 text-center">
      <h1 className="text-xl font-semibold">Tutor page unavailable</h1>
      <Link to="/student/explore" className="mt-4 inline-block text-primary hover:underline">
        Browse courses
      </Link>
    </div>
  ),
});

function TutorChannel() {
  const { instructor, tutorCourses } = Route.useLoaderData();
  const name =
    instructor.full_name?.trim() ||
    instructor.name?.trim() ||
    [instructor.first_name, instructor.second_name]
      .filter((part): part is string => typeof part === "string" && Boolean(part.trim()))
      .join(" ") ||
    "Tutor";
  const instructorRecord = instructor as CourseInstructor & Record<string, unknown>;
  const profile =
    typeof instructorRecord.profile === "object" && instructorRecord.profile !== null
      ? (instructorRecord.profile as Record<string, unknown>)
      : {};
  const avatar = resolveTutorAvatar(
    instructor.avatar ??
      instructor.avatar_url ??
      instructor.profile_picture ??
      instructorRecord.profile_image ??
      profile.avatar ??
      profile.avatar_url ??
      profile.profile_picture,
  );
  const socialLinks = Object.entries(instructor.socials ?? {}).flatMap(([platform, value]) => {
    if (typeof value !== "string" || !value.trim()) return [];
    try {
      const url = new URL(
        /^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`,
      );
      if (url.protocol !== "http:" && url.protocol !== "https:") return [];
      return [
        {
          label: platform.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
          href: url.href,
        },
      ];
    } catch {
      return [];
    }
  });

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <Link
        to="/student/explore"
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Back to courses
      </Link>

      <section className="card-surface flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:p-7">
        <div className="grid h-28 w-28 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 text-2xl font-semibold text-primary ring-4 ring-primary/10 sm:h-32 sm:w-32">
          <InitialsAvatar name={name} src={avatar} size="fill" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Tutor</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{name}</h1>
          {instructor.headline && (
            <p className="mt-1 text-sm font-medium text-muted-foreground">{instructor.headline}</p>
          )}
          {instructor.country && (
            <p className="mt-2 text-sm text-muted-foreground">Based in {instructor.country}</p>
          )}
          {instructor.bio && (
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {instructor.bio}
            </p>
          )}
          {instructor.area_of_expertise && (
            <div className="mt-4">
              <h2 className="text-sm font-semibold">Areas of expertise</h2>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {instructor.area_of_expertise}
              </p>
            </div>
          )}
          {instructor.academic_credentials && (
            <div className="mt-4">
              <h2 className="text-sm font-semibold">Academic credentials</h2>
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {instructor.academic_credentials}
              </p>
            </div>
          )}
          {instructor.cv_url?.startsWith("https://") && (
            <a
              href={instructor.cv_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex text-sm font-medium text-primary underline underline-offset-4"
            >
              View curriculum vitae
            </a>
          )}
          {socialLinks.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  <Globe className="h-4 w-4" aria-hidden="true" />
                  {social.label}
                </a>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className="text-xl font-bold">Courses by {name}</h2>
          <span className="text-sm text-muted-foreground">
            {tutorCourses.length} {tutorCourses.length === 1 ? "course" : "courses"}
          </span>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tutorCourses.map((course: Course) => {
            const bannerVariant = /excel|spreadsheet|analytics/i.test(`${course.category} ${course.title}`)
              ? "excel"
              : /prompt|ai|engineering/i.test(`${course.category} ${course.title}`)
                ? "prompt"
                : "word";
            return (
              <EmeraldCourseCard
                key={course.id}
                title={course.title}
                author={course.instructor || name}
                description={course.summary || course.description}
                category={course.category || "Course"}
                track={course.level || ""}
                thumbnail={resolveCourseThumbnail(course.thumbnail)}
                bannerVariant={bannerVariant}
                level={course.level || ""}
                lessonsCount={course.lessons}
                durationDays={Number.parseInt(course.duration, 10) || 0}
                durationLabel={course.duration || "Time unavailable"}
                learnersCount={course.students}
                price={course.price || "Free"}
                isFree={course.price.toLowerCase() === "free" || course.price === "$0"}
                continueLabel="View course"
                footerAction={
                  <Link
                    to="/student/course/$slug"
                    params={{ slug: course.slug }}
                    className="emerald-course-view"
                  >
                    View course
                  </Link>
                }
              />
            );
          })}
        </div>
      </section>
    </main>
  );
}
