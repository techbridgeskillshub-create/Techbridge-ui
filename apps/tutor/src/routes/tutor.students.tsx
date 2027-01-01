import { createFileRoute } from "@tanstack/react-router";
import { AlertCircle, Mail, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { getTutorCourses, getStudents } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { TutorPageSkeleton } from "@/components/tutor-page-skeleton";
import { InitialsAvatar } from "../../../emerald-ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/tutor/students")({
  component: TutorStudents,
  pendingComponent: () => <TutorPageSkeleton variant="students" />,
});

type TutorStudent = {
  id: string;
  studentId: string;
  name: string;
  email: string;
  avatar: string | null;
  courseId: string;
  course: string;
  progress: number;
  completed: boolean;
  enrolledAt: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function stringValue(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function referenceId(value: unknown): string {
  const directValue = stringValue(value);
  if (directValue) return directValue;
  const reference = asRecord(value);
  return stringValue(reference.id ?? reference.user_id ?? reference.student_id);
}

function normalizeEnrollment(
  value: unknown,
  courseTitles: Map<string, string>,
  index: number,
): TutorStudent | null {
  const enrollment = asRecord(value);
  const course = asRecord(enrollment.course ?? enrollment.course_detail ?? enrollment.course_data);
  const courseId = referenceId(enrollment.course_id ?? course.id);
  const courseTitle = courseTitles.get(courseId) ?? stringValue(enrollment.course_title);
  if (!courseId || !courseTitle) return null;

  const studentRecord = asRecord(
    enrollment.user ??
      enrollment.student ??
      enrollment.learner ??
      enrollment.profile ??
      enrollment.student_profile ??
      enrollment.student_details ??
      enrollment.user_details ??
      enrollment.student_data ??
      enrollment.user_data ??
      enrollment.profile_data ??
      enrollment.user_id ??
      enrollment.student_id,
  );
  const student = {
    ...studentRecord,
    ...asRecord(studentRecord.user),
    ...asRecord(studentRecord.profile),
    ...asRecord(studentRecord.user_detail),
    ...asRecord(studentRecord.student_profile),
    ...asRecord(studentRecord.profile_data),
  };
  const studentId =
    referenceId(enrollment.user_id ?? enrollment.student_id ?? student.user_id ?? student.id) ||
    `student-${index}`;
  const email = stringValue(
    student.email ?? student.email_address ?? enrollment.email ?? enrollment.student_email,
  );
  const possibleNames = [
    student.full_name,
    student.fullName,
    student.display_name,
    student.displayName,
    student.name,
    enrollment.user_name,
    enrollment.student_name,
  ]
    .map(stringValue)
    .filter((name) => name && !/^student\s+[a-z0-9-]{8,}$/i.test(name));
  const fullName = possibleNames[0] ?? "";
  const givenName = stringValue(
    student.first_name ??
      student.firstName ??
      enrollment.student_first_name ??
      enrollment.first_name,
  );
  const familyName = stringValue(
    student.second_name ??
      student.last_name ??
      student.secondName ??
      student.lastName ??
      enrollment.student_second_name ??
      enrollment.second_name ??
      enrollment.last_name,
  );
  const fallbackNames = [
    student.username,
    student.email,
    enrollment.email,
    enrollment.student_email,
  ]
    .map(stringValue)
    .filter((name) => name && !/^student\s+[a-z0-9-]{8,}$/i.test(name));
  const name =
    fullName ||
    [givenName, familyName].filter(Boolean).join(" ") ||
    fallbackNames[0] ||
    "Student";
  const avatar = stringValue(
    student.avatar ??
      student.avatar_url ??
      student.profile_image ??
      student.profile_picture ??
      student.photo_url ??
      enrollment.avatar ??
      enrollment.student_avatar ??
      enrollment.profile_image,
  );
  const rawProgress = Number(
    enrollment.progress ?? enrollment.completion_percentage ?? enrollment.completion ?? 0,
  );
  const progress = Number.isFinite(rawProgress) ? Math.min(100, Math.max(0, rawProgress)) : 0;
  const status = stringValue(enrollment.status).toLowerCase();
  const enrolledValue = stringValue(
    enrollment.enrolled_at ?? enrollment.created_at ?? enrollment.joined_at,
  );
  const enrolledDate = enrolledValue ? new Date(enrolledValue) : null;

  return {
    id: stringValue(enrollment.id) || `${studentId}-${courseId}`,
    studentId,
    name,
    email,
    avatar: avatar || null,
    courseId,
    course: courseTitle,
    progress,
    completed: status === "completed" || progress >= 100,
    enrolledAt:
      enrolledDate && !Number.isNaN(enrolledDate.getTime())
        ? enrolledDate.toLocaleDateString()
        : "—",
  };
}

function StudentAvatar({ name, avatar }: { name: string; avatar: string | null }) {
  return <InitialsAvatar name={name} src={avatar} size={32} />;
}

function TutorStudents() {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("all");
  const [progressFilter, setProgressFilter] = useState("all");
  const [students, setStudents] = useState<TutorStudent[]>([]);
  const [courses, setCourses] = useState<Array<{ id: string; title: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setStudents([]);
    setCourses([]);
    if (!user?.id) {
      setError("Your tutor profile could not be identified.");
      setLoading(false);
      return () => {
        active = false;
      };
    }

    getTutorCourses()
      .then(async (tutorCourses) => ({
        tutorCourses,
        enrollments: await getStudents(),
      }))
      .then(({ tutorCourses, enrollments }) => {
        if (!active) return;
        const courseTitles = new Map<string, string>(
          tutorCourses.map((course) => [course.id, course.title]),
        );
        setCourses(tutorCourses.map((course) => ({ id: course.id, title: course.title })));
        setStudents(
          enrollments
            .map((enrollment, index) => normalizeEnrollment(enrollment, courseTitles, index))
            .filter((student): student is TutorStudent => student !== null),
        );
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : "Could not load student enrollments.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  const studentCount = useMemo(
    () => new Set(students.map((student) => student.studentId)).size,
    [students],
  );

  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();
    return students.filter((student) => {
      const matchesSearch =
        !query ||
        student.name.toLowerCase().includes(query) ||
        student.email.toLowerCase().includes(query) ||
        student.course.toLowerCase().includes(query);
      const matchesCourse = courseFilter === "all" || student.courseId === courseFilter;
      const matchesProgress =
        progressFilter === "all" ||
        (progressFilter === "progress" && !student.completed) ||
        (progressFilter === "completed" && student.completed);
      return matchesSearch && matchesCourse && matchesProgress;
    });
  }, [students, search, courseFilter, progressFilter]);

  if (loading) {
    return <TutorPageSkeleton variant="students" />;
  }

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-1 pb-24 sm:px-2 lg:pb-8">
      <section className="flex items-center justify-between rounded-2xl border border-[#d1d5db] bg-white p-5 dark:border-[#293b30] dark:bg-[#111b16]">
        <div>
          <h1 className="text-xl font-semibold text-[#1f2937] dark:text-white">Students</h1>
          <p className="mt-1 text-sm text-[#6b7280] dark:text-[#a6b8aa]">
            Enrolled in your courses
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold text-[#0f763f] dark:text-[#86efac]">
            {loading ? "…" : error ? "—" : studentCount}
          </p>
          <p className="text-xs text-[#6b7280] dark:text-[#a6b8aa]">Total students</p>
        </div>
      </section>
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#d1d5db] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-[#293b30] dark:bg-[#111b16] md:flex-row md:items-center">
        <label className="relative flex min-w-0 flex-1 items-center">
          <Search className="absolute left-4 h-5 w-5 text-[#1f2937] dark:text-[#d1d5db]" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search students by name, email, or course..."
            className="w-full rounded-lg border border-[#d1d5db] py-3 pl-12 pr-4 text-base text-[#1f2937] outline-none placeholder:text-[#9ca3af] focus:border-[#9ca3af] dark:border-[#34493a] dark:bg-[#111b16] dark:text-white"
          />
        </label>

        <div className="flex w-full gap-4 md:w-auto">
          <Select value={courseFilter} onValueChange={setCourseFilter}>
            <SelectTrigger className="h-[48px] flex-1 rounded-lg border-[#d1d5db] bg-[#e5e7eb] px-5 text-base font-semibold text-[#6b7280] shadow-none md:w-[180px] md:flex-none dark:border-[#34493a] dark:bg-[#24352a] dark:text-[#d1d5db]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-[#cbd5df] bg-white p-1.5 shadow-[0_16px_40px_rgba(15,23,42,0.18)] dark:border-[#34493a] dark:bg-[#17251d]">
              <SelectItem value="all" className="rounded-lg py-2.5 focus:bg-[#dcfce7] focus:text-[#166534] dark:focus:bg-[#263d2d] dark:focus:text-[#86efac]">
                All Courses
              </SelectItem>
              {courses.map((course) => (
                <SelectItem
                  key={course.id}
                  value={course.id}
                  className="rounded-lg py-2.5 focus:bg-[#dcfce7] focus:text-[#166534] dark:focus:bg-[#263d2d] dark:focus:text-[#86efac]"
                >
                  {course.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={progressFilter} onValueChange={setProgressFilter}>
            <SelectTrigger className="h-[48px] flex-1 rounded-lg border-[#d1d5db] bg-[#e5e7eb] px-5 text-base font-semibold text-[#6b7280] shadow-none md:w-[180px] md:flex-none dark:border-[#34493a] dark:bg-[#24352a] dark:text-[#d1d5db]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl border-[#cbd5df] bg-white p-1.5 shadow-[0_16px_40px_rgba(15,23,42,0.18)] dark:border-[#34493a] dark:bg-[#17251d]">
              {[
                ["all", "All Progress"],
                ["progress", "In Progress"],
                ["completed", "Completed"],
              ].map(([value, label]) => (
                <SelectItem
                  key={value}
                  value={value}
                  className="rounded-lg py-2.5 focus:bg-[#dcfce7] focus:text-[#166534] dark:focus:bg-[#263d2d] dark:focus:text-[#86efac]"
                >
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

      <section className="overflow-x-auto rounded-2xl border border-[#d1d5db] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)] dark:border-[#293b30] dark:bg-[#111b16]">
        <table className="w-full min-w-[800px] border-collapse text-left">
          <thead>
            <tr className="text-[#0f763f] dark:text-[#86efac]">
              <th className="w-[25%] px-6 py-4 text-[15px] font-medium">Student</th>
              <th className="w-[25%] px-6 py-4 text-[15px] font-medium">Course</th>
              <th className="w-[25%] px-6 py-4 text-[15px] font-medium">Email</th>
              <th className="w-[15%] px-6 py-4 text-[15px] font-medium">Progress</th>
              <th className="w-[10%] px-6 py-4 text-[15px] font-medium">Enrolled</th>
            </tr>
          </thead>
          <tbody>
            {filteredStudents.map((student) => (
              <tr
                key={student.id}
                className="border-t border-[#d1d5db] text-[15px] text-[#6b7280] transition hover:bg-[#f9fafb] dark:border-[#293b30] dark:text-[#a6b8aa] dark:hover:bg-[#17251d]"
              >
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <StudentAvatar name={student.name} avatar={student.avatar} />
                    <span className="font-semibold text-[#1f2937] dark:text-white">
                      {student.name}
                    </span>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="max-w-[250px] truncate" title={student.course}>
                    {student.course}
                  </div>
                </td>
                <td className="px-6 py-4">
                  {student.email ? (
                    <a
                      href={`mailto:${student.email}`}
                      title={`Email ${student.name}`}
                      aria-label={`Email ${student.name}`}
                      className="inline-flex items-center gap-2 text-[#6b7280] transition hover:text-[#1f2937] dark:text-[#a6b8aa] dark:hover:text-white"
                    >
                      <Mail className="h-4 w-4 shrink-0" />
                      <span className="truncate">{student.email}</span>
                    </a>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-6 py-4">{Math.round(student.progress)}%</td>
                <td className="px-6 py-4">{student.enrolledAt}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && !error && filteredStudents.length === 0 && (
          <div className="border-t border-[#d1d5db] px-6 py-12 text-center text-sm text-[#6b7280] dark:border-[#293b30] dark:text-[#a6b8aa]">
            {courses.length === 0
              ? "No courses are available for your tutor account."
              : students.length === 0
                ? "No students are enrolled in your published courses yet."
                : "No students match these filters."}
          </div>
        )}
      </section>
    </div>
  );
}

export default TutorStudents;
