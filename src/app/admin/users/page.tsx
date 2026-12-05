import { requireAuth, ROLE_LABEL } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { toggleUserActiveAction, updateCoachBranchAction } from "@/app/actions/admin";
import { CreateUserForm } from "./CreateUserForm";
import { ResetPasswordInline } from "./ResetPasswordInline";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;
  const { userId: currentAdminId } = await requireAuth(["admin"]);
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: profiles }, { data: authUsersData }, { data: branches }] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false }),
    // shortcut: listUsers default 1000 user, cukup untuk skala klub internal; paginate jika >1000 akun
    admin.auth.admin.listUsers({ perPage: 1000 }),
    supabase.from("branches").select("id, name, is_active").order("name"),
  ]);

  const emailMap = new Map(
    (authUsersData?.users ?? []).map((u) => [u.id, u.email ?? "-"])
  );

  const branchList = branches ?? [];
  const branchMap = new Map(branchList.map((b) => [b.id, b.name]));

  return (
    <div className="space-y-6">
      {err && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          {err}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Buat Akun Baru (FR-01)
        </h2>
        <CreateUserForm branches={branchList.filter((b) => b.is_active)} />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Daftar Akun ({profiles?.length ?? 0})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
              <tr>
                <th className="py-3 pr-4">Nama &amp; Email</th>
                <th className="py-3 pr-4">Role</th>
                <th className="py-3 pr-4">WhatsApp</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(profiles ?? []).map((p) => {
                const isSelf = p.id === currentAdminId;
                return (
                  <tr key={p.id} className="align-top">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">{p.full_name}</p>
                      <p className="text-xs text-slate-500">{emailMap.get(p.id) ?? "-"}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800">
                        {ROLE_LABEL[p.role]}
                      </span>
                      {p.role === "coach" && (
                        <p className="mt-1 text-xs text-slate-600">
                          Cabang: {p.branch_id ? branchMap.get(p.branch_id) ?? "-" : "-"}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">{p.phone ?? "-"}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          p.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {p.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                      {p.must_change_password && (
                        <p className="mt-1 text-xs text-amber-700">Belum ganti sandi</p>
                      )}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap items-start gap-2">
                        {!isSelf && (
                          <form action={toggleUserActiveAction}>
                            <input type="hidden" name="id" value={p.id} />
                            <input
                              type="hidden"
                              name="next_active"
                              value={String(!p.is_active)}
                            />
                            <button
                              type="submit"
                              className={`min-h-12 rounded-lg px-3 text-xs font-semibold ${
                                p.is_active
                                  ? "border border-red-300 bg-red-50 text-red-800 hover:bg-red-100"
                                  : "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                              }`}
                            >
                              {p.is_active ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                          </form>
                        )}
                        {p.role === "coach" && (
                          <form action={updateCoachBranchAction} className="flex items-center gap-2">
                            <input type="hidden" name="id" value={p.id} />
                            <select
                              name="branch_id"
                              defaultValue={p.branch_id ?? ""}
                              required
                              aria-label={`Cabang ${p.full_name}`}
                              className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                            >
                              {branchList.map((b) => (
                                <option key={b.id} value={b.id} disabled={!b.is_active && b.id !== p.branch_id}>
                                  {b.is_active ? b.name : `${b.name} (Nonaktif)`}
                                </option>
                              ))}
                            </select>
                            <button
                              type="submit"
                              className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              Pindah Cabang
                            </button>
                          </form>
                        )}
                        <ResetPasswordInline userId={p.id} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
