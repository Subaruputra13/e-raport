import { LoginForm } from "./LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center bg-brand-100 p-4">
      <div className="grid w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-lg md:max-w-4xl md:grid-cols-2">
        <div className="flex flex-col items-center justify-center gap-4 bg-brand-800 p-6 text-center text-white md:p-10">
          <span className="flex size-28 items-center justify-center rounded-full bg-white p-2 md:size-44">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-swim.png" alt="Logo SF Winner" className="size-full object-contain" />
          </span>
          <div>
            <p className="text-xl font-bold md:text-2xl">SF Winner Swimming Club</p>
            <p className="mt-1 text-sm text-brand-200">Monitoring &amp; E-Rapor Atlet Prestasi</p>
          </div>
        </div>

        <div className="p-6 md:p-10">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-brand-950">Portal E-Rapor Atlet</h1>
            <p className="mt-1 text-sm text-slate-600">
              Masuk menggunakan email dan kata sandi dari Admin klub.
            </p>
          </div>

          <LoginForm inactiveError={error === "inactive"} />
        </div>
      </div>
    </main>
  );
}
