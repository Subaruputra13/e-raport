"use client";

import { useActionState, useEffect, useState } from "react";
import {
  createAthleteAction,
  type AdminActionState,
} from "@/app/actions/admin";
import { filterCoachesByBranch, getTodayJakarta } from "@/lib/domain";
import type { BranchOption, CoachOption } from "./AthleteAssignmentForm";

const initialState: AdminActionState = {};

export function CreateAthleteForm({
  branches,
  coaches,
  defaultJoinDate,
}: {
  branches: BranchOption[];
  coaches: CoachOption[];
  /** Tanggal mulai semester aktif; dipakai sebagai bawaan agar absensi mundur bisa diisi. */
  defaultJoinDate?: string;
}) {
  const [state, formAction, pending] = useActionState(
    createAthleteAction,
    initialState
  );
  const today = getTodayJakarta();
  const [branchId, setBranchId] = useState("");
  // React 19 mereset DOM form setelah server action; samakan state-nya
  useEffect(() => setBranchId(""), [state]);
  const branchCoaches = filterCoachesByBranch(coaches, branchId).filter((c) => c.is_active);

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
          <label htmlFor="a_pob" className="mb-1 block text-sm font-semibold text-slate-800">
            Tempat Lahir
          </label>
          <input
            id="a_pob"
            name="birth_place"
            placeholder="Surabaya"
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
            Tanggal Bergabung
          </label>
          <input
            id="a_join"
            name="join_date"
            type="date"
            required
            defaultValue={defaultJoinDate ?? today}
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
          <p className="mt-1 text-xs text-slate-500">
            Bawaan: tanggal mulai semester aktif, supaya absensi mundur bisa diisi. Ubah hanya untuk atlet yang baru masuk di tengah semester.
          </p>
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

        <div>
          <label htmlFor="a_branch" className="mb-1 block text-sm font-semibold text-slate-800">
            Cabang
          </label>
          <select
            id="a_branch"
            name="branch_id"
            required
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base"
          >
            <option value="" disabled>
              Pilih cabang
            </option>
            {branches
              .filter((b) => b.is_active)
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label htmlFor="a_coach" className="mb-1 block text-sm font-semibold text-slate-800">
            Pelatih Penanggung Jawab
          </label>
          <select
            id="a_coach"
            name="coach_id"
            defaultValue=""
            key={branchId}
            disabled={!branchId}
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base disabled:bg-slate-100"
          >
            <option value="">Tetapkan nanti</option>
            {branchCoaches.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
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

        <div className="sm:col-span-2">
          <label htmlFor="a_photo" className="mb-1 block text-sm font-semibold text-slate-800">
            Foto Atlet (Opsional)
          </label>
          <input
            id="a_photo"
            name="photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="block w-full text-sm text-slate-700 file:mr-3 file:min-h-12 file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:font-semibold file:text-brand-800"
          />
          <p className="mt-1 text-xs text-slate-500">
            JPG, PNG, atau WebP, maksimal 2 MB. Sebaiknya foto tegak (3x4). Foto bisa juga diunggah nanti lewat Edit Biodata.
          </p>
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-lg bg-brand-700 px-6 text-base font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
      >
        {pending ? "Menyimpan..." : "Daftarkan Atlet"}
      </button>
    </form>
  );
}
