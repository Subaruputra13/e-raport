import Link from "next/link";
import { ROLE_HOME, ROLE_LABEL, type Profile } from "@/lib/auth";
import { logoutAction } from "@/app/actions/auth";
import { RoleNav } from "@/components/RoleNav";

function Brand({ profile }: { profile: Profile }) {
  return (
    <Link href={ROLE_HOME[profile.role]} className="flex min-w-0 items-center gap-3">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white p-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-swim.png" alt="" className="size-full object-contain" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold leading-tight md:text-base">
          SF Winner E-Rapor
        </span>
        <span className="block text-xs font-semibold text-brand-200">
          {ROLE_LABEL[profile.role]}
        </span>
      </span>
    </Link>
  );
}

function LogoutButton({ className }: { className: string }) {
  return (
    <form action={logoutAction}>
      <button
        type="submit"
        className={`min-h-12 rounded-xl bg-white px-3.5 text-sm font-semibold text-brand-800 hover:bg-brand-100 ${className}`}
      >
        Keluar
      </button>
    </form>
  );
}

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
    <div className="min-h-screen bg-brand-50 md:flex">
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-4 bg-brand-800 py-4 text-white md:flex">
        <div className="px-4">
          <Brand profile={profile} />
        </div>
        <RoleNav role={profile.role} variant="side" />
        <div className="space-y-2 border-t border-white/20 px-3 pt-3">
          <Link
            href="/profile"
            className="flex min-h-12 items-center rounded-xl px-3 text-sm font-semibold hover:bg-white/10"
          >
            <span className="truncate">{profile.full_name}</span>
          </Link>
          <LogoutButton className="w-full" />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="no-print flex items-center justify-between gap-3 bg-brand-800 px-4 py-3 text-white md:hidden">
          <Brand profile={profile} />
          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/profile"
              className="inline-flex min-h-12 items-center rounded-xl border border-white/40 px-3 text-sm font-semibold"
            >
              Profil
            </Link>
            <LogoutButton className="" />
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 pb-28 md:px-8 md:py-8">
          <h1 className="mb-6 text-2xl font-bold text-brand-950">{title}</h1>
          {children}
        </main>
      </div>

      <RoleNav role={profile.role} variant="bottom" />
    </div>
  );
}
