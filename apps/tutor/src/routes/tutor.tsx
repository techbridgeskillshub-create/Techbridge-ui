// apps/tutor/src/routes/tutor.tsx
import { createFileRoute, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  Award,
  BookOpen,
  ClipboardList,
  HelpCircle,
  LayoutDashboard,
  MessageCircle,
  PlusSquare,
  Settings,
  Users,
  Wallet,
} from "lucide-react";
import { PortalShell } from "@/components/portal-shell";
import { TutorAuthPage } from "@/components/tutor-auth-page";
import { useAuth } from "@/lib/auth";

const NAV_SECTIONS = [
  {
    label: "",
    dividerAfter: true,
    items: [
      { label: "Dashboard", to: "/tutor/dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
      { label: "Courses", to: "/tutor/courses", icon: <BookOpen className="h-4 w-4" /> },
      { label: "My Learning", to: "/tutor/learning", icon: <BookOpen className="h-4 w-4" /> },
    ],
  },
  {
    label: "",
    items: [
      { label: "Course Builder", to: "/tutor/builder", icon: <PlusSquare className="h-4 w-4" /> },
    ],
  },
  {
    label: "Assessments",
    items: [
      { label: "Assignments", to: "/tutor/assignments", icon: <ClipboardList className="h-4 w-4" /> },
      { label: "Quizzes", to: "/tutor/quizzes", icon: <HelpCircle className="h-4 w-4" /> },
    ],
  },
  {
    label: "",
    items: [
      {
        label: "Students",
        to: "/tutor/students",
        icon: <Users className="h-4 w-4" />,
        dividerAfter: true,
      },
    ],
  },
  {
    label: "",
    items: [
      { label: "Forum", to: "/tutor/forum", icon: <MessageCircle className="h-4 w-4" /> },
    ],
  },
  {
    label: "",
    items: [
      { label: "Certificates", to: "/tutor/certificates", icon: <Award className="h-4 w-4" /> },
      { label: "Course payouts", to: "/tutor/payouts", icon: <Wallet className="h-4 w-4" /> },
      { label: "Settings", to: "/tutor/settings", icon: <Settings className="h-4 w-4" /> },
    ],
  },
];

export const Route = createFileRoute("/tutor")({
  head: () => ({
    meta: [
      { title: "Tutor - Techbridge" },
      {
        name: "description",
        content: "Tutor dashboard: manage your courses and students on TechBridge.",
      },
    ],
  }),
  component: TutorLayout,
});

function TutorLayout() {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const normalizedPath =
    pathname !== "/" && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (normalizedPath === "/tutor" && !isLoading && isAuthenticated) {
      void router.navigate({ to: "/tutor/dashboard" });
    }
  }, [isAuthenticated, isLoading, normalizedPath, router]);

  if (normalizedPath === "/tutor") {
    return <TutorAuthPage />;
  }

  return (
    <PortalShell
      accent="tutor"
      title="Tutor workspace"
      nav={NAV_SECTIONS.flatMap((section) => section.items)}
      navSections={NAV_SECTIONS}
    />
  );
}
