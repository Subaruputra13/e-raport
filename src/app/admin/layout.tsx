import { requireAuth } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireAuth(["admin"]);

  return (
    <AppShell profile={profile} title="Panel Admin">
      {children}
    </AppShell>
  );
}
