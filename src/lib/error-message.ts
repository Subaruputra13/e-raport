/**
 * Ubah error database/auth menjadi pesan yang layak dibaca pengguna.
 * Pesan asli dicatat di log server saja.
 */
export function toUserError(
  error: { code?: string; message?: string } | null | undefined,
  fallback: string
): string {
  if (!error) return fallback;
  console.error(fallback, error);

  switch (error.code) {
    // RAISE EXCEPTION dari trigger database sudah berbahasa Indonesia
    case "P0001":
      return error.message ?? fallback;
    case "23505":
      return "Data yang sama sudah ada.";
    case "email_exists":
      return "Email sudah terdaftar.";
    case "same_password":
      return "Kata sandi baru harus berbeda dari kata sandi lama.";
    case "weak_password":
      return "Kata sandi terlalu lemah. Gunakan kombinasi yang lebih kuat.";
    default:
      return fallback;
  }
}
