import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Daftar pasangan cabang + semester yang absensinya dinonaktifkan Admin.
 * Tanpa baris setelan, absensi dianggap aktif, jadi cukup ambil yang `false`.
 */
export async function getAttendanceOffSet(supabase: ServerClient): Promise<Set<string>> {
  const { data } = await supabase
    .from("branch_semester_settings")
    .select("branch_id, semester_id")
    .eq("attendance_enabled", false);
  return new Set((data ?? []).map((row) => attendanceKey(row.branch_id, row.semester_id)));
}

export function attendanceKey(branchId: string, semesterId: string): string {
  return `${branchId}:${semesterId}`;
}

/** Rekap kehadiran ditampilkan kecuali cabang itu menonaktifkannya untuk semester itu. */
export function isAttendanceShown(
  offSet: Set<string>,
  branchId: string | null | undefined,
  semesterId: string
): boolean {
  if (!branchId) return true;
  return !offSet.has(attendanceKey(branchId, semesterId));
}
