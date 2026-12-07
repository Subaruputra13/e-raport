// Data contoh untuk mencoba portal: 1 cabang, 1 pelatih, 1 orang tua, 4 atlet
// beserta foto, absensi, target, time trial, kejuaraan, dan rapor.
// Aman dijalankan berulang: data contoh dicari ulang lewat email / ID anggota DEMO-xxx.
import { createClient } from "@supabase/supabase-js";
import { deflateSync, crc32 } from "node:zlib";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.SEED_DEMO_PASSWORD || "DemoSFW2026!";

if (!url || !anonKey || !serviceKey) {
  console.error(
    "Wajib set env: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY"
  );
  process.exit(1);
}

const clientOptions = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(url, serviceKey, clientOptions);

function must(result, what) {
  if (result.error) {
    console.error(`Gagal ${what}:`, result.error.message);
    process.exit(1);
  }
  return result.data;
}

const todayJakarta = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekday = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();

// ---------------------------------------------------------------------------
// Foto placeholder PNG (siluet sederhana) tanpa paket tambahan
// ---------------------------------------------------------------------------
function makePortraitPng([r, g, b], width = 300, height = 400) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const head = (x - 150) ** 2 + (y - 150) ** 2 < 70 ** 2;
      const body = y > 240 && (x - 150) ** 2 / 130 ** 2 + (y - 400) ** 2 / 150 ** 2 < 1;
      const light = head || body;
      const i = row + 1 + x * 3;
      raw[i] = light ? 240 : r;
      raw[i + 1] = light ? 240 : g;
      raw[i + 2] = light ? 240 : b;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Akun
// ---------------------------------------------------------------------------
async function getOrCreateUser(email, fullName, role, branchId) {
  const list = must(await admin.auth.admin.listUsers({ perPage: 1000 }), "membaca daftar user");
  let user = list.users.find((u) => u.email === email);
  if (!user) {
    user = must(
      await admin.auth.admin.createUser({ email, password, email_confirm: true }),
      `membuat akun ${email}`
    ).user;
  } else {
    must(await admin.auth.admin.updateUserById(user.id, { password }), `mengatur password ${email}`);
  }
  must(
    await admin.from("profiles").upsert({
      id: user.id,
      full_name: fullName,
      role,
      must_change_password: false,
      is_active: true,
      branch_id: branchId,
    }),
    `menyimpan profil ${email}`
  );
  return user.id;
}

// ---------------------------------------------------------------------------
// 1. Cabang, pelatih, orang tua
// ---------------------------------------------------------------------------
const branch = must(
  await admin
    .from("branches")
    .upsert({ name: "Cabang Demo", is_active: true }, { onConflict: "name" })
    .select("id")
    .single(),
  "menyimpan cabang"
);

const coachEmail = "pelatih.demo@sfwinner.test";
const parentEmail = "orangtua.demo@sfwinner.test";
const coachId = await getOrCreateUser(coachEmail, "Coach Demo Pratama", "coach", branch.id);
const parentId = await getOrCreateUser(parentEmail, "Ibu Demo Lestari", "parent", null);

// ---------------------------------------------------------------------------
// 2. Semester aktif (pakai yang ada, atau buat baru)
// ---------------------------------------------------------------------------
let semester = must(
  await admin.from("semesters").select("*").eq("is_active", true).maybeSingle(),
  "membaca semester aktif"
);
if (!semester) {
  const year = Number(todayJakarta.slice(0, 4));
  const firstHalf = Number(todayJakarta.slice(5, 7)) <= 6;
  semester = must(
    await admin
      .from("semesters")
      .insert({
        name: `Semester ${firstHalf ? "Genap" : "Ganjil"} ${year} (Demo)`,
        academic_year: year,
        start_date: firstHalf ? `${year}-01-01` : `${year}-07-01`,
        end_date: firstHalf ? `${year}-06-30` : `${year}-12-31`,
        is_active: true,
        is_report_open: true,
        head_coach_name: "Coach Demo Pratama",
        club_leader_name: "Ketua SF Winner Swimming Club",
      })
      .select("*")
      .single(),
    "membuat semester"
  );
  console.log(`Semester baru dibuat: ${semester.name}`);
} else if (!semester.is_report_open) {
  must(
    await admin.from("semesters").update({ is_report_open: true }).eq("id", semester.id),
    "membuka periode rapor"
  );
  console.log(`Periode rapor "${semester.name}" dibuka agar rapor contoh bisa dibuat.`);
}

// ---------------------------------------------------------------------------
// 3. Atlet + foto + relasi orang tua
// ---------------------------------------------------------------------------
const athleteSeeds = [
  { member: "DEMO-001", full_name: "Bima Aditya Pratama", nickname: "Bima", gender: "male", birth_date: "2013-03-14", birth_place: "Surabaya", main_stroke: "Gaya Bebas", color: [14, 116, 144], parent: true },
  { member: "DEMO-002", full_name: "Citra Ayu Lestari", nickname: "Citra", gender: "female", birth_date: "2014-08-02", birth_place: "Sidoarjo", main_stroke: "Gaya Punggung", color: [190, 24, 93], parent: true },
  { member: "DEMO-003", full_name: "Dimas Raka Saputra", nickname: "Dimas", gender: "male", birth_date: "2012-11-21", birth_place: "Malang", main_stroke: "Gaya Kupu-kupu", color: [67, 56, 202] },
  { member: "DEMO-004", full_name: "Nadia Putri Rahma", nickname: "Nadia", gender: "female", birth_date: "2015-05-09", birth_place: "Gresik", main_stroke: "Gaya Dada", color: [180, 83, 9], noPhoto: true },
];

const joinDate = addDays(semester.start_date, -90);
const athletes = [];
for (const a of athleteSeeds) {
  const row = must(
    await admin
      .from("athletes")
      .upsert(
        {
          nisn_or_member_id: a.member,
          full_name: a.full_name,
          nickname: a.nickname,
          gender: a.gender,
          birth_date: a.birth_date,
          birth_place: a.birth_place,
          main_stroke: a.main_stroke,
          join_date: joinDate,
          branch_id: branch.id,
          coach_id: coachId,
          is_active: true,
        },
        { onConflict: "nisn_or_member_id" }
      )
      .select("id")
      .single(),
    `menyimpan atlet ${a.full_name}`
  );

  if (!a.noPhoto) {
    const photoPath = `${row.id}/photo-seed.png`;
    must(
      await admin.storage
        .from("athlete-photos")
        .upload(photoPath, makePortraitPng(a.color), { contentType: "image/png", upsert: true }),
      `mengunggah foto ${a.full_name}`
    );
    must(await admin.from("athletes").update({ photo_path: photoPath }).eq("id", row.id), "menyimpan path foto");
  }

  if (a.parent) {
    must(
      await admin
        .from("parent_athletes")
        .upsert(
          { parent_id: parentId, athlete_id: row.id, relationship: "Ibu" },
          { onConflict: "parent_id,athlete_id" }
        ),
      "menghubungkan orang tua"
    );
  }
  athletes.push({ ...a, id: row.id });
}

// ---------------------------------------------------------------------------
// 4. Sesi latihan & absensi (8 minggu terakhir di dalam periode semester)
// ---------------------------------------------------------------------------
const lastDay = todayJakarta < semester.end_date ? todayJakarta : semester.end_date;
let day = addDays(lastDay, -56) > semester.start_date ? addDays(lastDay, -56) : semester.start_date;
const sessionRows = [];
for (; day <= lastDay; day = addDays(day, 1)) {
  const wd = weekday(day);
  if (wd === 1 || wd === 3 || wd === 5) sessionRows.push({ session_date: day, session_time: "sore", category: "pool" });
  if (wd === 6) sessionRows.push({ session_date: day, session_time: "pagi", category: "dryland" });
}
const sessions = must(
  await admin
    .from("training_sessions")
    .upsert(
      sessionRows.map((s) => ({
        ...s,
        semester_id: semester.id,
        branch_id: branch.id,
        coach_id: coachId,
        topic_notes: s.category === "pool" ? "Aerobik & teknik" : "Core & kelenturan",
      })),
      { onConflict: "branch_id,semester_id,session_date,session_time,category" }
    )
    .select("id"),
  "menyimpan sesi latihan"
);

// Pola status berulang per atlet; atlet berikutnya digeser agar rekapnya berbeda
const pattern = ["present", "present", "present", "late", "present", "present", "sick", "present", "permit", "present"];
const attendanceRows = [];
athletes.forEach((a, ai) => {
  sessions.forEach((s, si) => {
    attendanceRows.push({
      session_id: s.id,
      athlete_id: a.id,
      status: pattern[(si + ai * 3) % pattern.length],
      recorded_by: coachId,
    });
  });
});
must(
  await admin.from("attendances").upsert(attendanceRows, { onConflict: "session_id,athlete_id" }),
  "menyimpan absensi"
);

// ---------------------------------------------------------------------------
// 5. Target, time trial, dan kejuaraan
// ---------------------------------------------------------------------------
const events = must(await admin.from("swim_events").select("id, display_name"), "membaca nomor lomba");
const eventId = (name) => {
  const e = events.find((x) => x.display_name === name);
  if (!e) {
    console.error(`Nomor lomba "${name}" tidak ditemukan.`);
    process.exit(1);
  }
  return e.id;
};
const mainEvent = {
  "Gaya Bebas": "100m Gaya Bebas",
  "Gaya Punggung": "50m Gaya Punggung",
  "Gaya Kupu-kupu": "50m Gaya Kupu-kupu",
  "Gaya Dada": "50m Gaya Dada",
};

const demoIds = athletes.map((a) => a.id);
must(
  await admin.from("time_trials").delete().eq("semester_id", semester.id).in("athlete_id", demoIds),
  "membersihkan time trial contoh lama"
);

const trialDate = (offset) => {
  const d = addDays(lastDay, -offset);
  return d < semester.start_date ? semester.start_date : d;
};

for (const [ai, a] of athletes.entries()) {
  const plans = [
    { event: "50m Gaya Bebas", initial: 36500 + ai * 900, target: 34800 + ai * 900, limit: 34000 + ai * 900 },
    { event: mainEvent[a.main_stroke], initial: 82000 + ai * 1500, target: 79000 + ai * 1500, limit: 77500 + ai * 1500 },
  ];
  for (const p of plans) {
    const swimEventId = eventId(p.event);
    must(
      await admin.from("semester_targets").upsert(
        {
          semester_id: semester.id,
          athlete_id: a.id,
          swim_event_id: swimEventId,
          pool_course: "lcm_50m",
          initial_time_ms: p.initial,
          target_time_ms: p.target,
          competition_limit_ms: p.limit,
          created_by: coachId,
        },
        { onConflict: "semester_id,athlete_id,swim_event_id,pool_course" }
      ),
      `menyimpan target ${a.nickname}`
    );
    // Atlet pertama melampaui target; sisanya mendekati
    const improve = ai === 0 ? p.initial - p.target + 400 : Math.round((p.initial - p.target) * 0.6);
    must(
      await admin.from("time_trials").insert([
        {
          semester_id: semester.id, athlete_id: a.id, swim_event_id: swimEventId, pool_course: "lcm_50m",
          recorded_date: trialDate(40), result_status: "valid", result_time_ms: p.initial - Math.round(improve / 3),
          source: "time_trial", event_name: "Time Trial Internal SF Winner", coach_id: coachId,
        },
        {
          semester_id: semester.id, athlete_id: a.id, swim_event_id: swimEventId, pool_course: "lcm_50m",
          recorded_date: trialDate(10), result_status: "valid", result_time_ms: p.initial - improve,
          source: "official_meet", event_name: "Kejurkot Renang Antar Klub 2026", coach_id: coachId,
        },
      ]),
      `menyimpan time trial ${a.nickname}`
    );
  }
}

// ---------------------------------------------------------------------------
// 6. Rapor: dibuat lewat akun pelatih supaya pemicu salinan rekap berjalan
//    seperti di aplikasi. Bima & Citra diterbitkan, sisanya draf.
// ---------------------------------------------------------------------------
const coachClient = createClient(url, anonKey, clientOptions);
must(await coachClient.auth.signInWithPassword({ email: coachEmail, password }), "login sebagai pelatih");

const existingReports = must(
  await admin.from("semester_reports").select("athlete_id").eq("semester_id", semester.id).in("athlete_id", demoIds),
  "membaca rapor contoh"
);
const hasReport = new Set(existingReports.map((r) => r.athlete_id));

const score = (keys, base) => Object.fromEntries(keys.map((k, i) => [k, Math.min(5, Math.max(1, base + ((i % 3) - 1)))]));
for (const [ai, a] of athletes.entries()) {
  if (hasReport.has(a.id)) continue;
  const base = 4 - (ai % 2);
  must(
    await coachClient.from("semester_reports").insert({
      semester_id: semester.id,
      athlete_id: a.id,
      age_group_ku: "-",
      height_cm: 150 + ai * 4,
      weight_kg: 40 + ai * 3,
      arm_span_cm: 154 + ai * 4,
      race_mechanics_scores: score(["start_underwater", "stroke_efficiency_dps", "tempo_stroke_rate", "turn_push_off", "pacing_finish"], base),
      stroke_mastery_scores: score(["butterfly", "backstroke", "breaststroke", "freestyle"], base),
      physical_mental_scores: score(["aerobic_endurance", "sprint_anaerobic_power", "dryland_core_strength", "race_mentality", "discipline_coachability"], base),
      coach_evaluation_notes: `${a.nickname} menunjukkan peningkatan konsisten di ${a.main_stroke.toLowerCase()}. Teknik pembalikan masih perlu dirapikan.`,
      next_semester_focus: "Perbaikan start dan underwater dolphin kick, serta penambahan volume aerobik.",
      focus_events_projection: mainEvent[a.main_stroke],
      competition_readiness_status: "Siap Diturunkan pada Kejuaraan Antar Perkumpulan / Kejurda",
      status: a.parent ? "published" : "draft",
    }),
    `membuat rapor ${a.nickname}`
  );
}
await coachClient.auth.signOut();

console.log(`
Data contoh siap di semester "${semester.name}".
  Pelatih    : ${coachEmail}
  Orang tua  : ${parentEmail} (anak: Bima & Citra, rapor sudah terbit)
  Password   : ${password}
  Atlet      : ${athletes.map((a) => `${a.nickname} (${a.member})`).join(", ")}
  Nadia sengaja tanpa foto untuk melihat tampilan kotak "Foto 3x4".
`);
