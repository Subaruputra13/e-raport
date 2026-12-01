import { LoginForm } from "./LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
            SF Winner Swimming Club
          </p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Portal E-Rapor Atlet
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Masuk menggunakan email dan kata sandi dari Admin klub.
          </p>
        </div>

        <LoginForm inactiveError={error === "inactive"} />
      </div>
    </main>
  );
}
