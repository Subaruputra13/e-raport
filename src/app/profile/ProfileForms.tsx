"use client";

import { useActionState } from "react";
import {
  updateOwnPasswordAction,
  updateProfileAction,
  type ActionState,
} from "@/app/actions/auth";
import type { Profile } from "@/lib/auth";

const initialState: ActionState = {};

export function ProfileForms({
  profile,
  email,
}: {
  profile: Profile;
  email: string;
}) {
  const [profileState, profileAction, profilePending] = useActionState(
    updateProfileAction,
    initialState
  );
  const [passState, passAction, passPending] = useActionState(
    updateOwnPasswordAction,
    initialState
  );

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Data Profil</h2>
        <form action={profileAction} className="space-y-4">
          {profileState.error && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800">
              {profileState.error}
            </div>
          )}
          {profileState.success && (
            <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">
              {profileState.success}
            </div>
          )}

          {profile.avatar_url && (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                className="h-16 w-16 rounded-full border border-slate-200 object-cover"
              />
              <span className="text-xs text-slate-500">Foto profil saat ini</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-800">
              Email
            </label>
            <input
              type="email"
              value={email}
              disabled
              className="min-h-12 w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 text-sm text-slate-600"
            />
          </div>

          <div>
            <label htmlFor="full_name" className="mb-1 block text-sm font-semibold text-slate-800">
              Nama Lengkap
            </label>
            <input
              id="full_name"
              name="full_name"
              type="text"
              required
              defaultValue={profile.full_name}
              className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="phone" className="mb-1 block text-sm font-semibold text-slate-800">
              Nomor WhatsApp (contoh: 6281234567890)
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              defaultValue={profile.phone ?? ""}
              placeholder="628xxxxxxxxxx"
              className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="avatar" className="mb-1 block text-sm font-semibold text-slate-800">
              Foto Profil (JPG/PNG/WebP, maks 2 MB)
            </label>
            <input
              id="avatar"
              name="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="block w-full text-sm text-slate-700 file:mr-3 file:min-h-12 file:rounded-lg file:border-0 file:bg-slate-200 file:px-4 file:font-semibold file:text-slate-900 hover:file:bg-slate-300"
            />
          </div>

          <button
            type="submit"
            disabled={profilePending}
            className="min-h-12 w-full rounded-lg bg-blue-700 px-4 text-base font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {profilePending ? "Menyimpan..." : "Simpan Profil"}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Ganti Kata Sandi</h2>
        <form action={passAction} className="space-y-4">
          {passState.error && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800">
              {passState.error}
            </div>
          )}
          {passState.success && (
            <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">
              {passState.success}
            </div>
          )}

          <div>
            <label htmlFor="new_password" className="mb-1 block text-sm font-semibold text-slate-800">
              Kata Sandi Baru (minimal 8 karakter)
            </label>
            <input
              id="new_password"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="confirm_password" className="mb-1 block text-sm font-semibold text-slate-800">
              Ulangi Kata Sandi Baru
            </label>
            <input
              id="confirm_password"
              name="confirmPassword"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={passPending}
            className="min-h-12 w-full rounded-lg bg-slate-900 px-4 text-base font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {passPending ? "Mengubah..." : "Ubah Kata Sandi"}
          </button>
        </form>
      </section>
    </div>
  );
}
