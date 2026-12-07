import assert from "node:assert/strict";
import {
  buildCredentialWaMessage,
  buildWhatsAppUrl,
  calculateKuGroup,
  filterCoachesByBranch,
  formatDateID,
  getCommitmentStatus,
  getEvaluatorSignatureName,
  getTodayJakarta,
  normalizeWaPhone,
  parseAnthropometryInput,
} from "../src/lib/domain.ts";
import {
  buildSplitsFromCumulative,
  evaluateTargetStatus,
  formatDeltaMs,
  formatDigitsToSwimTime,
  formatMsToSwimTime,
  getSplitCountForDistance,
  parseSwimTimeToMs,
  validateTrialSplitsAndFinalTime,
} from "../src/lib/swim-time.ts";

// KU boundaries (PRD Section 4.1)
assert.equal(calculateKuGroup("2017-12-31", 2026), "KU V (<= 9 Tahun)");
assert.equal(calculateKuGroup("2016-01-01", 2026), "KU IV (10-11 Tahun)");
assert.equal(calculateKuGroup("2015-06-15", 2026), "KU IV (10-11 Tahun)");
assert.equal(calculateKuGroup("2014-01-01", 2026), "KU III (12-13 Tahun)");
assert.equal(calculateKuGroup("2012-01-01", 2026), "KU II (14-15 Tahun)");
assert.equal(calculateKuGroup("2010-01-01", 2026), "KU I (16-18 Tahun)");
assert.equal(calculateKuGroup("2007-01-01", 2026), "Senior (>= 19 Tahun)");

// WA phone normalization
assert.equal(normalizeWaPhone("0812-3456-7890"), "6281234567890");
assert.equal(normalizeWaPhone("+62 812 3456 7890"), "6281234567890");
assert.equal(normalizeWaPhone("81234567890"), "6281234567890");
assert.equal(normalizeWaPhone(""), null);
assert.ok(buildWhatsAppUrl("08123456789", "Halo").startsWith("https://wa.me/628123456789?text="));

// Commitment boundaries (PRD Section 4.4)
assert.equal(getCommitmentStatus(90).tone, "emerald");
assert.equal(getCommitmentStatus(89.99).tone, "amber");
assert.equal(getCommitmentStatus(80).tone, "amber");
assert.equal(getCommitmentStatus(79.99).tone, "red");

// Swim time right-to-left keypad & ms conversion (PRD FR-11 & Section 4.2)
assert.equal(formatDigitsToSwimTime("50"), "00:00.50");
assert.equal(formatDigitsToSwimTime("3410"), "00:34.10");
assert.equal(formatDigitsToSwimTime("11290"), "01:12.90");
assert.equal(parseSwimTimeToMs("01:12.90"), 72900);
assert.equal(parseSwimTimeToMs("00:61.00"), null);
assert.equal(formatMsToSwimTime(72900), "01:12.90");
assert.equal(formatDeltaMs(-1250), "-1.25s");
assert.equal(formatDeltaMs(400), "+0.40s");

// Cumulative -> Lap splits (PRD Section 4.2)
const splitOk = buildSplitsFromCumulative([34100, 72900]);
assert.equal(splitOk.ok, true);
if (splitOk.ok) {
  assert.deepEqual(splitOk.splits, [
    { distance_m: 50, cumulative_ms: 34100, lap_ms: 34100 },
    { distance_m: 100, cumulative_ms: 72900, lap_ms: 38800 },
  ]);
}
assert.equal(buildSplitsFromCumulative([34100, 34000]).ok, false);

// Evaluation priority (PRD Section 4.3)
assert.equal(
  evaluateTargetStatus({ initialMs: 35000, targetMs: 33000, limitMs: 34000, bestMs: null }).label,
  "Belum Ada Catatan Waktu Valid"
);
assert.equal(
  evaluateTargetStatus({ initialMs: 35000, targetMs: 33000, limitMs: 34000, bestMs: 32500 }).label,
  "Target & Limit Tercapai"
);
assert.equal(
  evaluateTargetStatus({ initialMs: 35000, targetMs: 33000, limitMs: null, bestMs: 33000 }).label,
  "Target Tercapai"
);
assert.equal(
  evaluateTargetStatus({ initialMs: 35000, targetMs: 33000, limitMs: 34000, bestMs: 33800 }).label,
  "Lolos Limit (Mendekati Target)"
);
assert.equal(
  evaluateTargetStatus({ initialMs: 35000, targetMs: 33000, limitMs: 34000, bestMs: 34500 }).label,
  "Membaik / PB Semester (Perlu Peningkatan)"
);
assert.equal(
  evaluateTargetStatus({ initialMs: 35000, targetMs: 33000, limitMs: 34000, bestMs: 35200 }).label,
  "Perlu Evaluasi Khusus"
);

// Tanggal WIB pada sesi latihan pagi (22:30 UTC = 05:30 WIB keesokan harinya)
assert.equal(getTodayJakarta(new Date("2026-08-09T22:30:00Z")), "2026-08-10");

// Format tanggal tampilan dd/mm/yyyy (tanggal murni tanpa geser zona; stempel waktu dalam WIB)
assert.equal(formatDateID("2026-12-07"), "07/12/2026");
assert.equal(formatDateID("2026-12-06T18:30:00Z"), "07/12/2026");
assert.equal(formatDateID(null), "-");
assert.equal(formatDateID("bukan-tanggal"), "-");

// Pesan WA menyertakan portalUrl
assert.ok(
  buildCredentialWaMessage({
    fullName: "Budi",
    email: "budi@sfwinner.id",
    tempPassword: "Password123!",
    roleLabel: "Pelatih",
    portalUrl: "https://rapor.sfwinner.id",
  }).includes("https://rapor.sfwinner.id")
);

// Validasi antropometri (titik, koma, dan batas > 300 ditolak)
assert.deepEqual(parseAnthropometryInput("158,5", "Tinggi"), { ok: true, value: 158.5 });
assert.equal(parseAnthropometryInput("1585", "Tinggi").ok, false);
assert.equal(parseAnthropometryInput("-5", "Berat").ok, false);

// Konsistensi split kumulatif vs Waktu Akhir (mencegah bug 00:00.01)
assert.equal(getSplitCountForDistance(50), 0);
assert.equal(getSplitCountForDistance(200), 4);
assert.equal(
  validateTrialSplitsAndFinalTime({
    distanceM: 100,
    resultTimeMs: 10,
    cumulativeSplitMs: [34100, 72900],
  }).ok,
  false
);
assert.equal(
  validateTrialSplitsAndFinalTime({
    distanceM: 100,
    resultTimeMs: 72900,
    cumulativeSplitMs: [34100, 72900],
  }).ok,
  true
);

// Pelatih difilter per cabang (form penugasan atlet)
const coaches = [
  { id: "c1", branch_id: "b1" },
  { id: "c2", branch_id: "b1" },
  { id: "c3", branch_id: "b2" },
];
assert.deepEqual(
  filterCoachesByBranch(coaches, "b1").map((c) => c.id),
  ["c1", "c2"]
);
assert.deepEqual(filterCoachesByBranch(coaches, ""), []);

// Nama tanda tangan Pelatih Evaluasi di PDF
assert.equal(getEvaluatorSignatureName("Coach Budi", "Coach Lain"), "Coach Budi");
assert.equal(getEvaluatorSignatureName("  ", "Coach Lain"), "Coach Lain");
assert.equal(getEvaluatorSignatureName(null, null), "Pelatih Evaluasi SF Winner");

console.log("domain & swim-time checks passed");
