import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database, UserRole } from "@/types/database";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export const ROLE_HOME: Record<UserRole, string> = {
  owner: "/owner",
  admin: "/admin",
  coach: "/coach",
  parent: "/parent",
};

export const ROLE_LABEL: Record<UserRole, string> = {
  owner: "Owner",
  admin: "Admin",
  coach: "Pelatih",
  parent: "Orang Tua",
};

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
