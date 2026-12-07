"use client";

import { useActionState } from "react";
import { updateAthleteAction, type AdminActionState } from "@/app/actions/admin";
import type { Database } from "@/types/database";

type Athlete = Database["public"]["Tables"]["athletes"]["Row"];

const initialState: AdminActionState = {};

const inputClass = "min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base";
const labelClass = "mb-1 block text-sm font-semibold text-slate-800";

export function EditAthleteForm({
  athlete,
  photoUrl,
}: {
  athlete: Athlete;
  photoUrl: string | null;
}) {
  const [state, formAction, pending] = useActionState(updateAthleteAction, initialState);

  return (
    // React 19 mereset form setelah server action; remount agar nilai awal mengikuti data tersimpan
    <form key={athlete.updated_at} action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={athlete.id} />

      {state.error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {state.error}
        </div>
      )}
      {state.success && (
        <div role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {state.success}
        </div>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex h-40 w-30 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-300 bg-slate-50 text-xs text-slate-500">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl} alt={`Foto ${athlete.full_name}`} className="h-full w-full object-cover" />
          ) : (
            "Belum ada foto"
          )}
        </div>
        <div className="flex-1">
          <label htmlFor="e_photo" className={labelClass}>
            {photoUrl ? "Ganti Foto Atlet" : "Unggah Foto Atlet"}
          </label>
          <input
            id="e_photo"
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="block w-full text-sm text-slate-700 file:mr-3 file:min-h-12 file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:font-semibold file:text-brand-800"
          />
          <p className="mt-1 text-xs text-slate-500">
            JPG, PNG, atau WebP, maksimal 2 MB. Sebaiknya foto tegak (3x4). Kosongkan jika tidak diganti.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="e_name" className={labelClass}>Nama Lengkap Atlet</label>
          <input id="e_name" name="full_name" required defaultValue={athlete.full_name} className={inputClass} />
        </div>

        <div>
          <label htmlFor="e_nick" className={labelClass}>Nama Panggilan</label>
          <input id="e_nick" name="nickname" defaultValue={athlete.nickname ?? ""} className={inputClass} />
        </div>

        <div>
          <label htmlFor="e_pob" className={labelClass}>Tempat Lahir</label>
          <input
            id="e_pob"
            name="birth_place"
            placeholder="Surabaya"
            defaultValue={athlete.birth_place ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="e_dob" className={labelClass}>Tanggal Lahir</label>
          <input
            id="e_dob"
            name="birth_date"
            type="date"
            required
            defaultValue={athlete.birth_date}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="e_gender" className={labelClass}>Jenis Kelamin</label>
          <select
            id="e_gender"
            name="gender"
            required
            defaultValue={athlete.gender}
            className={`${inputClass} bg-white`}
          >
            <option value="male">Putra</option>
            <option value="female">Putri</option>
          </select>
        </div>

        <div>
          <label htmlFor="e_join" className={labelClass}>Tanggal Bergabung</label>
          <input
            id="e_join"
            name="join_date"
            type="date"
            required
            defaultValue={athlete.join_date}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="e_stroke" className={labelClass}>Gaya Utama</label>
          <input
            id="e_stroke"
            name="main_stroke"
            placeholder="Gaya Bebas / Gaya Dada"
            defaultValue={athlete.main_stroke ?? ""}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="e_nisn" className={labelClass}>NISN / ID Anggota</label>
          <input
            id="e_nisn"
            name="nisn_or_member_id"
            defaultValue={athlete.nisn_or_member_id ?? ""}
            className={inputClass}
          />
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Cabang dan pelatih diubah dari daftar atlet.
      </p>

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-lg bg-brand-700 px-6 text-base font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
      >
        {pending ? "Menyimpan..." : "Simpan Biodata"}
      </button>
    </form>
  );
}
