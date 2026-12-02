import { createClient } from "@/lib/supabase/server";
import { deleteParentAthleteAction } from "@/app/actions/admin";
import { CreateRelationForm } from "./CreateRelationForm";

export default async function AdminRelationsPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const { err } = await searchParams;
  const supabase = await createClient();

  const [{ data: parents }, { data: athletes }, { data: relations }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, is_active")
        .eq("role", "parent")
        .order("full_name"),
      supabase
        .from("athletes")
        .select("id, full_name, is_active")
        .order("full_name"),
      supabase
        .from("parent_athletes")
        .select("id, parent_id, athlete_id, relationship, created_at")
        .order("created_at", { ascending: false }),
    ]);

  const parentMap = new Map(
    (parents ?? []).map((p) => [
      p.id,
      p.is_active ? p.full_name : `${p.full_name} (Nonaktif)`,
    ])
  );
  const athleteMap = new Map(
    (athletes ?? []).map((a) => [
      a.id,
      a.is_active ? a.full_name : `${a.full_name} (Nonaktif)`,
    ])
  );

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
          Hubungkan Orang Tua &amp; Atlet (FR-05)
        </h2>
        <CreateRelationForm
          parents={(parents ?? []).filter((p) => p.is_active)}
          athletes={(athletes ?? []).filter((a) => a.is_active)}
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-lg font-bold text-slate-900">
          Daftar Relasi ({relations?.length ?? 0})
        </h2>

        {!relations?.length ? (
          <p className="text-sm text-slate-500">Belum ada relasi Orang Tua ↔ Atlet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-600">
                <tr>
                  <th className="py-3 pr-4">Orang Tua</th>
                  <th className="py-3 pr-4">Hubungan</th>
                  <th className="py-3 pr-4">Atlet</th>
                  <th className="py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {relations.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {parentMap.get(r.parent_id) ?? r.parent_id}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">{r.relationship}</td>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {athleteMap.get(r.athlete_id) ?? r.athlete_id}
                    </td>
                    <td className="py-3">
                      <form action={deleteParentAthleteAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <button
                          type="submit"
                          className="min-h-12 rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-semibold text-red-800 hover:bg-red-100"
                        >
                          Hapus
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
