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

export function DashboardPageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Cargando tus vacantes"
      className="min-h-screen bg-[#f5f5f7] overflow-x-hidden"
    >
      {/* Sticky header scaffold */}
      <div className="sticky top-0 z-20 apple-glass border-b border-[#e5e5ea]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[11px] apple-shimmer shrink-0" />
            <div className="space-y-1.5">
              <div className="h-4 w-24 rounded-md apple-shimmer" />
              <div className="h-3 w-36 rounded-md apple-shimmer hidden sm:block" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-full apple-shimmer" />
            <div className="h-9 w-9 rounded-full apple-shimmer" />
            <div className="h-9 w-9 rounded-full apple-shimmer" />
          </div>
        </div>
      </div>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5">
        {/* Greeting */}
        <div className="space-y-2">
          <div className="h-7 w-52 rounded-lg apple-shimmer" />
          <div className="h-4 w-72 max-w-full rounded-md apple-shimmer" />
        </div>

        {/* 4 KPI cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="apple-card rounded-[18px] p-4 space-y-2.5">
              <div className="h-3 w-16 rounded apple-shimmer" />
              <div className="h-7 w-12 rounded-md apple-shimmer" />
              <div className="h-3 w-20 rounded apple-shimmer" />
            </div>
          ))}
        </div>

        {/* Filter chips */}
        <div className="flex gap-2 overflow-hidden">
          {[88, 108, 102, 106, 98].map((w, i) => (
            <div
              key={i}
              style={{ width: `${w}px` }}
              className="h-9 rounded-full apple-shimmer shrink-0"
            />
          ))}
        </div>

        {/* Search bar */}
        <div className="h-11 w-full rounded-full apple-shimmer" />

        {/* Vacancy cards scaffold */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
          <VacancyCardSkeleton />
          <VacancyCardSkeleton />
          <VacancyCardSkeleton />
          <VacancyCardSkeleton />
        </div>
      </main>
    </div>
  );
}

export function AdminPageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Cargando panel de administración"
      className="min-h-screen bg-[#f5f5f7] overflow-x-hidden"
    >
      <div className="sticky top-0 z-20 apple-glass border-b border-[#e5e5ea]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[11px] apple-shimmer shrink-0" />
            <div className="space-y-1.5">
              <div className="h-4 w-28 rounded-md apple-shimmer" />
              <div className="h-3 w-40 rounded-md apple-shimmer hidden sm:block" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-24 rounded-full apple-shimmer hidden sm:block" />
            <div className="h-9 w-9 rounded-full apple-shimmer" />
            <div className="h-9 w-9 rounded-full apple-shimmer" />
          </div>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="apple-card rounded-[18px] p-4 space-y-2.5">
              <div className="h-3 w-20 rounded apple-shimmer" />
              <div className="h-7 w-14 rounded-md apple-shimmer" />
              <div className="h-3 w-24 rounded apple-shimmer" />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-2.5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="apple-card rounded-[18px] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-4 w-36 rounded apple-shimmer" />
                  <div className="h-5 w-14 rounded-full apple-shimmer" />
                </div>
                <div className="h-2 w-full rounded-full apple-shimmer" />
                <div className="h-3 w-44 rounded apple-shimmer" />
              </div>
            ))}
          </div>
          <div className="lg:col-span-7 apple-card rounded-[20px] p-5 space-y-4">
            <div className="h-6 w-48 rounded-md apple-shimmer" />
            <div className="divide-y divide-[#f0f0f5]">
              <AdminVacancyRowSkeleton />
              <AdminVacancyRowSkeleton />
              <AdminVacancyRowSkeleton />
              <AdminVacancyRowSkeleton />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
