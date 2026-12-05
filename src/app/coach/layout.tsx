import { requireAuth } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";

export default async function CoachLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile } = await requireAuth(["coach"]);

  return (
    <AppShell profile={profile} title="Portal Pelatih">
      {children}
    </AppShell>
  );
}
