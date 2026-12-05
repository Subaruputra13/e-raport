"use client";

import { useState } from "react";
import { updateAthleteAssignmentAction } from "@/app/actions/admin";
import { filterCoachesByBranch } from "@/lib/domain";

export interface BranchOption {
  id: string;
  name: string;
  is_active: boolean;
}

export interface CoachOption {
  id: string;
  full_name: string;
  branch_id: string | null;
  is_active: boolean;
}

export function AthleteAssignmentForm({
  athleteId,
  athleteName,
  initialBranchId,
  initialCoachId,
  branches,
  coaches,
}: {
  athleteId: string;
  athleteName: string;
  initialBranchId: string;
  initialCoachId: string | null;
  branches: BranchOption[];
  coaches: CoachOption[];
}) {
  const [branchId, setBranchId] = useState(initialBranchId);
  const [coachId, setCoachId] = useState(initialCoachId ?? "");

  const branchCoaches = filterCoachesByBranch(coaches, branchId).filter(
    (c) => c.is_active || c.id === initialCoachId
  );

  return (
    <form action={updateAthleteAssignmentAction} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={athleteId} />
      <select
        name="branch_id"
        value={branchId}
        onChange={(e) => {
          setBranchId(e.target.value);
          setCoachId("");
        }}
        aria-label={`Cabang ${athleteName}`}
        className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-sm"
      >
        {branches.map((b) => (
          <option key={b.id} value={b.id} disabled={!b.is_active && b.id !== initialBranchId}>
            {b.is_active ? b.name : `${b.name} (Nonaktif)`}
          </option>
        ))}
      </select>
      <select
        name="coach_id"
        value={coachId}
        onChange={(e) => setCoachId(e.target.value)}
        aria-label={`Pelatih ${athleteName}`}
        className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-sm"
      >
        <option value="">Belum ada pelatih</option>
        {branchCoaches.map((c) => (
          <option key={c.id} value={c.id}>
            {c.is_active ? c.full_name : `${c.full_name} (Nonaktif)`}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
      >
        Simpan
      </button>
    </form>
  );
}
