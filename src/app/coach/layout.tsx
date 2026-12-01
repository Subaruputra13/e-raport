import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";

const COACH_NAV = [
  { href: "/coach", label: "Ringkasan" },
  { href: "/coach/attendance", label: "Absensi Latihan" },
  { href: "/coach/targets", label: "Target & Limit" },
  { href: "/coach/time-trials", label: "Time Trial" },
  { href: "/coach/reports", label: "E-Rapor" },
];

export default async function CoachLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireAuth(["coach"]);

  return (
    <AppShell profile={profile} title="Portal Pelatih">
      <nav
        aria-label="Navigasi Pelatih"
        className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-4"
      >
        {COACH_NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:border-blue-600 hover:bg-blue-50 hover:text-blue-800"
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {children}
    </AppShell>
  );
}
