"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="min-h-12 rounded-lg bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800"
    >
      Cetak / Simpan PDF (A4)
    </button>
  );
}
