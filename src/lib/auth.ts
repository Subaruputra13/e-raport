import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ROLE_HOME } from "@/lib/domain";
import type { Database, UserRole } from "@/types/database";

export { ROLE_HOME, ROLE_LABEL } from "@/lib/domain";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export async function getCurrentUserProfile(): Promise<{
  userId: string;
  email: string;
  profile: Profile;
} | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile) return null;

  return {
    userId: user.id,
    email: user.email ?? "",
    profile,
  };
}

export async function requireAuth(allowedRoles?: UserRole[]) {
  const session = await getCurrentUserProfile();

  if (!session || !session.profile.is_active) {
    redirect("/login?error=inactive");
  }

  if (session.profile.must_change_password) {
    redirect("/change-password");
  }

  if (allowedRoles && !allowedRoles.includes(session.profile.role)) {
    redirect(ROLE_HOME[session.profile.role]);
  }

  return session;
}
