export default function OwnerLoading() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="animate-pulse">
      <div className="h-3 w-16 rounded bg-sand/70" />
      <div className="mt-3 h-8 w-56 rounded-lg bg-sand/60" />
      <div className="mt-3 h-3 w-80 max-w-full rounded bg-shell" />

      <div className="mt-6 flex flex-wrap gap-1.5">
        {[0, 1, 2, 3, 4].map((item) => (
          <div key={item} className="h-8 w-16 rounded-full border border-line bg-white/60" />
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="rounded-2xl border border-line bg-white/60 p-5">
            <div className="h-2.5 w-16 rounded bg-shell" />
            <div className="mt-4 h-8 w-28 rounded bg-sand/60" />
            <div className="mt-3 h-2.5 w-24 rounded bg-shell" />
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="h-60 rounded-2xl border border-line bg-white/60 p-5 lg:col-span-2">
          <div className="h-2.5 w-36 rounded bg-shell" />
          <div className="mt-8 h-36 rounded-xl bg-cream" />
        </div>
        <div className="h-60 rounded-2xl border border-line bg-white/60 p-5">
          <div className="h-2.5 w-28 rounded bg-shell" />
          <div className="mt-4 space-y-2.5">
            <div className="h-6 rounded-lg bg-cream" />
            <div className="h-6 rounded-lg bg-cream" />
            <div className="h-6 rounded-lg bg-cream" />
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="h-64 rounded-2xl border border-line bg-white/60 p-5 lg:col-span-2">
          <div className="h-2.5 w-28 rounded bg-shell" />
          <div className="mt-4 space-y-3">
            <div className="h-14 rounded-xl bg-cream" />
            <div className="h-14 rounded-xl bg-cream" />
            <div className="h-14 rounded-xl bg-cream" />
          </div>
        </div>
        <div className="h-64 rounded-2xl border border-line bg-white/60 p-5">
          <div className="h-2.5 w-28 rounded bg-shell" />
          <div className="mt-4 space-y-3">
            <div className="h-10 rounded-xl bg-cream" />
            <div className="h-10 rounded-xl bg-cream" />
            <div className="h-10 rounded-xl bg-cream" />
          </div>
        </div>
      </div>
    </div>
  );
}
