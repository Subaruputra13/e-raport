"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ROLE_HOME } from "@/lib/auth";
import { normalizeWaPhone } from "@/lib/domain";
import { toUserError } from "@/lib/error-message";

export interface ActionState {
  error?: string;
  success?: string;
}

export async function loginAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Email dan kata sandi wajib diisi." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return { error: "Email atau kata sandi salah." };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active, must_change_password")
    .eq("id", data.user.id)
    .single();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { error: "Akun Anda tidak aktif. Hubungi Admin klub." };
  }

  if (profile.must_change_password) {
    redirect("/change-password");
  }

  redirect(ROLE_HOME[profile.role]);
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function changePasswordAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const newPassword = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (newPassword.length < 8) {
    return { error: "Kata sandi minimal 8 karakter." };
  }
  if (newPassword !== confirmPassword) {
    return { error: "Konfirmasi kata sandi tidak cocok." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { error: authError } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (authError) {
    return { error: toUserError(authError, "Gagal mengubah kata sandi.") };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", user.id)
    .select("role")
    .single();

  if (profileError || !profile) {
    return { error: "Kata sandi diperbarui, tetapi gagal menyinkronkan profil." };
  }

  redirect(ROLE_HOME[profile.role]);
}

export async function updateProfileAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const rawPhone = String(formData.get("phone") ?? "").trim();
  const normalizedPhone = rawPhone ? normalizeWaPhone(rawPhone) : null;
  const avatarFile = formData.get("avatar");

  if (!fullName) {
    return { error: "Nama lengkap wajib diisi." };
  }
  if (rawPhone && !normalizedPhone) {
    return { error: "Nomor WhatsApp tidak valid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let avatarUrl: string | undefined;

  if (avatarFile instanceof File && avatarFile.size > 0) {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(avatarFile.type)) {
      return { error: "Format foto harus JPG, PNG, atau WebP." };
    }
    if (avatarFile.size > 2 * 1024 * 1024) {
      return { error: "Ukuran foto maksimal 2 MB." };
    }

    const ext = avatarFile.type === "image/png" ? "png" : avatarFile.type === "image/webp" ? "webp" : "jpg";
    const filePath = `profiles/${user.id}/avatar.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(filePath, avatarFile, { upsert: true, contentType: avatarFile.type });

    if (uploadError) {
      return { error: toUserError(uploadError, "Gagal mengunggah foto.") };
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from("avatars").getPublicUrl(filePath);
    avatarUrl = `${publicUrl}?v=${Date.now()}`;
  }

  const updates: DatabaseProfileUpdate = {
    full_name: fullName,
    phone: normalizedPhone,
    ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
  };

  const { error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", user.id);

  if (error) {
    return { error: toUserError(error, "Gagal menyimpan profil.") };
  }

  revalidatePath("/profile");
  return { success: "Profil berhasil diperbarui." };
}

interface DatabaseProfileUpdate {
  full_name: string;
  phone: string | null;
  avatar_url?: string;
}

export async function updateOwnPasswordAction(
  _prevState: ActionState,
  formData: FormData
): Promise<ActionState> {
  const newPassword = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (newPassword.length < 8) {
    return { error: "Kata sandi minimal 8 karakter." };
  }
  if (newPassword !== confirmPassword) {
    return { error: "Konfirmasi kata sandi tidak cocok." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: newPassword });

  if (error) {
    return { error: toUserError(error, "Gagal mengubah kata sandi.") };
  }

  return { success: "Kata sandi berhasil diubah." };
}
