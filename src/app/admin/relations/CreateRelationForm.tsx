"use client";

import { useActionState } from "react";
import {
  createParentAthleteAction,
  type AdminActionState,
} from "@/app/actions/admin";

const initialState: AdminActionState = {};

export function CreateRelationForm({
  parents,
  athletes,
}: {
  parents: { id: string; full_name: string }[];
  athletes: { id: string; full_name: string }[];
}) {
  const [state, formAction, pending] = useActionState(
    createParentAthleteAction,
    initialState
  );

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

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="r_parent" className="mb-1 block text-sm font-semibold text-slate-800">
            Akun Orang Tua
          </label>
          <select
            id="r_parent"
            name="parent_id"
            required
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base"
          >
            <option value="">-- Pilih Orang Tua --</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="r_athlete" className="mb-1 block text-sm font-semibold text-slate-800">
            Atlet
          </label>
          <select
            id="r_athlete"
            name="athlete_id"
            required
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base"
          >
            <option value="">-- Pilih Atlet --</option>
            {athletes.map((a) => (
              <option key={a.id} value={a.id}>
                {a.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="r_rel" className="mb-1 block text-sm font-semibold text-slate-800">
            Hubungan
          </label>
          <select
            id="r_rel"
            name="relationship"
            defaultValue="Ayah"
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base"
          >
            <option value="Ayah">Ayah</option>
            <option value="Ibu">Ibu</option>
            <option value="Wali">Wali</option>
            <option value="Orang Tua">Orang Tua</option>
          </select>
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-lg bg-brand-700 px-6 text-base font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
      >
        {pending ? "Menghubungkan..." : "Hubungkan"}
      </button>
    </form>
  );
}
