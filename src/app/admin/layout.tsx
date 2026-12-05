import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";

const ADMIN_NAV = [
  { href: "/admin", label: "Ringkasan" },
  { href: "/admin/users", label: "Akun" },
  { href: "/admin/semesters", label: "Semester" },
  { href: "/admin/branches", label: "Cabang" },
  { href: "/admin/athletes", label: "Atlet" },
  { href: "/admin/relations", label: "Relasi Ortu" },
  { href: "/admin/reports", label: "E-Rapor" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireAuth(["admin"]);

  return (
    <AppShell profile={profile} title="Panel Admin">
      <nav
        aria-label="Navigasi Admin"
        className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-4"
      >
        {ADMIN_NAV.map((item) => (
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
