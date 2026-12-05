"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

// Pilihan disimpan di alamat halaman (?athlete=) agar tetap ada setelah reload.
export function AthleteFilter({
  options,
  selected,
}: {
  options: { id: string; label: string }[];
  selected: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <div className="mb-4 sm:max-w-sm">
      <label htmlFor="athlete_filter" className="mb-1 block text-sm font-semibold text-slate-800">
        Filter Atlet {pending && <span className="font-normal text-slate-500">• memuat...</span>}
      </label>
      <select
        id="athlete_filter"
        value={selected}
        onChange={(e) => {
          const id = e.target.value;
          startTransition(() =>
            router.replace(id ? `${pathname}?athlete=${id}` : pathname, { scroll: false })
          );
        }}
        className="min-h-12 w-full border border-slate-300 px-3.5 text-base"
      >
        <option value="">Semua atlet binaan</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
