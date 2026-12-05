"use client";

import { useActionState } from "react";
import { createBranchAction, type AdminActionState } from "@/app/actions/admin";

const initialState: AdminActionState = {};

export function CreateBranchForm() {
  const [state, formAction, pending] = useActionState(createBranchAction, initialState);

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

      <div>
        <label htmlFor="b_name" className="mb-1 block text-sm font-semibold text-slate-800">
          Nama Cabang
        </label>
        <input
          id="b_name"
          name="name"
          required
          placeholder="Contoh: Cabang Kolam Tirta"
          className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-lg bg-brand-700 px-6 text-base font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
      >
        {pending ? "Menyimpan..." : "Tambah Cabang"}
      </button>
    </form>
  );
}
