import { Skeleton } from "@/components/ui/skeleton";

export function TutorDashboardSkeleton() {
  return (
    <div
      className="tutor-dashboard-skeleton mx-auto w-full max-w-[1200px] px-1 pb-24 sm:px-2 lg:pb-8"
      aria-busy="true"
      aria-label="Loading tutor dashboard"
    >
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="space-y-3">
          <Skeleton className="h-9 w-80 max-w-full sm:h-12 sm:w-[520px]" />
          <Skeleton className="h-4 w-[520px] max-w-[85%]" />
        </div>
        <Skeleton className="hidden h-12 w-52 shrink-0 rounded-full sm:block" />
      </header>
      <section className="mb-6 grid grid-cols-2 gap-3 sm:mb-10 sm:grid-cols-4 sm:gap-5">
        {[0, 1, 2, 3].map((item) => (
          <article
            key={item}
            className="flex min-h-[112px] flex-col justify-between rounded-xl border border-border bg-card p-4"
          >
            <div className="flex items-start justify-between">
              <Skeleton className="h-8 w-14" />
              <Skeleton className="h-6 w-6 rounded-full" />
            </div>
            <Skeleton className="mt-2 h-4 w-[70%]" />
          </article>
        ))}
      </section>
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-4 py-4 sm:px-6 sm:py-5">
          <Skeleton className="h-5 w-40" />
        </div>
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="flex items-center border-b border-border px-4 py-4 last:border-b-0 sm:px-6 sm:py-5"
          >
            <Skeleton className="mr-3 h-[70px] w-[70px] shrink-0 rounded-lg sm:mr-5 sm:h-[65px] sm:w-[100px]" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-[55%]" />
              <Skeleton className="h-3.5 w-[30%]" />
              <Skeleton className="h-5 w-20 rounded" />
            </div>
            <Skeleton className="ml-3 h-4 w-4 rounded" />
          </div>
        ))}
      </section>
    </div>
  );
}

export function TutorPageSkeleton({
  variant = "table",
}: {
  variant?:
    | "table"
    | "students"
    | "certificates"
    | "builder"
    | "courses"
    | "analytics"
    | "assignments"
    | "quizzes"
    | "messages";
}) {
  if (variant === "builder") {
    return (
      <div
        className="tutor-page-skeleton mx-auto w-full max-w-[1200px] px-1 pb-24 sm:px-2 lg:pb-8"
        aria-busy="true"
        aria-label="Loading course builder"
      >
        <div className="mb-6 rounded-[14px] bg-card px-3 py-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:px-10 sm:pb-6 sm:pt-7">
          <ol className="flex items-start">
            {["Details", "Outcomes", "Curriculum", "Learning Plan", "Status"].map((label) => (
              <li key={label} className="flex min-w-0 flex-1 flex-col items-center">
                <Skeleton className="mb-2.5 h-8 w-8 rounded-full sm:h-10 sm:w-10" />
                <Skeleton className="h-3.5 w-12 max-w-[80%] rounded sm:w-20" />
              </li>
            ))}
          </ol>
        </div>
        <section className="rounded-xl border border-border bg-card p-4 shadow-[0_1px_3px_rgba(0,0,0,0.1)] sm:p-8">
          <Skeleton className="mb-6 h-7 w-24" />
          <div className="border-t border-border pt-5">
            <div className="grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-2">
              {[0, 1].map((item) => (
                <div key={item} className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-12 w-full rounded-lg" />
                </div>
              ))}
              <div className="space-y-2 md:col-span-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-24 w-full rounded-lg" />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3 md:col-span-2">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-72 max-w-[70vw]" />
                </div>
                <Skeleton className="h-5 w-5 rounded" />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-12 w-full rounded-lg" />
              </div>
              <div className="space-y-3 md:col-span-2">
                <Skeleton className="h-4 w-52" />
                <Skeleton className="h-11 w-full rounded-lg" />
                <Skeleton className="h-11 w-full rounded-lg" />
              </div>
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-12 w-full rounded-lg" />
                </div>
              ))}
            </div>
          </div>
        </section>
        <div className="mt-6 flex justify-end">
          <Skeleton className="h-11 w-28 rounded-lg" />
        </div>
      </div>
    );
  }

  if (variant === "courses") {
    return (
      <div
        className="tutor-page-skeleton mx-auto w-full max-w-[1200px] space-y-5 px-1 pb-24 sm:px-2 lg:pb-8"
        aria-busy="true"
        aria-label="Loading courses"
      >
        <header className="rounded-xl border border-border bg-card p-5 sm:p-7">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="mt-3 h-4 w-72 max-w-full" />
        </header>
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 sm:p-6"
          >
            <Skeleton className="h-20 w-20 shrink-0 rounded-lg sm:h-24 sm:w-36" />
            <div className="min-w-0 flex-1 space-y-3">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-5 w-24 rounded" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === "analytics") {
    return (
      <div
        className="tutor-page-skeleton mx-auto w-full max-w-[1200px] space-y-6 px-1 pb-24 sm:px-2 lg:pb-8"
        aria-busy="true"
        aria-label="Loading analytics"
      >
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-96 max-w-full" />
          </div>
          <Skeleton className="h-10 w-36 rounded-lg" />
        </header>
        <section className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <article key={item} className="space-y-3 rounded-xl border border-border bg-card p-5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-9 w-20" />
            </article>
          ))}
        </section>
        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="border-b border-border px-5 py-4">
            <Skeleton className="h-5 w-40" />
          </div>
          {[0, 1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="flex flex-wrap items-center gap-4 border-b border-border px-5 py-4 last:border-b-0"
            >
              <Skeleton className="h-14 w-20 shrink-0 rounded-lg" />
              <Skeleton className="h-5 min-w-0 flex-1" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-24 rounded-md" />
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (variant === "assignments") {
    return (
      <div
        className="tutor-page-skeleton mx-auto w-full max-w-7xl space-y-6 px-3 pb-24 sm:px-6 lg:pb-8"
        aria-busy="true"
        aria-label="Loading tutor assignments"
      >
        <header className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
          <div className="space-y-2">
            <Skeleton className="h-7 w-44" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-24 rounded-lg" />
            <Skeleton className="h-10 w-40 rounded-lg" />
          </div>
        </header>
        <section className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <article key={item} className="space-y-3 rounded-xl border border-border bg-card p-4">
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-4 w-28" />
            </article>
          ))}
        </section>
        <Skeleton className="h-10 w-full max-w-md rounded-lg" />
        <section className="space-y-3">
          {[0, 1, 2, 3].map((item) => (
            <article
              key={item}
              className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-5"
            >
              <div className="space-y-2">
                <Skeleton className="h-5 w-56 max-w-full" />
                <Skeleton className="h-4 w-40" />
              </div>
              <Skeleton className="h-4 w-28" />
            </article>
          ))}
        </section>
      </div>
    );
  }

  if (variant === "quizzes") {
    return (
      <div
        className="tutor-page-skeleton mx-auto w-full max-w-7xl space-y-6 px-3 pb-24 sm:px-6 lg:pb-8"
        aria-busy="true"
        aria-label="Loading tutor quizzes"
      >
        <header className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
          <div className="space-y-2">
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-24 rounded-lg" />
            <Skeleton className="h-10 w-32 rounded-lg" />
          </div>
        </header>
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <article key={item} className="space-y-3 rounded-xl border border-border bg-card p-4">
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-4 w-28" />
            </article>
          ))}
        </section>
        <section className="grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="space-y-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ))}
        </section>
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-5 w-32" />
            {[0, 1, 2, 3].map((item) => (
              <article key={item} className="space-y-2 rounded-lg border border-border p-4">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </article>
            ))}
          </section>
          <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-32 w-full rounded-lg" />
            {[0, 1, 2].map((item) => (
              <Skeleton key={item} className="h-10 w-full rounded-lg" />
            ))}
          </section>
        </div>
      </div>
    );
  }

  if (variant === "messages") {
    return (
      <div
        className="tutor-page-skeleton -mx-3 -my-4 overflow-hidden border-y border-border bg-card lg:-mx-8 lg:-my-8"
        aria-busy="true"
        aria-label="Loading messages"
      >
        <div className="grid min-h-[calc(100vh-4rem)] grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="border-b border-border bg-card lg:border-b-0 lg:border-r">
            <div className="border-b border-border p-4">
              <Skeleton className="h-5 w-28" />
            </div>
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="flex items-start gap-3 border-b border-border p-4">
                <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex justify-between gap-2">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-8" />
                  </div>
                  <Skeleton className="h-3 w-4/5" />
                </div>
              </div>
            ))}
          </aside>
          <section className="flex min-h-[420px] flex-col bg-background">
            <header className="space-y-2 border-b border-border bg-card px-6 py-4">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-48" />
            </header>
            <div className="flex flex-1 flex-col justify-end gap-4 overflow-hidden p-6">
              {[0, 1, 2].map((item) => (
                <div key={item} className={`flex ${item === 1 ? "justify-end" : "justify-start"}`}>
                  <Skeleton
                    className={`h-12 max-w-[80%] rounded-2xl ${item === 1 ? "w-80" : "w-72"}`}
                  />
                </div>
              ))}
            </div>
            <footer className="border-t border-border bg-card p-4">
              <Skeleton className="h-11 w-full rounded-xl" />
            </footer>
          </section>
        </div>
      </div>
    );
  }

  const isCertificates = variant === "certificates";
  const isStudents = variant === "students";

  return (
    <div
      className="tutor-page-skeleton mx-auto w-full max-w-[1200px] space-y-6 px-1 pb-24 sm:px-2 lg:pb-8"
      aria-busy="true"
      aria-label={
        isCertificates
          ? "Loading certificates"
          : isStudents
            ? "Loading students"
            : "Loading content"
      }
    >
      <div className="flex items-center justify-between rounded-2xl border border-border bg-card p-5">
        <div className="space-y-2">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-4 w-64 max-w-[70%]" />
        </div>
        {isStudents && <Skeleton className="h-10 w-16 rounded-lg" />}
      </div>
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 md:flex-row md:items-center">
        <Skeleton className="h-12 flex-1 rounded-lg" />
        <div className="flex gap-4">
          <Skeleton className="h-12 w-full rounded-lg md:w-[180px]" />
          <Skeleton className="h-12 w-full rounded-lg md:w-[180px]" />
        </div>
      </div>
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="grid grid-cols-[1.4fr_2fr_1.5fr_1fr] gap-6 border-b border-border px-6 py-[18px]">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-4 w-[70%]" />
          ))}
        </div>
        {[0, 1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="grid grid-cols-[1.4fr_2fr_1.5fr_1fr] items-center gap-6 border-b border-border px-6 py-5 last:border-b-0"
          >
            {isCertificates ? (
              <>
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-[70%]" />
                <Skeleton className="h-4 w-[60%]" />
                <Skeleton className="h-5 w-16 rounded" />
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                  <Skeleton className="h-4 w-28" />
                </div>
                <Skeleton className="h-4 w-[70%]" />
                <Skeleton className="h-4 w-[75%]" />
                <Skeleton className="h-4 w-10" />
              </>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
