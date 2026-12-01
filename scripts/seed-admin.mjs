import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.SEED_ADMIN_EMAIL;
const password = process.env.SEED_ADMIN_PASSWORD;
const fullName = process.env.SEED_ADMIN_NAME || "Admin SF Winner";
const phone = process.env.SEED_ADMIN_PHONE || null;

if (!url || !serviceKey || !email || !password) {
  console.error(
    "Wajib set env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD"
  );
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: created, error: createError } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
});

if (createError) {
  console.error("Gagal membuat user auth:", createError.message);
  process.exit(1);
}

const { error: profileError } = await supabase.from("profiles").upsert({
  id: created.user.id,
  full_name: fullName,
  role: "admin",
  phone,
  must_change_password: false,
  is_active: true,
});

if (profileError) {
  console.error("User auth dibuat tapi gagal upsert profiles:", profileError.message);
  process.exit(1);
}

console.log(`Admin siap: ${email} (${created.user.id})`);
