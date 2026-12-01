import Link from "next/link";
import { ROLE_HOME, ROLE_LABEL, type Profile } from "@/lib/auth";
import { logoutAction } from "@/app/actions/auth";

export function AppShell({
  profile,
  title,
  children,
}: {
  profile: Profile;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href={ROLE_HOME[profile.role]}
              className="text-base font-bold text-blue-800 hover:text-blue-900"
            >
              SF Winner E-Rapor
            </Link>
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
              {ROLE_LABEL[profile.role]}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/profile"
              className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              {profile.full_name}
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className="min-h-12 rounded-lg bg-slate-900 px-3.5 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <h1 className="mb-6 text-2xl font-bold text-slate-900">{title}</h1>
        {children}
      </main>
    </div>
  );
}
