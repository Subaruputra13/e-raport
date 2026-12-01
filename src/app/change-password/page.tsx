import { redirect } from "next/navigation";
import { getCurrentUserProfile, ROLE_HOME } from "@/lib/auth";
import { logoutAction } from "@/app/actions/auth";
import { ChangePasswordForm } from "./ChangePasswordForm";

export default async function ChangePasswordPage() {
  const session = await getCurrentUserProfile();

  if (!session || !session.profile.is_active) {
    redirect("/login");
  }

  if (!session.profile.must_change_password) {
    redirect(ROLE_HOME[session.profile.role]);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
            Keamanan Login Pertama
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Buat Kata Sandi Baru
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Halo <span className="font-semibold text-slate-900">{session.profile.full_name}</span>,
            ganti kata sandi sementara sebelum mengakses portal.
          </p>
        </div>

        <ChangePasswordForm />

        <form action={logoutAction} className="mt-4">
          <button
            type="submit"
            className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Keluar
          </button>
        </form>
      </div>
    </main>
  );
}
