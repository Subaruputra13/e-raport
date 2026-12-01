"use client";

import { useActionState } from "react";
import {
  createSemesterAction,
  type AdminActionState,
} from "@/app/actions/admin";

const initialState: AdminActionState = {};

export function CreateSemesterForm() {
  const [state, formAction, pending] = useActionState(
    createSemesterAction,
    initialState
  );
  const currentYear = new Date().getFullYear();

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
          <label htmlFor="s_name" className="mb-1 block text-sm font-semibold text-slate-800">
            Nama Semester
          </label>
          <input
            id="s_name"
            name="name"
            required
            placeholder="Semester Ganjil (Jul - Des 2026)"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="s_year" className="mb-1 block text-sm font-semibold text-slate-800">
            Tahun Akademik (Acuan KU)
          </label>
          <input
            id="s_year"
            name="academic_year"
            type="number"
            required
            defaultValue={currentYear}
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="s_start" className="mb-1 block text-sm font-semibold text-slate-800">
            Tanggal Mulai
          </label>
          <input
            id="s_start"
            name="start_date"
            type="date"
            required
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="s_end" className="mb-1 block text-sm font-semibold text-slate-800">
            Tanggal Selesai
          </label>
          <input
            id="s_end"
            name="end_date"
            type="date"
            required
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="s_coach" className="mb-1 block text-sm font-semibold text-slate-800">
            Nama Kepala Pelatih (TTD PDF)
          </label>
          <input
            id="s_coach"
            name="head_coach_name"
            placeholder="Opsional"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="s_leader" className="mb-1 block text-sm font-semibold text-slate-800">
            Nama Ketua Klub (TTD PDF)
          </label>
          <input
            id="s_leader"
            name="club_leader_name"
            placeholder="Opsional"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-lg bg-blue-700 px-6 text-base font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
      >
        {pending ? "Menyimpan..." : "Tambah Semester"}
      </button>
    </form>
  );
}
