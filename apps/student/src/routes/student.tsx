// apps/student/src/routes/student.tsx
import { createFileRoute, useRouterState, useRouter, Outlet } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  Award,
  BarChart3,
  FileText,
  LayoutDashboard,
  Library,
  MessageCircle,
  User,
} from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { StudentAuthPage } from "@/components/student-auth-page";
import { useAuth } from "@/lib/auth";
import { countryDisplayName } from "../../../countries";
import { StudentDashboardSkeleton } from "@/components/student-dashboard-skeleton";
import { getStudentCourseReturnSlug } from "@/lib/student-onboarding";

export const Route = createFileRoute("/student")({
  validateSearch: (search: Record<string, unknown>) => ({
    returnTo: typeof search.returnTo === "string" ? search.returnTo : undefined,
    intent: search.intent === "signup" ? "signup" : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Techbridge" },
      { name: "description", content: "Student dashboard for TechBridge Skills Hub." },
    ],
  }),
  component: StudentLayout,
});

const ALLOWED_ROLES = ["student", "user"];

const NAV_SECTIONS = [
  {
    label: "",
    items: [
      {
        label: "Dashboard",
        to: "/student/dashboard",
        icon: <LayoutDashboard className="h-4 w-4" />,
      },
      { label: "Courses", to: "/student/explore", icon: <Library className="h-4 w-4" /> },
    ],
  },
  {
    label: "Courses",
    dividerBefore: true,
    items: [
      { label: "Forums", to: "/student/forum", icon: <MessageCircle className="h-4 w-4" /> },
      { label: "Assignments", to: "/student/assignments", icon: <FileText className="h-4 w-4" /> },
    ],
  },
  {
    label: "Profile",
    dividerBefore: true,
    items: [
      {
        label: "Stats & Activities",
        to: "/student/achievements",
        icon: <BarChart3 className="h-4 w-4" />,
      },
      { label: "Certificates", to: "/student/certificates", icon: <Award className="h-4 w-4" /> },
      { label: "Profile", to: "/student/profile", icon: <User className="h-4 w-4" /> },
    ],
  },
];

function StudentLayout() {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const normalizedPath =
    pathname !== "/" && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;

  const { user, isLoading, logout } = useAuth();
  const { returnTo, intent } = Route.useSearch();
  const returnSlug = getStudentCourseReturnSlug(returnTo);
  const onLoginPage = normalizedPath === "/student";
  const isPublicExplorePage = normalizedPath === "/student/explore";
  const isPublicCourseDetailsPage = /^\/student\/course\/[^/]+$/.test(normalizedPath);

  useEffect(() => {
    if (isLoading) return;
    if (onLoginPage) {
      if (user && ALLOWED_ROLES.includes(user.role?.toLowerCase() ?? "")) {
        if (returnSlug) {
          void router.navigate({ to: "/student/course/$slug", params: { slug: returnSlug } });
        } else {
          void router.navigate({ to: "/student/dashboard" });
        }
      }
      return;
    }
    if (
      !isPublicCourseDetailsPage &&
      (!user || !ALLOWED_ROLES.includes(user.role?.toLowerCase() ?? ""))
    ) {
      void router.navigate({ to: "/student" });
    }
  }, [isLoading, isPublicCourseDetailsPage, onLoginPage, returnSlug, router, user]);

  // Handle logout
  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Logout error:", error);
    }
    await router.navigate({ to: "/student" });
  };

  // If at /student, show login page
  if (onLoginPage) {
    return <StudentAuthPage returnTo={returnTo} startWithSignup={intent === "signup"} />;
  }

  // Still verifying the session
  if (isLoading && !isPublicExplorePage) {
    return (
      <div className="min-h-screen bg-card p-4 sm:p-6">
        <StudentDashboardSkeleton />
      </div>
    );
  }

  if (
    !isLoading &&
    (!user || !ALLOWED_ROLES.includes(user.role?.toLowerCase() ?? ""))
  ) {
    return isPublicCourseDetailsPage ? <Outlet /> : null;
  }

  // Prepare user data for PortalShell
  const studentName =
    user?.full_name ||
    [user?.first_name, user?.second_name ?? user?.last_name].filter(Boolean).join(" ") ||
    user?.username ||
    user?.email ||
    "Student";
  const studentUser = {
    name: studentName,
    role: user?.role || "Student",
    initials: studentName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase(),
    email: user?.email,
    avatar: user?.avatar,
    country: countryDisplayName(String(user?.country ?? "")),
  };

  // For all other /student/* routes, show the PortalShell
  return (
    <PortalShell
      accent="student"
      title="Dashboard"
      user={studentUser}
      nav={NAV_SECTIONS.flatMap((section) => section.items)}
      navSections={NAV_SECTIONS}
      onLogout={handleLogout}
    />
  );
}

export default StudentLayout;
