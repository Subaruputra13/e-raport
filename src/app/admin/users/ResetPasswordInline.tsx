"use client";

import { useActionState, useState } from "react";
import {
  resetUserPasswordAction,
  type AdminActionState,
} from "@/app/actions/admin";

const initialState: AdminActionState = {};

export function ResetPasswordInline({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    resetUserPasswordAction,
    initialState
  );

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-12 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
      >
        Reset Sandi
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <form action={formAction} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={userId} />
        <input
          name="password"
          type="text"
          required
          minLength={8}
          placeholder="Sandi baru (min 8)"
          className="min-h-12 w-40 rounded-lg border border-slate-300 px-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
        >
          {pending ? "..." : "Simpan"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-12 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-600"
        >
          Batal
        </button>
      </form>
      {state.error && <p className="text-xs font-medium text-red-700">{state.error}</p>}
      {state.success && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-800">
          <span>{state.success}</span>
          {state.waUrl && (
            <a
              href={state.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline"
            >
              Kirim via WA
            </a>
          )}
        </div>
      )}
    </div>
  );
}
