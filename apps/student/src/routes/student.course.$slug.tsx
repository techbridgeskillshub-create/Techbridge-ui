import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ChevronRight, PlayCircle } from "lucide-react";
import {
  enrollInCourse,
  getCourse,
  getCourseModules,
  getCourseRating,
  getCourseInstructor,
  getMyEnrollments,
  withdrawFromCourse,
  submitCourseRating,
  type CourseInstructor,
  type CourseRatingSummary,
} from "../lib/api";
import {
  CourseDetailsView,
  type CourseDetailsViewApi,
  type CourseDetailsViewCourse,
  type CourseDetailsViewModule,
} from "../components/course-details-view";
import { StudentCourseDetailsSkeleton } from "../components/course-page-skeletons";
import { useAuth } from "../lib/auth";

type CourseModule = CourseDetailsViewModule;

export const Route = createFileRoute("/student/course/$slug")({
  pendingComponent: StudentCourseDetailsSkeleton,
  loader: async ({ params }) => {
    const course = await getCourse(params.slug);
    const [modulesResult, instructorResult, ratingResult] = await Promise.allSettled([
      getCourseModules(course.id),
      getCourseInstructor(course.id),
      getCourseRating(course.id),
    ]);
    let modules: CourseModule[] = [];
    let curriculumError: string | null = null;
    if (modulesResult.status === "fulfilled") {
      modules = modulesResult.value;
    } else {
      console.error("Failed to load course curriculum:", modulesResult.reason);
      curriculumError =
        modulesResult.reason instanceof Error
          ? modulesResult.reason.message
          : "Could not load the course curriculum.";
    }
    let instructor: CourseInstructor | null = null;
    let instructorError: string | null = null;
    if (instructorResult.status === "fulfilled") {
      instructor = instructorResult.value;
    } else {
      console.error("Failed to load course instructor:", instructorResult.reason);
      instructorError =
        instructorResult.reason instanceof Error
          ? instructorResult.reason.message
          : "Could not load instructor details.";
    }
    let ratingSummary: CourseRatingSummary | null = null;
    let ratingError: string | null = null;
    if (ratingResult.status === "fulfilled") {
      ratingSummary = ratingResult.value;
    } else {
      console.error("Failed to load course ratings:", ratingResult.reason);
      ratingError =
        ratingResult.reason instanceof Error
          ? ratingResult.reason.message
          : "Could not load course ratings.";
    }
    return {
      course,
      modules,
      curriculumError,
      instructor,
      instructorError,
      ratingSummary,
      ratingError,
    };
  },
  component: CourseDetailsRoute,
  notFoundComponent: () => <div className="p-8">Course not found.</div>,
});

const studentCourseDetailsApi: CourseDetailsViewApi = {
  getCourseModules,
  getCourseInstructor,
  getCourseRating,
  submitCourseRating,
  isEnrolled: async (courseId) =>
    (await getMyEnrollments()).some(
      (enrollment) =>
        String(enrollment.course?.id ?? "") === courseId &&
        !["expired", "cancelled", "dropped", "withdrawn"].includes(
          String(enrollment.status).toLowerCase(),
        ),
    ),
  enroll: async (courseId) => {
    await enrollInCourse(courseId);
  },
  withdraw: async (courseId) => {
    const enrollment = (await getMyEnrollments()).find(
      (candidate) =>
        String(candidate.course?.id ?? "") === courseId &&
        !["expired", "cancelled", "dropped", "withdrawn"].includes(
          String(candidate.status).toLowerCase(),
        ),
    );
    if (!enrollment?.id) {
      throw new Error("No active enrollment was found. Refresh the course page and try again.");
    }
    await withdrawFromCourse(enrollment.id);
  },
};

function CourseDetailsRoute() {
  const loaderData = Route.useLoaderData();
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  return (
    <CourseDetailsView
      course={loaderData.course}
      modules={loaderData.modules}
      curriculumError={loaderData.curriculumError}
      instructor={loaderData.instructor}
      instructorError={loaderData.instructorError}
      ratingSummary={loaderData.ratingSummary}
      ratingError={loaderData.ratingError}
      api={studentCourseDetailsApi}
      isAuthenticated={isAuthenticated}
      onAuthenticationRequired={() =>
        void router.navigate({
          to: "/student",
          search: {
            returnTo: `/student/course/${loaderData.course.slug}`,
            intent: "signup",
          },
        })
      }
      tutorPageLink={
        loaderData.instructor?.id
          ? (content) => (
              <Link
                to="/student/tutor/$tutorId"
                params={{ tutorId: loaderData.instructor!.id }}
                className="block"
              >
                {content}
              </Link>
            )
          : undefined
      }
      backLink={
        <Link to="/student/explore" className="hover:text-foreground">
          Explore
        </Link>
      }
      studyLink={
        <Link
          to="/student/study/$slug"
          params={{ slug: loaderData.course.slug }}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-[14px] bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <PlayCircle className="h-4 w-4" /> Continue learning
        </Link>
      }
    />
  );
}
