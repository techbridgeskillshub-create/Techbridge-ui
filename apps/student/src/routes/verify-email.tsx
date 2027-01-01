import { useCallback } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { EmailVerificationPage } from "../../../email-verification-page";
import { completeSignupEmailConfirmation, getProfile, logout } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { getStudentCourseReturnPath } from "@/lib/student-onboarding";

export const Route = createFileRoute("/verify-email")({
  validateSearch: (search: Record<string, unknown>) => ({
    returnTo: typeof search.returnTo === "string" ? search.returnTo : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Verify your email — Techbridge" },
      { name: "description", content: "Confirm your TechBridge student account." },
    ],
  }),
  component: StudentEmailVerificationRoute,
});

function StudentEmailVerificationRoute() {
  const { setUser } = useAuth();
  const { returnTo } = Route.useSearch();
  const safeReturnTo = getStudentCourseReturnPath(returnTo);
  const verify = useCallback(
    async (hash: string, search: string) => {
      await completeSignupEmailConfirmation(hash, search);
      try {
        setUser(await getProfile());
      } catch (error) {
        await logout();
        throw error;
      }
    },
    [setUser],
  );

  return (
    <EmailVerificationPage
      portalName="Student Portal"
      continueHref={safeReturnTo ?? "/student/dashboard"}
      signInHref={safeReturnTo ? `/student?returnTo=${encodeURIComponent(safeReturnTo)}` : "/student"}
      verify={verify}
    />
  );
}
