export function VacancyCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="apple-card rounded-[20px] p-5 sm:p-6 flex flex-col justify-between gap-4 min-w-0"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <div className="h-5 w-14 rounded-full apple-shimmer" />
            <div className="h-5 w-20 rounded-full apple-shimmer" />
            <div className="h-5 w-24 rounded-full apple-shimmer hidden sm:block" />
          </div>
          <div className="h-5 w-20 rounded-full apple-shimmer shrink-0" />
        </div>

        <div className="space-y-2 pt-0.5">
          <div className="h-5 w-11/12 rounded-lg apple-shimmer" />
          <div className="h-5 w-3/4 rounded-lg apple-shimmer" />
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          <div className="h-4 w-32 rounded-md apple-shimmer" />
          <div className="h-4 w-24 rounded-md apple-shimmer" />
        </div>

        <div className="h-6 w-48 rounded-full apple-shimmer" />
      </div>

      <div className="space-y-2.5 pt-4 mt-1 border-t border-[#f0f0f5]">
        <div className="h-11 w-full rounded-full apple-shimmer" />
        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <div className="h-10 col-span-2 sm:flex-1 rounded-full apple-shimmer" />
          <div className="h-10 sm:w-24 rounded-full apple-shimmer" />
          <div className="h-10 sm:w-24 rounded-full apple-shimmer" />
        </div>
      </div>
    </div>
  );
}

export function AdminVacancyRowSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="p-3.5 flex items-start justify-between gap-3 bg-white"
    >
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2">
          <div className="h-3.5 w-16 rounded-md apple-shimmer shrink-0" />
          <div className="h-4 w-2/3 rounded-md apple-shimmer" />
        </div>
        <div className="h-3.5 w-1/2 rounded-md apple-shimmer" />
      </div>
      <div className="flex flex-col items-end gap-1.5 shrink-0">
        <div className="h-5 w-20 rounded-full apple-shimmer" />
        <div className="h-3.5 w-10 rounded-md apple-shimmer" />
      </div>
    </div>
  );
}
