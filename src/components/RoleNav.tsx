"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon, type IconName } from "@/components/Icon";
import type { UserRole } from "@/types/database";

type NavItem = { href: string; label: string; icon: IconName };

const PROFILE: NavItem = { href: "/profile", label: "Profil", icon: "user" };

const NAV: Record<UserRole, NavItem[]> = {
  admin: [
    { href: "/admin", label: "Ringkasan", icon: "home" },
    { href: "/admin/users", label: "Akun", icon: "users" },
    { href: "/admin/semesters", label: "Semester", icon: "calendar" },
    { href: "/admin/branches", label: "Cabang", icon: "pin" },
    { href: "/admin/athletes", label: "Atlet", icon: "swim" },
    { href: "/admin/relations", label: "Relasi Ortu", icon: "link" },
    { href: "/admin/reports", label: "E-Rapor", icon: "file" },
  ],
  coach: [
    { href: "/coach", label: "Ringkasan", icon: "home" },
    { href: "/coach/attendance", label: "Absensi", icon: "check" },
    { href: "/coach/targets", label: "Target", icon: "target" },
    { href: "/coach/time-trials", label: "Time Trial", icon: "clock" },
    { href: "/coach/reports", label: "E-Rapor", icon: "file" },
  ],
  owner: [{ href: "/owner", label: "Beranda", icon: "home" }, PROFILE],
  parent: [{ href: "/parent", label: "Beranda", icon: "home" }, PROFILE],
};

// "side": menu kiri di laptop. "bottom": menu bawah di HP (bisa digeser).
export function RoleNav({ role, variant }: { role: UserRole; variant: "side" | "bottom" }) {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);
  const items = NAV[role];
  // Item pertama adalah halaman ringkasan, jadi hanya aktif saat alamatnya sama persis.
  const isActive = (href: string) =>
    pathname === href || (href !== items[0].href && pathname.startsWith(`${href}/`));
  const side = variant === "side";

  useEffect(() => {
    if (!side) activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname, side]);

  return (
    <nav
      aria-label="Navigasi utama"
      className={
        side
          ? "flex-1 space-y-1 overflow-y-auto px-3"
          : "no-print fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto [scrollbar-width:none] border-t border-brand-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      }
    >
      {items.map((item) => {
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            ref={active ? activeRef : undefined}
            aria-current={active ? "page" : undefined}
            className={
              side
                ? `flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold ${
                    active ? "bg-white text-brand-800" : "text-brand-50 hover:bg-white/10"
                  }`
                : `flex min-h-16 min-w-18 flex-1 flex-col items-center justify-center gap-1 whitespace-nowrap px-2 text-[11px] font-semibold ${
                    active ? "text-brand-700" : "text-slate-500"
                  }`
            }
          >
            <span className={side ? "" : `rounded-full px-3 py-0.5 ${active ? "bg-brand-100" : ""}`}>
              <Icon name={item.icon} />
            </span>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
