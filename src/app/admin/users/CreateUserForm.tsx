"use client";

import { useActionState, useEffect, useState } from "react";
import { createUserAction, type AdminActionState } from "@/app/actions/admin";

const initialState: AdminActionState = {};

export function CreateUserForm({
  branches,
}: {
  branches: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState(createUserAction, initialState);
  const [role, setRole] = useState("parent");
  // React 19 mereset DOM form setelah server action; samakan state-nya
  useEffect(() => setRole("parent"), [state]);

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          {state.error}
        </div>
      )}

      {state.success && (
        <div className="space-y-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <p className="font-semibold">{state.success}</p>
          {state.waUrl && (
            <a
              href={state.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 items-center rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Kirim Akses via WhatsApp
            </a>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="u_name" className="mb-1 block text-sm font-semibold text-slate-800">
            Nama Lengkap
          </label>
          <input
            id="u_name"
            name="full_name"
            required
            placeholder="Coach Budi / Ibu Siti"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="u_role" className="mb-1 block text-sm font-semibold text-slate-800">
            Peran
          </label>
          <select
            id="u_role"
            name="role"
            required
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base"
          >
            <option value="parent">Orang Tua</option>
            <option value="coach">Pelatih</option>
            <option value="owner">Pemilik</option>
            <option value="admin">Admin</option>
          </select>
        </div>

        {role === "coach" && (
          <div>
            <label htmlFor="u_branch" className="mb-1 block text-sm font-semibold text-slate-800">
              Cabang Pelatih
            </label>
            <select
              id="u_branch"
              name="branch_id"
              required
              defaultValue=""
              className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base"
            >
              <option value="" disabled>
                Pilih cabang
              </option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="u_email" className="mb-1 block text-sm font-semibold text-slate-800">
            Email Login
          </label>
          <input
            id="u_email"
            name="email"
            type="email"
            required
            placeholder="user@sfwinner.id"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div>
          <label htmlFor="u_phone" className="mb-1 block text-sm font-semibold text-slate-800">
            No. WhatsApp
          </label>
          <input
            id="u_phone"
            name="phone"
            type="tel"
            placeholder="0812xxxx / 62812xxxx"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="u_pass" className="mb-1 block text-sm font-semibold text-slate-800">
            Password Sementara (min. 8 karakter)
          </label>
          <input
            id="u_pass"
            name="password"
            type="text"
            required
            minLength={8}
            placeholder="Contoh: Winner2026!"
            className="min-h-12 w-full rounded-lg border border-slate-300 px-3.5 text-base"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-lg bg-brand-700 px-6 text-base font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
      >
        {pending ? "Membuat Akun..." : "Buat Akun"}
      </button>
    </form>
  );
}
