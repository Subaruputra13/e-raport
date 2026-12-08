"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuth, ROLE_LABEL } from "@/lib/auth";
import { toUserError } from "@/lib/error-message";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  buildCredentialWaMessage,
  buildWhatsAppUrl,
  getPortalUrl,
  normalizeWaPhone,
} from "@/lib/domain";
import {
  ATHLETE_PHOTO_BUCKET,
  ATHLETE_PHOTO_MAX_BYTES,
  ATHLETE_PHOTO_TYPES,
} from "@/lib/athlete-photo";
import type { GenderType, UserRole } from "@/types/database";

export interface AdminActionState {
  error?: string;
  success?: string;
  waUrl?: string;
}

const VALID_ROLES: UserRole[] = ["owner", "admin", "coach", "parent"];
const VALID_GENDERS: GenderType[] = ["male", "female"];

// ============================================================================
// FR-01: MANAJEMEN AKUN
// ============================================================================

export async function createUserAction(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAuth(["admin"]);

  const fullName = String(formData.get("full_name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "") as UserRole;
  const rawPhone = String(formData.get("phone") ?? "").trim();
  const phone = normalizeWaPhone(rawPhone);
  const branchId = String(formData.get("branch_id") ?? "").trim();

  if (!fullName || !email || !password) {
    return { error: "Nama, email, dan password sementara wajib diisi." };
  }
  if (password.length < 8) {
    return { error: "Password sementara minimal 8 karakter." };
  }
  if (!VALID_ROLES.includes(role)) {
    return { error: "Peran tidak valid." };
  }
  if (role === "coach" && !branchId) {
    return { error: "Pilih cabang untuk akun Pelatih." };
  }

  const admin = createAdminClient();
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (authError || !created.user) {
    return { error: toUserError(authError, "Gagal membuat akun.") };
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: created.user.id,
    full_name: fullName,
    role,
    phone,
    must_change_password: true,
    is_active: true,
    branch_id: role === "coach" ? branchId : null,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: toUserError(profileError, "Gagal membuat profil akun.") };
  }

  const waUrl = buildWhatsAppUrl(
    phone,
    buildCredentialWaMessage({
      fullName,
      email,
      tempPassword: password,
      roleLabel: ROLE_LABEL[role],
      portalUrl: getPortalUrl(),
    })
  );

  revalidatePath("/admin");
  revalidatePath("/admin/users");
  return {
    success: `Akun ${fullName} (${email}) berhasil dibuat.`,
    waUrl,
  };
}

export async function toggleUserActiveAction(formData: FormData) {
  const { userId } = await requireAuth(["admin"]);
  const targetId = String(formData.get("id") ?? "");
  const nextActive = formData.get("next_active") === "true";

  if (!targetId || targetId === userId) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ is_active: nextActive })
    .eq("id", targetId);

  if (error) {
    redirect(`/admin/users?err=${encodeURIComponent(toUserError(error, "Gagal mengubah status akun."))}`);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/users");
}

export async function resetUserPasswordAction(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAuth(["admin"]);

  const targetId = String(formData.get("id") ?? "");
  const tempPassword = String(formData.get("password") ?? "");

  if (!targetId || tempPassword.length < 8) {
    return { error: "Password sementara minimal 8 karakter." };
  }

  const admin = createAdminClient();
  const { data: userRes, error: authErr } = await admin.auth.admin.updateUserById(
    targetId,
    { password: tempPassword }
  );

  if (authErr || !userRes.user) {
    return { error: toUserError(authErr, "Gagal mengatur ulang kata sandi.") };
  }

  const { data: profile } = await admin
    .from("profiles")
    .update({ must_change_password: true })
    .eq("id", targetId)
    .select("full_name, role, phone")
    .single();

  const waUrl = profile
    ? buildWhatsAppUrl(
        profile.phone,
        buildCredentialWaMessage({
          fullName: profile.full_name,
          email: userRes.user.email ?? "",
          tempPassword,
          roleLabel: ROLE_LABEL[profile.role],
          portalUrl: getPortalUrl(),
        })
      )
    : undefined;

  revalidatePath("/admin/users");
  return {
    success: `Password sementara untuk ${profile?.full_name ?? "pengguna"} diperbarui.`,
    waUrl,
  };
}

/** Admin memindahkan pelatih ke cabang lain. Atlet binaannya di cabang lama otomatis dilepas oleh trigger database. */
export async function updateCoachBranchAction(formData: FormData) {
  await requireAuth(["admin"]);
  const coachId = String(formData.get("id") ?? "");
  const branchId = String(formData.get("branch_id") ?? "").trim();
  if (!coachId || !branchId) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ branch_id: branchId })
    .eq("id", coachId)
    .eq("role", "coach");

  if (error) {
    redirect(`/admin/users?err=${encodeURIComponent(toUserError(error, "Gagal memindahkan cabang pelatih."))}`);
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/athletes");
}

// ============================================================================
// FR-03: MANAJEMEN SEMESTER & KONTROL RAPOR
// ============================================================================

export async function createSemesterAction(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAuth(["admin"]);

  const name = String(formData.get("name") ?? "").trim();
  const academicYear = Number(formData.get("academic_year"));
  const startDate = String(formData.get("start_date") ?? "");
  const endDate = String(formData.get("end_date") ?? "");
  const clubLeaderName = String(formData.get("club_leader_name") ?? "").trim() || null;

  if (!name || !academicYear || !startDate || !endDate) {
    return { error: "Nama, tahun akademik, tanggal mulai, dan selesai wajib diisi." };
  }
  if (endDate < startDate) {
    return { error: "Tanggal selesai tidak boleh lebih awal dari tanggal mulai." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("semesters").insert({
    name,
    academic_year: academicYear,
    start_date: startDate,
    end_date: endDate,
    club_leader_name: clubLeaderName,
  });

  if (error) return { error: toUserError(error, "Gagal menambahkan semester.") };

  revalidatePath("/admin");
  revalidatePath("/admin/semesters");
  return { success: `Semester "${name}" berhasil ditambahkan.` };
}

export async function setActiveSemesterAction(formData: FormData) {
  await requireAuth(["admin"]);
  const semesterId = String(formData.get("id") ?? "");
  if (!semesterId) return;

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_active_semester", {
    p_semester_id: semesterId,
  });

  if (error) {
    redirect(`/admin/semesters?err=${encodeURIComponent(toUserError(error, "Gagal mengaktifkan semester."))}`);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/semesters");
}

export async function toggleReportOpenAction(formData: FormData) {
  await requireAuth(["admin"]);
  const semesterId = String(formData.get("id") ?? "");
  const nextOpen = formData.get("next_open") === "true";
  if (!semesterId) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("semesters")
    .update({ is_report_open: nextOpen })
    .eq("id", semesterId);

  if (error) {
    redirect(`/admin/semesters?err=${encodeURIComponent(toUserError(error, "Gagal mengubah periode rapor."))}`);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/semesters");
}

/**
 * Kotak identitas & antropometri di halaman 2 rapor (Nama, KU, Tinggi, Berat,
 * Rentang Lengan) untuk semua cabang pada semester ini. Datanya tetap tersimpan.
 */
export async function toggleSemesterReportIdentityAction(formData: FormData) {
  await requireAuth(["admin"]);
  const semesterId = String(formData.get("id") ?? "");
  const nextValue = formData.get("next_value") === "true";
  if (!semesterId) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("semesters")
    .update({ show_report_identity: nextValue })
    .eq("id", semesterId);

  if (error) {
    redirect(`/admin/semesters?err=${encodeURIComponent(toUserError(error, "Gagal mengubah tampilan identitas rapor."))}`);
  }

  revalidatePath("/admin/semesters");
  revalidatePath("/reports/[id]", "page");
}

// ============================================================================
// FR-17: MANAJEMEN CABANG
// ============================================================================

export async function createBranchAction(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAuth(["admin"]);
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Nama cabang wajib diisi." };

  const supabase = await createClient();
  const { error } = await supabase.from("branches").insert({ name });

  if (error) {
    if (error.code === "23505") return { error: "Nama cabang sudah dipakai." };
    return { error: toUserError(error, "Gagal menambahkan cabang.") };
  }

  revalidatePath("/admin/branches");
  return { success: `Cabang "${name}" berhasil ditambahkan.` };
}

export async function renameBranchAction(formData: FormData) {
  await requireAuth(["admin"]);
  const branchId = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!branchId) return;
  if (!name) {
    redirect(`/admin/branches?err=${encodeURIComponent("Nama cabang wajib diisi.")}`);
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("branches")
    .update({ name })
    .eq("id", branchId);

  if (error) {
    const message = error.code === "23505" ? "Nama cabang sudah dipakai." : toUserError(error, "Gagal mengubah nama cabang.");
    redirect(`/admin/branches?err=${encodeURIComponent(message)}`);
  }

  revalidatePath("/admin/branches");
  revalidatePath("/admin/athletes");
  revalidatePath("/admin/users");
}

export async function toggleBranchActiveAction(formData: FormData) {
  await requireAuth(["admin"]);
  const branchId = String(formData.get("id") ?? "");
  const nextActive = formData.get("next_active") === "true";
  if (!branchId) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("branches")
    .update({ is_active: nextActive })
    .eq("id", branchId);

  if (error) {
    redirect(`/admin/branches?err=${encodeURIComponent(toUserError(error, "Gagal mengubah status cabang."))}`);
  }

  revalidatePath("/admin/branches");
}

/** Cabang yang punya kolam 20m boleh mencatat time trial latihan nomor 20m. */
export async function toggleBranchPool20mAction(formData: FormData) {
  await requireAuth(["admin"]);
  const branchId = String(formData.get("id") ?? "");
  const nextValue = formData.get("next_value") === "true";
  if (!branchId) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("branches")
    .update({ has_pool_20m: nextValue })
    .eq("id", branchId);

  if (error) {
    redirect(`/admin/branches?err=${encodeURIComponent(toUserError(error, "Gagal mengubah pengaturan kolam 20m."))}`);
  }

  revalidatePath("/admin/branches");
  revalidatePath("/coach/time-trials");
}

/**
 * Absensi cabang untuk satu semester. Jika nonaktif, rapor atlet cabang itu pada
 * semester itu tidak menampilkan rekap kehadiran. Semester lain tidak terpengaruh.
 */
export async function toggleBranchAttendanceAction(formData: FormData) {
  await requireAuth(["admin"]);
  const branchId = String(formData.get("id") ?? "");
  const semesterId = String(formData.get("semester_id") ?? "");
  const nextValue = formData.get("next_value") === "true";
  if (!branchId || !semesterId) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("branch_semester_settings")
    .upsert(
      { branch_id: branchId, semester_id: semesterId, attendance_enabled: nextValue },
      { onConflict: "branch_id,semester_id" }
    );

  if (error) {
    redirect(`/admin/branches?err=${encodeURIComponent(toUserError(error, "Gagal mengubah pengaturan absensi cabang."))}`);
  }

  revalidatePath("/admin/branches");
  revalidatePath("/admin/reports");
  revalidatePath("/owner");
  revalidatePath("/parent");
  revalidatePath("/reports/[id]", "page");
}

// ============================================================================
// FR-04: PROFIL ATLET
// ============================================================================

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Ambil file foto dari form. `file` kosong jika admin tidak memilih foto. */
function readAthletePhoto(formData: FormData): { file?: File; error?: string } {
  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0) return {};
  if (!ATHLETE_PHOTO_TYPES.includes(photo.type)) {
    return { error: "Format foto harus JPG, PNG, atau WebP." };
  }
  if (photo.size > ATHLETE_PHOTO_MAX_BYTES) {
    return { error: "Ukuran foto maksimal 2 MB." };
  }
  return { file: photo };
}

async function uploadAthletePhoto(
  supabase: ServerClient,
  athleteId: string,
  file: File
): Promise<{ path?: string; error?: string }> {
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  // Nama file berganti tiap upload supaya foto lama tidak tertahan di cache browser
  const path = `${athleteId}/photo-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from(ATHLETE_PHOTO_BUCKET)
    .upload(path, file, { contentType: file.type });
  if (error) return { error: toUserError(error, "Gagal mengunggah foto atlet.") };
  return { path };
}

export async function createAthleteAction(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAuth(["admin"]);

  const fullName = String(formData.get("full_name") ?? "").trim();
  const nickname = String(formData.get("nickname") ?? "").trim() || null;
  const birthPlace = String(formData.get("birth_place") ?? "").trim() || null;
  const birthDate = String(formData.get("birth_date") ?? "");
  const gender = String(formData.get("gender") ?? "") as GenderType;
  const memberId = String(formData.get("nisn_or_member_id") ?? "").trim() || null;
  const mainStroke = String(formData.get("main_stroke") ?? "").trim() || null;
  const joinDate = String(formData.get("join_date") ?? "");
  const branchId = String(formData.get("branch_id") ?? "").trim();
  const coachId = String(formData.get("coach_id") ?? "").trim() || null;

  if (!fullName || !birthDate || !joinDate || !VALID_GENDERS.includes(gender)) {
    return { error: "Nama lengkap, tanggal lahir, jenis kelamin, dan tanggal gabung wajib diisi." };
  }
  if (!branchId) {
    return { error: "Pilih cabang atlet." };
  }

  // Foto dicek sebelum atlet disimpan, supaya file yang salah tidak menghasilkan atlet tanpa foto
  const photo = readAthletePhoto(formData);
  if (photo.error) return { error: photo.error };

  const supabase = await createClient();
  const { data: athlete, error } = await supabase
    .from("athletes")
    .insert({
      full_name: fullName,
      nickname,
      birth_place: birthPlace,
      birth_date: birthDate,
      gender,
      nisn_or_member_id: memberId,
      main_stroke: mainStroke,
      join_date: joinDate,
      branch_id: branchId,
      coach_id: coachId,
    })
    .select("id")
    .single();

  if (error) return { error: toUserError(error, "Gagal mendaftarkan atlet.") };

  revalidatePath("/admin");
  revalidatePath("/admin/athletes");

  if (photo.file) {
    const photoFailed = `Atlet ${fullName} berhasil didaftarkan, tetapi foto gagal disimpan. Unggah ulang foto lewat tombol Edit Biodata.`;
    const upload = await uploadAthletePhoto(supabase, athlete.id, photo.file);
    if (!upload.path) return { error: photoFailed };

    const { error: photoError } = await supabase
      .from("athletes")
      .update({ photo_path: upload.path })
      .eq("id", athlete.id);
    if (photoError) {
      await supabase.storage.from(ATHLETE_PHOTO_BUCKET).remove([upload.path]);
      return { error: photoFailed };
    }
  }

  return { success: `Atlet ${fullName} berhasil didaftarkan.` };
}

export async function toggleAthleteActiveAction(formData: FormData) {
  await requireAuth(["admin"]);
  const athleteId = String(formData.get("id") ?? "");
  const nextActive = formData.get("next_active") === "true";
  if (!athleteId) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("athletes")
    .update({ is_active: nextActive })
    .eq("id", athleteId);

  if (error) {
    redirect(`/admin/athletes?err=${encodeURIComponent(toUserError(error, "Gagal mengubah status atlet."))}`);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/athletes");
}

/** Admin menetapkan cabang & pelatih penanggung jawab atlet. */
export async function updateAthleteAssignmentAction(formData: FormData) {
  await requireAuth(["admin"]);
  const athleteId = String(formData.get("id") ?? "");
  const branchId = String(formData.get("branch_id") ?? "").trim();
  const coachId = String(formData.get("coach_id") ?? "").trim() || null;
  if (!athleteId || !branchId) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("athletes")
    .update({ branch_id: branchId, coach_id: coachId })
    .eq("id", athleteId);

  if (error) {
    redirect(`/admin/athletes?err=${encodeURIComponent(toUserError(error, "Gagal menyimpan penugasan atlet."))}`);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/athletes");
  revalidatePath("/admin/reports");
}

/** Admin mengubah biodata dan foto atlet (halaman 1 rapor). */
export async function updateAthleteAction(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAuth(["admin"]);

  const athleteId = String(formData.get("id") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();
  const nickname = String(formData.get("nickname") ?? "").trim() || null;
  const birthPlace = String(formData.get("birth_place") ?? "").trim() || null;
  const birthDate = String(formData.get("birth_date") ?? "");
  const gender = String(formData.get("gender") ?? "") as GenderType;
  const memberId = String(formData.get("nisn_or_member_id") ?? "").trim() || null;
  const mainStroke = String(formData.get("main_stroke") ?? "").trim() || null;
  const joinDate = String(formData.get("join_date") ?? "");

  if (!athleteId) return { error: "Atlet tidak ditemukan." };
  if (!fullName || !birthDate || !joinDate || !VALID_GENDERS.includes(gender)) {
    return { error: "Nama lengkap, tanggal lahir, jenis kelamin, dan tanggal gabung wajib diisi." };
  }

  const photo = readAthletePhoto(formData);
  if (photo.error) return { error: photo.error };

  const supabase = await createClient();
  let photoPath: string | undefined;

  if (photo.file) {
    const upload = await uploadAthletePhoto(supabase, athleteId, photo.file);
    if (!upload.path) return { error: upload.error };
    photoPath = upload.path;
  }

  const { data: previous } = await supabase
    .from("athletes")
    .select("photo_path")
    .eq("id", athleteId)
    .maybeSingle();

  const { error } = await supabase
    .from("athletes")
    .update({
      full_name: fullName,
      nickname,
      birth_place: birthPlace,
      birth_date: birthDate,
      gender,
      nisn_or_member_id: memberId,
      main_stroke: mainStroke,
      join_date: joinDate,
      ...(photoPath ? { photo_path: photoPath } : {}),
    })
    .eq("id", athleteId);

  if (error) {
    if (photoPath) await supabase.storage.from(ATHLETE_PHOTO_BUCKET).remove([photoPath]);
    return { error: toUserError(error, "Gagal menyimpan biodata atlet.") };
  }

  if (photoPath && previous?.photo_path) {
    await supabase.storage.from(ATHLETE_PHOTO_BUCKET).remove([previous.photo_path]);
  }

  revalidatePath("/admin/athletes");
  revalidatePath(`/admin/athletes/${athleteId}`);
  return { success: `Biodata ${fullName} berhasil disimpan.` };
}

// ============================================================================
// FR-05: RELASI ORANG TUA <-> ATLET
// ============================================================================

export async function createParentAthleteAction(
  _prev: AdminActionState,
  formData: FormData
): Promise<AdminActionState> {
  await requireAuth(["admin"]);

  const parentId = String(formData.get("parent_id") ?? "");
  const athleteId = String(formData.get("athlete_id") ?? "");
  const relationship = String(formData.get("relationship") ?? "Orang Tua").trim() || "Orang Tua";

  if (!parentId || !athleteId) {
    return { error: "Pilih akun Orang Tua dan Atlet terlebih dahulu." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("parent_athletes").insert({
    parent_id: parentId,
    athlete_id: athleteId,
    relationship,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: "Relasi Orang Tua dan Atlet tersebut sudah terdaftar." };
    }
    return { error: toUserError(error, "Gagal menambahkan relasi.") };
  }

  revalidatePath("/admin");
  revalidatePath("/admin/relations");
  return { success: "Relasi berhasil ditambahkan." };
}

export async function deleteParentAthleteAction(formData: FormData) {
  await requireAuth(["admin"]);
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase.from("parent_athletes").delete().eq("id", id);

  if (error) {
    redirect(`/admin/relations?err=${encodeURIComponent(toUserError(error, "Gagal menghapus relasi."))}`);
  }

  revalidatePath("/admin");
  revalidatePath("/admin/relations");
}
