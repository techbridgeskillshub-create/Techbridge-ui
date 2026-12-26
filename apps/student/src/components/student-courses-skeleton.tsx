import { Skeleton } from "@/components/ui/skeleton";

export function StudentCoursesSkeleton() {
  return (
    <div
      className="student-courses-skeleton mx-auto max-w-[1600px] space-y-4 p-3 sm:space-y-6 sm:px-4 md:px-6 lg:px-8 lg:py-8"
      aria-busy="true"
      aria-label="Loading courses"
    >
      <div className="flex flex-col items-end justify-between gap-3 sm:flex-row sm:gap-4">
        <div className="w-full space-y-2 sm:w-auto">
          <Skeleton className="h-8 w-48 max-w-full sm:h-9 sm:w-64" />
          <Skeleton className="h-4 w-72 max-w-[82%]" />
        </div>
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>

      <div className="rounded-xl border border-border bg-card p-3 shadow-sm sm:rounded-2xl sm:p-4 md:p-5">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <Skeleton className="h-12 w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <Skeleton className="h-12 w-full rounded-xl sm:w-28" />
            <Skeleton className="h-12 w-full rounded-xl sm:w-24" />
          </div>
        </div>
        <div className="mt-3 flex gap-2 lg:hidden">
          <Skeleton className="h-10 w-full rounded-xl" />
        </div>
      </div>

      <div className="mx-auto flex max-w-[1000px] items-center justify-between gap-3 border-b border-border pb-3 sm:justify-center sm:gap-8">
        {[0, 1, 2, 3].map((item) => (
          <Skeleton key={item} className="h-5 w-20 max-w-[23%] rounded sm:w-28" />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-10 w-28 rounded-xl" />
      </div>

      <div className="student-courses-skeleton-grid grid w-full grid-cols-1 gap-3 px-1 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div
            key={item}
            className="student-courses-skeleton-card flex min-w-0 flex-col overflow-hidden rounded-[10px] border border-border bg-card"
          >
            <div className="relative h-[105px] shrink-0 overflow-hidden rounded-t-[10px] bg-secondary sm:h-[140px]">
              <Skeleton className="h-full w-full rounded-none" />
              <Skeleton className="absolute right-2.5 top-2.5 h-[30px] w-[30px] rounded-full" />
              <Skeleton className="absolute bottom-2.5 left-2.5 h-6 w-16 rounded" />
            </div>
            <div className="flex flex-1 flex-col p-2.5 sm:p-3">
              <div className="mb-1 flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:justify-between sm:gap-2">
                <Skeleton className="h-9 w-full rounded sm:h-5 sm:flex-1" />
                <Skeleton className="h-5 w-16 rounded sm:w-20" />
              </div>
              <Skeleton className="mb-3 h-3 w-[58%] rounded" />
              <div className="mb-4 flex flex-wrap items-center gap-2 sm:gap-3">
                <Skeleton className="h-3 w-12" />
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-20" />
              </div>
              <div className="mt-auto flex items-center justify-between gap-2">
                <Skeleton className="h-5 w-16 rounded" />
                <Skeleton className="h-8 w-24 rounded-md" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
