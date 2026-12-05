// Bagian form yang bisa dilipat agar daftar data tidak terdorong jauh ke bawah.
export function FormPanel({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details className="card group overflow-hidden" open={defaultOpen}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-lg font-bold text-slate-900 hover:bg-brand-50">
        <h2>{title}</h2>
        <span className="shrink-0 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white">
          <span className="group-open:hidden">Buka</span>
          <span className="hidden group-open:inline">Tutup</span>
        </span>
      </summary>
      <div className="border-t border-brand-100 p-5 md:p-6">{children}</div>
    </details>
  );
}
