import { requireAuth } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { ProfileForms } from "./ProfileForms";

export default async function ProfilePage() {
  const { profile, email } = await requireAuth();

  return (
    <AppShell profile={profile} title="Profil Saya">
      <ProfileForms profile={profile} email={email} />
    </AppShell>
  );
}
