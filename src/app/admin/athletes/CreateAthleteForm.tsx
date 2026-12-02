"use client";

import { useActionState } from "react";
import {
  createAthleteAction,
  type AdminActionState,
} from "@/app/actions/admin";
import { getTodayJakarta } from "@/lib/domain";

const initialState: AdminActionState = {};

export function CreateAthleteForm() {
  const [state, formAction, pending] = useActionState(
    createAthleteAction,
    initialState
  );
  const today = getTodayJakarta();

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {state.error}
        </div>
      )}
      {state.success && (
        <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {state.success}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="a_name" className="mb-1 block text-sm font-semibold text-slate-800">
            Nama Lengkap Atlet
          </label>
          <input
            id="a_name"
            name="full_name"
            required
            placeholder="Bima Pratama"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="a_nick" className="mb-1 block text-sm font-semibold text-slate-800">
            Nama Panggilan
          </label>
          <input
            id="a_nick"
            name="nickname"
            placeholder="Bima"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="a_dob" className="mb-1 block text-sm font-semibold text-slate-800">
            Tanggal Lahir (Untuk KU Otomatis)
          </label>
          <input
            id="a_dob"
            name="birth_date"
            type="date"
            required
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="a_gender" className="mb-1 block text-sm font-semibold text-slate-800">
            Jenis Kelamin
          </label>
          <select
            id="a_gender"
            name="gender"
            required
            defaultValue="male"
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base"
          >
            <option value="male">Putra</option>
            <option value="female">Putri</option>
          </select>
        </div>

        <div>
          <label htmlFor="a_join" className="mb-1 block text-sm font-semibold text-slate-800">
            Tanggal Bergabung (`join_date`)
          </label>
          <input
            id="a_join"
            name="join_date"
            type="date"
            required
            defaultValue={today}
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="a_stroke" className="mb-1 block text-sm font-semibold text-slate-800">
            Gaya Utama
          </label>
          <input
            id="a_stroke"
            name="main_stroke"
            placeholder="Gaya Bebas / Gaya Dada"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="a_nisn" className="mb-1 block text-sm font-semibold text-slate-800">
            NISN / ID Anggota (Opsional, Unik)
          </label>
          <input
            id="a_nisn"
            name="nisn_or_member_id"
            placeholder="SFW-2026-001"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-lg bg-blue-700 px-6 text-base font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
      >
        {pending ? "Menyimpan..." : "Daftarkan Atlet"}
      </button>
    </form>
  );
}
