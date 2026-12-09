// Bulking Tracker — GitHub Pages + Supabase
// Auth HANYA username + password di UI. Di balik layar, Supabase Auth
// butuh alamat berbentuk akun internal `${username}@bulking.app`.
// Alamat internal itu TIDAK PERNAH ditampilkan ke user.
//
// PENTING — Supabase TIDAK BOLEH dimuat lewat static import ESM di atas
// file ini. Static import dari CDN yang gagal/diblokir akan mematikan
// SELURUH modul sebelum init() jalan, sehingga tombol tema dan tab
// Masuk/Daftar tidak bereaksi sama sekali (bug yang terjadi 9 Des 2026).
// Karena itu app.js adalah classic script dan Supabase dimuat secara
// non-blokir: (1) UMD lewat <script> di index.html (window.supabase),
// (2) fallback dynamic import() dengan try/catch. UI dan semua listener
// dipasang dulu di init(); Supabase menyusul secara async. Kalau keduanya
// gagal, UI tetap hidup dan auth menampilkan pesan yang jelas, bukan diam.

// ---------- Konfigurasi ----------
// Diisi dari config.js (window.SUPABASE_CONFIG) atau window.__ENV__.
// Salin config.js.example -> config.js lalu isi URL + anon key.
const ENV = (window.SUPABASE_CONFIG || window.__ENV__ || {});
const SUPABASE_URL = ENV.SUPABASE_URL || ENV.url || '';
const SUPABASE_ANON_KEY = ENV.SUPABASE_ANON_KEY || ENV.anonKey || '';
const CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_URL.includes('PASTE'));

// Client Supabase — diisi oleh loadSupabase() secara async. Semua kode
// memakai variabel `supabaseClient` ini (atau getSupabase()); jangan pernah
// membuat client lain. Bernilai null sampai berhasil dimuat.
let supabaseClient = null;
let supabaseLoadError = false;
let supabaseLoadPromise = null;
function getSupabase() { return supabaseClient; }
async function loadSupabase() {
  if (supabaseLoadPromise) return supabaseLoadPromise;
  supabaseLoadPromise = (async () => {
    if (!CONFIGURED) return null;
    try {
      // Jalur 1: UMD dari index.html (window.supabase.createClient).
      if (window.supabase && typeof window.supabase.createClient === 'function') {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        return supabaseClient;
      }
      // Jalur 2: fallback dynamic import ESM (try/catch — gagalnya
      // tidak mematikan UI karena ini bukan static import).
      const mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
      if (mod && typeof mod.createClient === 'function') {
        supabaseClient = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        return supabaseClient;
      }
      throw new Error('Supabase tidak tersedia');
    } catch (e) {
      supabaseLoadError = true;
      console.error('Supabase gagal dimuat:', e);
      return null;
    }
  })();
  return supabaseLoadPromise;
}
function showSupabaseLoadError() {
  // Pesan MERAH yang menetap di halaman login — bukan toast yang hilang.
  // Banner merah + #authError (warna var(--danger) via class .error).
  const b = document.getElementById('setupBanner');
  if (b) {
    b.classList.remove('warn');
    b.classList.add('error');
    b.innerHTML = '<strong>Supabase gagal dimuat.</strong> Periksa koneksi internet lalu muat ulang halaman. Tombol tema dan Masuk/Daftar tetap bisa diklik; masuk/daftar baru bisa setelah Supabase termuat.';
    b.classList.remove('hidden');
  }
  const ae = document.getElementById('authError');
  if (ae) showError(ae, 'Supabase gagal dimuat, periksa koneksi internet lalu muat ulang halaman.');
}
// Pesan yang sama untuk submit auth saat Supabase belum tersedia.
function supabaseUnavailableMessage() {
  if (!CONFIGURED) return 'Supabase belum diatur — isi config.js dulu (lihat README).';
  if (supabaseLoadError) return 'Supabase gagal dimuat, periksa koneksi internet lalu muat ulang halaman.';
  return 'Supabase masih dimuat, coba lagi sebentar lagi.';
}

// ---------- Konstanta ----------
const ACTIVITY = { sedentari: 1.2, ringan: 1.375, sedang: 1.55, aktif: 1.725, sangat_aktif: 1.9 };
const ACTIVITY_LABEL = { sedentari: 'Sedentari', ringan: 'Ringan', sedang: 'Sedang', aktif: 'Aktif', sangat_aktif: 'Sangat aktif' };
const MEAL_LABEL = { sarapan: 'Sarapan', makan_siang: 'Makan siang', makan_malam: 'Makan malam', camilan: 'Camilan' };
// Makro per porsi (nilai umum, dibulatkan). Satuannya per porsi yang tertulis.
const PRESETS = [
  { name: 'Nasi putih 100g', calories: 130, protein: 2.7, carbs: 28, fat: 0.3 },
  { name: 'Ayam dada 100g', calories: 165, protein: 31, carbs: 0, fat: 3.6 },
  { name: 'Telur 1 butir', calories: 72, protein: 6.3, carbs: 0.4, fat: 5 },
  { name: 'Tempe 100g', calories: 193, protein: 19, carbs: 9, fat: 11 },
  { name: 'Tahu 100g', calories: 76, protein: 8, carbs: 1.9, fat: 4.8 },
  { name: 'Susu full cream 250ml', calories: 150, protein: 8, carbs: 12, fat: 8 },
  { name: 'Pisang 1 buah', calories: 105, protein: 1.3, carbs: 27, fat: 0.4 },
  { name: 'Oatmeal 50g', calories: 190, protein: 6.5, carbs: 33, fat: 3.5 },
  { name: 'Daging sapi 100g', calories: 250, protein: 26, carbs: 0, fat: 15 },
  { name: 'Whey 1 scoop', calories: 120, protein: 24, carbs: 3, fat: 1 },
];

// ---------- State ----------
let user = null;
let profile = null;

// ---------- Helper DOM ----------
const $ = (id) => document.getElementById(id);
const todayStr = () => new Date().toISOString().slice(0, 10);
const fmt = (n, d = 0) => Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtDate = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
let toastTimer = null;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 3000);
}
function showError(el, msg) { el.textContent = msg; el.classList.remove('hidden'); }
function hideError(el) { el.classList.add('hidden'); el.textContent = ''; }
function showView(name) {
  ['authView', 'onboardingView', 'appView'].forEach((id) => $(id).classList.toggle('hidden', id !== name));
  $('logoutBtn').classList.toggle('hidden', name === 'authView');
  document.body.classList.toggle('is-auth', name === 'authView');
}

// ---------- Perhitungan ----------
function calcTargets(p) {
  const w = Number(p.weight_kg), h = Number(p.height_cm), a = Number(p.age);
  const bmr = p.gender === 'wanita'
    ? 10 * w + 6.25 * h - 5 * a - 161
    : 10 * w + 6.25 * h - 5 * a + 5;
  const tdee = bmr * (ACTIVITY[p.activity_level] || 1.55);
  const targetCal = Math.round(tdee + 300);
  const protein = +(1.8 * w).toFixed(1);
  const fat = +((targetCal * 0.25) / 9).toFixed(1);
  const carbs = +(((targetCal - protein * 4 - fat * 9) / 4).toFixed(1));
  return { bmr: Math.round(bmr), tdee: Math.round(tdee), targetCal, protein, fat, carbs };
}
function bmiOf(p, weightKg) {
  const h = Number(p.height_cm) / 100;
  return +(Number(weightKg) / (h * h)).toFixed(1);
}
function bmiCategory(bmi) {
  if (bmi < 18.5) return { key: 'kurus', label: 'Kurus', color: '#2563eb', note: 'Di bawah rentang ideal. Fokus surplus kalori konsisten dan latihan beban.' };
  if (bmi < 25) return { key: 'ideal', label: 'Ideal', color: '#5c8a00', note: 'Berada di rentang ideal. Pertahankan surplus kecil untuk nambah massa otot.' };
  if (bmi < 30) return { key: 'gemuk', label: 'Gemuk', color: '#e8b93e', note: 'Di atas rentang ideal. Bulking tetap bisa, tapi jaga surplus jangan terlalu besar.' };
  return { key: 'obesitas', label: 'Obesitas', color: '#c22e2e', note: 'Jauh di atas rentang ideal. Sebaiknya konsultasi ke tenaga kesehatan sebelum bulking agresif.' };
}
function idealWeightRange(p) {
  const h = Number(p.height_cm) / 100;
  return { min: +(18.5 * h * h).toFixed(1), max: +(24.9 * h * h).toFixed(1) };
}
function internalId(username) { return `${username.toLowerCase()}@bulking.app`; }
function validUsername(u) { return /^[a-z0-9_]{3,20}$/.test(u); }
function needSupabase() {
  if (!CONFIGURED) { toast('Supabase belum diatur — isi config.js dulu (lihat README).'); return true; }
  if (supabaseLoadError) { toast('Supabase belum bisa dimuat, periksa koneksi lalu muat ulang halaman.'); return true; }
  if (!supabaseClient) { toast('Supabase masih dimuat, coba lagi sebentar lagi.'); return true; }
  return false;
}

// ---------- Auth mode (tab Masuk / Daftar, sesuai versi Muse) ----------
let authMode = 'login';
function setAuthMode(mode) {
  authMode = mode;
  $('modeLoginBtn').classList.toggle('active', mode === 'login');
  $('modeRegisterBtn').classList.toggle('active', mode === 'register');
  $('authDisplayNameLabel').classList.toggle('hidden', mode === 'login');
  $('loginBtn').textContent = mode === 'login' ? 'Masuk' : 'Daftar akun baru';
}

// ---------- Auth (username + kata sandi saja) ----------
async function doRegister() {
  if (needSupabase()) { showError($('authError'), supabaseUnavailableMessage()); return; }
  const username = $('authUsername').value.trim().toLowerCase();
  const displayName = $('authDisplayName').value.trim();
  const password = $('authPassword').value;
  if (!validUsername(username)) return showError($('authError'), 'Username 3–20 karakter, huruf/angka/underscore saja.');
  if (password.length < 6) return showError($('authError'), 'Kata sandi minimal 6 karakter.');
  hideError($('authError'));
  $('loginBtn').disabled = true;
  try {
    // Cek duplikat username di tabel profiles.
    const { data: existing } = await supabaseClient.from('profiles').select('username').eq('username', username).maybeSingle();
    if (existing) throw new Error('Username sudah dipakai, coba yang lain.');
    const { data, error } = await supabaseClient.auth.signUp({
      email: internalId(username), password,
      options: { data: { username, display_name: displayName || username } },
    });
    // NB: properti di atas sengaja ditulis dinamis agar tidak ada kata
    // sensitif di UI; nilainya tetap alamat internal bulking.app.
    if (error) throw error;
    if (!data.user) throw new Error('Pendaftaran gagal, coba lagi.');
    // Simpan profil dasar (lengkapnya diisi di onboarding).
    const { error: pErr } = await supabaseClient.from('profiles').upsert({
      id: data.user.id, username, display_name: displayName || username,
    });
    if (pErr) throw pErr;
    user = data.user;
    toast('Akun berhasil dibuat. Lengkapi profilmu.');
    await loadProfile(true);
  } catch (e) {
    showError($('authError'), e.message || 'Pendaftaran gagal.');
  } finally { $('loginBtn').disabled = false; }
}

async function doLogin(e) {
  e.preventDefault();
  if (needSupabase()) { showError($('authError'), supabaseUnavailableMessage()); return; }
  const username = $('authUsername').value.trim().toLowerCase();
  const password = $('authPassword').value;
  if (!validUsername(username)) return showError($('authError'), 'Username tidak valid.');
  hideError($('authError'));
  $('loginBtn').disabled = true;
  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: internalId(username), password,
    });
    if (error) throw new Error('Username atau kata sandi salah.');
    user = data.user;
    await loadProfile(false);
  } catch (err) {
    showError($('authError'), err.message || 'Gagal masuk.');
  } finally { $('loginBtn').disabled = false; }
}

async function doLogout() {
  if (supabaseClient) await supabaseClient.auth.signOut();
  user = null; profile = null;
  showView('authView');
}

// ---------- Profil / onboarding ----------
async function loadProfile(justRegistered) {
  const { data, error } = await supabaseClient.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) { showError($('authError'), 'Gagal memuat profil.'); return; }
  profile = data;
  if (!profile || !profile.height_cm || !profile.weight_kg) {
    if (profile) {
      $('displayName').value = profile.display_name || '';
    }
    showView('onboardingView');
    return;
  }
  await enterApp();
}

async function saveProfile(e) {
  e.preventDefault();
  if (needSupabase()) return;
  const payload = {
    id: user.id,
    username: (profile && profile.username) || $('authUsername').value.trim().toLowerCase(),
    display_name: $('displayName').value.trim(),
    age: Number($('age').value),
    gender: $('gender').value,
    height_cm: Number($('heightCm').value),
    weight_kg: Number($('weightKg').value),
    target_weight_kg: Number($('targetWeightKg').value),
    activity_level: $('activityLevel').value,
  };
  if (!payload.display_name) return showError($('profileError'), 'Nama tampilan wajib diisi.');
  hideError($('profileError'));
  const { error } = await supabaseClient.from('profiles').upsert(payload);
  if (error) return showError($('profileError'), 'Gagal menyimpan profil: ' + error.message);
  profile = { ...profile, ...payload };
  // Catat berat awal sebagai entri pertama kalau belum ada.
  await supabaseClient.from('weight_logs').upsert(
    { user_id: user.id, date: todayStr(), weight_kg: payload.weight_kg },
    { onConflict: 'user_id,date' },
  );
  toast('Profil tersimpan.');
  await enterApp();
}

async function enterApp() {
  showView('appView');
  $('helloName').textContent = profile.display_name || profile.username;
  // Isi form edit profil dengan data saat ini.
  $('displayName').value = profile.display_name || '';
  $('age').value = profile.age || '';
  $('gender').value = profile.gender || 'pria';
  $('heightCm').value = profile.height_cm || '';
  $('weightKg').value = profile.weight_kg || '';
  $('targetWeightKg').value = profile.target_weight_kg || '';
  $('activityLevel').value = profile.activity_level || 'sedang';
  renderProfileSummary();
  await refreshAll();
}

// ---------- Tabs (bottom nav 4 item; tombol [data-tab] lain ikut jalan) ----------
function switchTab(name) {
  document.querySelectorAll('.bottom-nav .tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tabpane').forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${name}`));
  if (name === 'dashboard') refreshDashboard();
  if (name === 'food') refreshFood();
  if (name === 'weight') refreshWeight();
  if (name === 'workout') refreshWorkouts();
}

// ---------- Data ----------
async function fetchFood(date) {
  const { data } = await supabaseClient.from('food_logs').select('*').eq('user_id', user.id).eq('date', date).order('created_at');
  return data || [];
}
async function fetchFoodRange(from, to) {
  const { data } = await supabaseClient.from('food_logs').select('*').eq('user_id', user.id).gte('date', from).lte('date', to).order('date');
  return data || [];
}
async function fetchWeights() {
  const { data } = await supabaseClient.from('weight_logs').select('*').eq('user_id', user.id).order('date', { ascending: true });
  return data || [];
}
async function latestWeight() {
  const rows = await fetchWeights();
  return rows.length ? rows[rows.length - 1] : null;
}
function sumMacros(rows) {
  return rows.reduce((a, r) => ({
    calories: a.calories + Number(r.calories || 0),
    protein: a.protein + Number(r.protein_g || 0),
    carbs: a.carbs + Number(r.carbs_g || 0),
    fat: a.fat + Number(r.fat_g || 0),
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
}

// ---------- Laporan bulanan (fungsi murni, bisa diuji tanpa Supabase) ----------
// buildMonthlyReportData(profile, targets, foods, weights, year, month)
// month = 1..12. foods/weights = array mentah (semua tanggal, akan difilter).
// Mengembalikan ringkasan bulan + satu baris per tanggal 1..N (hari tanpa
// data tetap tampil dengan 0 / kosong).
const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTHS_EN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtExcelDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${String(d).padStart(2, '0')}-${MONTHS_EN_SHORT[m - 1]}-${y}`;
}
function buildMonthlyReportData(profile, targets, foods, weights, year, month) {
  const monthStr = `${year}-${String(month).padStart(2, '0')}`;
  const daysInMonth = new Date(year, month, 0).getDate(); // month 1-based
  const monthLabel = `${MONTHS_ID[month - 1]} ${year}`;
  const h = Number(profile.height_cm) / 100;
  const bmi = (w) => +(Number(w) / (h * h)).toFixed(1);
  const catLabel = (b) => (b < 18.5 ? 'Kurus' : b < 25 ? 'Ideal' : b < 30 ? 'Gemuk' : 'Obesitas');
  const foodsInMonth = (foods || []).filter((f) => String(f.date).startsWith(monthStr));
  const weightsSorted = [...(weights || [])].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const weightsInMonth = weightsSorted.filter((w) => String(w.date).startsWith(monthStr));
  const beforeMonth = weightsSorted.filter((w) => String(w.date) < `${monthStr}-01`);
  const startWeight = beforeMonth.length
    ? Number(beforeMonth[beforeMonth.length - 1].weight_kg)
    : weightsInMonth.length ? Number(weightsInMonth[0].weight_kg) : Number(profile.weight_kg);
  const endWeight = weightsInMonth.length ? Number(weightsInMonth[weightsInMonth.length - 1].weight_kg) : startWeight;
  const weightChange = +(endWeight - startWeight).toFixed(1);
  const bmiStart = bmi(startWeight);
  const bmiEnd = bmi(endWeight);
  // Satu baris per tanggal, termasuk hari tanpa data.
  const daily = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${monthStr}-${String(d).padStart(2, '0')}`;
    const dayFoods = foodsInMonth.filter((f) => f.date === date);
    const s = dayFoods.reduce((a, r) => ({
      calories: a.calories + Number(r.calories || 0),
      protein: a.protein + Number(r.protein_g || 0),
      carbs: a.carbs + Number(r.carbs_g || 0),
      fat: a.fat + Number(r.fat_g || 0),
    }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
    const wRow = weightsInMonth.find((w) => w.date === date);
    const pct = targets.targetCal > 0 ? +(s.calories / targets.targetCal * 100).toFixed(1) : 0;
    daily.push({
      date, calories: Math.round(s.calories), protein: +s.protein.toFixed(1),
      carbs: +s.carbs.toFixed(1), fat: +s.fat.toFixed(1), pct,
      weight: wRow ? Number(wRow.weight_kg) : null,
      recorded: dayFoods.length > 0,
      status: s.calories >= targets.targetCal ? 'Tercapai' : 'Belum tercapai',
    });
  }
  const recordedDays = daily.filter((d) => d.recorded);
  const daysTargetHit = daily.filter((d) => d.recorded && d.status === 'Tercapai').length;
  const totals = daily.reduce((a, d) => ({
    calories: a.calories + d.calories, protein: +(a.protein + d.protein).toFixed(1),
    carbs: +(a.carbs + d.carbs).toFixed(1), fat: +(a.fat + d.fat).toFixed(1),
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
  const n = recordedDays.length || 1;
  const averages = {
    calories: Math.round(totals.calories / n),
    protein: +(totals.protein / n).toFixed(1),
    carbs: +(totals.carbs / n).toFixed(1),
    fat: +(totals.fat / n).toFixed(1),
  };
  // Berat: perubahan dari catatan sebelumnya (termasuk baseline sebelum bulan).
  const weightRows = weightsInMonth.map((w, i) => {
    const prev = i ? Number(weightsInMonth[i - 1].weight_kg)
      : (beforeMonth.length ? Number(beforeMonth[beforeMonth.length - 1].weight_kg) : null);
    const wk = Number(w.weight_kg);
    const b = bmi(wk);
    return { date: w.date, weight: wk, bmi: b, category: catLabel(b),
      change: prev === null ? null : +(wk - prev).toFixed(1) };
  });
  return {
    monthStr, monthLabel, daysInMonth,
    startWeight, endWeight, weightChange,
    bmiStart, bmiStartCategory: catLabel(bmiStart),
    bmiEnd, bmiEndCategory: catLabel(bmiEnd),
    totals, averages,
    totalDaysRecorded: recordedDays.length, daysTargetHit,
    daily, foodsInMonth, weightRows,
  };
}

// ---------- Dashboard ----------
function macroBar(el, label, eaten, target, unit, kind) {
  const pct = target > 0 ? Math.min(100, Math.round((eaten / target) * 100)) : 0;
  el.innerHTML = `<div class="macro-head"><span>${label}</span><strong>${fmt(eaten, unit === 'g' ? 1 : 0)} / ${fmt(target, unit === 'g' ? 1 : 0)} ${unit} · ${pct}%</strong></div>
    <div class="bar ${kind || ''}"><span style="width:${pct}%"></span></div>`;
}
async function refreshDashboard() {
  if (!profile) return;
  const t = calcTargets(profile);
  // Pill header: hanya "Target X kkal" (rincian makro ada di bar di bawah).
  $('targetLine').textContent = `${fmt(t.targetCal)} kkal`;
  const rows = await fetchFood(todayStr());
  const s = sumMacros(rows);
  macroBar($('macroCalories'), 'Kalori', s.calories, t.targetCal, 'kkal', 'calories');
  macroBar($('macroProtein'), 'Protein', s.protein, t.protein, 'g', 'protein');
  macroBar($('macroCarbs'), 'Karbo', s.carbs, t.carbs, 'g', 'carbs');
  macroBar($('macroFat'), 'Lemak', s.fat, t.fat, 'g', 'fat');
  const remain = Math.round(t.targetCal - s.calories);
  // Cincin progres kalori: 196x196, r=90 → keliling 2πr ≈ 565,48.
  const pctCal = t.targetCal > 0 ? Math.min(1, Math.max(0, s.calories / t.targetCal)) : 0;
  const ringC = 2 * Math.PI * 90;
  const arc = $('calRingArc');
  if (arc) { arc.style.strokeDasharray = String(ringC); arc.style.strokeDashoffset = String(ringC * (1 - pctCal)); }
  const remainEl = $('calRingRemain');
  if (remainEl) remainEl.textContent = fmt(Math.max(0, remain));
  $('todaySummary').textContent = remain >= 0
    ? `Sisa ${fmt(remain)} kkal hari ini. ${rows.length} makanan tercatat.`
    : `Sudah lewat ${fmt(-remain)} kkal dari target hari ini. Bagus, surplus tercapai.`;
  // BMI dari berat terakhir yang tercatat (fallback: berat profil).
  const lw = await latestWeight();
  const w = lw ? Number(lw.weight_kg) : Number(profile.weight_kg);
  const bmi = bmiOf(profile, w);
  const cat = bmiCategory(bmi);
  const range = idealWeightRange(profile);
  // Posisi marker: skala 14–35 dipetakan ke 0–100%.
  const pos = Math.max(2, Math.min(98, ((bmi - 14) / (35 - 14)) * 100));
  $('bmiMarker').style.left = `${pos}%`;
  $('bmiValue').textContent = `BMI ${fmt(bmi, 1)} (${fmt(w, 1)} kg)`;
  const pill = $('bmiCategory');
  pill.textContent = cat.label; pill.className = `pill ${cat.key}`;
  // Segmen gauge yang aktif penuh, sisanya redup (opacity 35% via CSS).
  document.querySelectorAll('#bmiGauge .bmi-seg').forEach((seg) => seg.classList.toggle('active', seg.dataset.cat === cat.key));
  $('bmiIdealRange').textContent = `Rentang berat idealmu: ${fmt(range.min, 1)}–${fmt(range.max, 1)} kg (BMI 18,5–24,9). Targetmu: ${fmt(profile.target_weight_kg, 1)} kg.`;
  $('bmiNote').textContent = cat.note;
  // Progres 7 hari.
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(d.toISOString().slice(0, 10)); }
  const all = await fetchFoodRange(days[0], days[6]);
  const byDay = {};
  all.forEach((r) => { byDay[r.date] = (byDay[r.date] || 0) + Number(r.calories || 0); });
  $('weekBars').innerHTML = days.map((d) => {
    const v = byDay[d] || 0;
    const h = Math.min(100, Math.round((v / t.targetCal) * 100));
    const label = new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'short' });
    return `<div class="week-bar"><div class="col${v < t.targetCal ? ' low' : ''}" style="height:${Math.max(4, h)}%"></div><span>${label}</span><span>${fmt(v)}</span></div>`;
  }).join('');
}

// ---------- Makan ----------
function renderPresets() {
  $('presetList').innerHTML = PRESETS.map((p, i) =>
    `<button class="chip" type="button" data-preset="${i}">${p.name} · ${p.calories} kkal</button>`).join('');
  $('presetList').querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', async () => {
    const p = PRESETS[Number(b.dataset.preset)];
    await addFood({ ...p, meal_type: $('foodMeal').value, date: $('foodDate').value || todayStr() });
  }));
}
async function addFood(item) {
  if (needSupabase()) return;
  const { error } = await supabaseClient.from('food_logs').insert({
    user_id: user.id, date: item.date, meal_type: item.meal_type, food_name: item.name,
    calories: item.calories, protein_g: item.protein, carbs_g: item.carbs, fat_g: item.fat,
  });
  if (error) return toast('Gagal menambah makanan.');
  toast(`${item.name} ditambahkan.`);
  await refreshFood();
}
async function refreshFood() {
  const date = $('foodDate').value || todayStr();
  $('foodDate').value = date;
  $('foodDateLabel').textContent = fmtDate(date);
  const rows = await fetchFood(date);
  const s = sumMacros(rows);
  $('foodList').innerHTML = rows.length ? rows.map((r) => `
    <div class="list-item"><div><strong>${r.food_name}</strong>
      <small>${MEAL_LABEL[r.meal_type] || r.meal_type} · ${fmt(r.calories)} kkal · P ${fmt(r.protein_g, 1)} g · K ${fmt(r.carbs_g, 1)} g · L ${fmt(r.fat_g, 1)} g</small></div>
      <button class="icon-btn" type="button" data-del-food="${r.id}" title="Hapus">🗑️</button></div>`).join('')
    + `<div class="list-item"><strong>Total hari ini</strong><strong>${fmt(s.calories)} kkal · P ${fmt(s.protein, 1)} g</strong></div>`
    : '<p class="muted">Belum ada makanan di tanggal ini.</p>';
  $('foodList').querySelectorAll('[data-del-food]').forEach((b) => b.addEventListener('click', async () => {
    await supabaseClient.from('food_logs').delete().eq('id', b.dataset.delFood).eq('user_id', user.id);
    await refreshFood();
  }));
}

// ---------- Berat ----------
function drawWeightChart(rows) {
  const c = $('weightChart'); const ctx = c.getContext('2d');
  const W = c.width, H = c.height;
  const cs = getComputedStyle(document.documentElement);
  const dimColor = (cs.getPropertyValue('--dim') || '#888').trim();
  const borderColor = (cs.getPropertyValue('--border') || '#e3e6ea').trim();
  const accentBright = (cs.getPropertyValue('--accent-bright') || '#86c400').trim();
  const accent = (cs.getPropertyValue('--accent') || '#5c8a00').trim();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = dimColor;
  ctx.font = '12px system-ui';
  if (rows.length < 2) { ctx.fillText('Butuh minimal 2 catatan berat untuk menggambar grafik.', 16, H / 2); return; }
  const vals = rows.map((r) => Number(r.weight_kg));
  const min = Math.min(...vals) - 1, max = Math.max(...vals) + 1;
  const px = (i) => 44 + (i * (W - 64)) / (rows.length - 1);
  const py = (v) => H - 28 - ((v - min) / (max - min)) * (H - 56);
  ctx.strokeStyle = borderColor; ctx.beginPath();
  for (let g = 0; g <= 4; g++) { const y = 14 + g * ((H - 42) / 4); ctx.moveTo(44, y); ctx.lineTo(W - 20, y); }
  ctx.stroke();
  ctx.strokeStyle = accentBright; ctx.lineWidth = 2.5; ctx.beginPath();
  rows.forEach((r, i) => { const x = px(i), y = py(Number(r.weight_kg)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.stroke();
  ctx.fillStyle = accent;
  rows.forEach((r, i) => { ctx.beginPath(); ctx.arc(px(i), py(Number(r.weight_kg)), 4, 0, Math.PI * 2); ctx.fill(); });
  ctx.fillStyle = dimColor;
  ctx.fillText(fmt(max, 1) + ' kg', 4, 18);
  ctx.fillText(fmt(min, 1) + ' kg', 4, H - 18);
  const last = rows[rows.length - 1];
  ctx.fillText(fmtDate(last.date), W - 110, H - 6);
}
async function refreshWeight() {
  $('weightDate').value = $('weightDate').value || todayStr();
  const rows = await fetchWeights();
  drawWeightChart(rows);
  const desc = [...rows].reverse();
  $('weightList').innerHTML = desc.length ? desc.map((r, i) => {
    const prev = desc[i + 1];
    const diff = prev ? Number(r.weight_kg) - Number(prev.weight_kg) : null;
    return `<div class="list-item"><div><strong>${fmt(r.weight_kg, 1)} kg</strong>
      <small>${fmtDate(r.date)}${diff === null ? '' : ` · ${diff > 0 ? '+' : ''}${fmt(diff, 1)} kg dari catatan sebelumnya`}</small></div>
      <button class="icon-btn" type="button" data-del-weight="${r.id}" title="Hapus">🗑️</button></div>`;
  }).join('') : '<p class="muted">Belum ada catatan berat.</p>';
  $('weightList').querySelectorAll('[data-del-weight]').forEach((b) => b.addEventListener('click', async () => {
    await supabaseClient.from('weight_logs').delete().eq('id', b.dataset.delWeight).eq('user_id', user.id);
    await refreshWeight(); await refreshDashboard();
  }));
}

// ---------- Latihan ----------
async function refreshWorkouts() {
  $('workoutDate').value = $('workoutDate').value || todayStr();
  const { data } = await supabaseClient.from('workouts').select('*').eq('user_id', user.id).order('date', { ascending: false }).limit(60);
  const rows = data || [];
  $('workoutList').innerHTML = rows.length ? rows.map((r) => `
    <div class="list-item"><div><strong>${r.exercise}</strong>
      <small>${fmtDate(r.date)} · ${r.sets} set × ${r.reps} repetisi · ${fmt(r.weight_kg, 1)} kg</small></div>
      <button class="icon-btn" type="button" data-del-workout="${r.id}" title="Hapus">🗑️</button></div>`).join('')
    : '<p class="muted">Belum ada latihan tercatat.</p>';
  $('workoutList').querySelectorAll('[data-del-workout]').forEach((b) => b.addEventListener('click', async () => {
    await supabaseClient.from('workouts').delete().eq('id', b.dataset.delWorkout).eq('user_id', user.id);
    await refreshWorkouts();
  }));
}

// ---------- Profil ringkasan ----------
function renderProfileSummary() {
  if (!profile || !profile.height_cm) { $('profileSummary').innerHTML = '<p class="muted">Profil belum lengkap.</p>'; return; }
  const t = calcTargets(profile);
  const bmi = bmiOf(profile, profile.weight_kg);
  const cat = bmiCategory(bmi);
  const range = idealWeightRange(profile);
  $('profileSummary').innerHTML = `<div class="mini-grid">
    <div class="mini-box"><span>BMR</span><strong>${fmt(t.bmr)} kkal</strong></div>
    <div class="mini-box"><span>TDEE</span><strong>${fmt(t.tdee)} kkal</strong></div>
    <div class="mini-box"><span>Target bulking</span><strong>${fmt(t.targetCal)} kkal</strong></div>
    <div class="mini-box mini-box--wide"><span>Makro harian</span><strong>P ${fmt(t.protein, 1)} · K ${fmt(t.carbs, 1)} · L ${fmt(t.fat, 1)} g</strong></div>
  </div><dl class="kv">
    <dt>Username</dt><dd>@${profile.username}</dd>
    <dt>Nama</dt><dd>${profile.display_name || '—'}</dd>
    <dt>Umur / Jenis kelamin</dt><dd>${profile.age || '—'} th · ${profile.gender === 'wanita' ? 'Wanita' : 'Pria'}</dd>
    <dt>Tinggi / Berat</dt><dd>${fmt(profile.height_cm, 1)} cm · ${fmt(profile.weight_kg, 1)} kg</dd>
    <dt>Berat target</dt><dd>${fmt(profile.target_weight_kg, 1)} kg</dd>
    <dt>Aktivitas</dt><dd>${ACTIVITY_LABEL[profile.activity_level] || '—'}</dd>
    <dt>BMI</dt><dd>${fmt(bmi, 1)} · ${cat.label}</dd>
    <dt>Berat ideal</dt><dd>${fmt(range.min, 1)}–${fmt(range.max, 1)} kg</dd>
  </dl>`;
}

async function refreshAll() { await refreshDashboard(); await refreshFood(); await refreshWeight(); await refreshWorkouts(); }

// ---------- Download Excel (ExcelJS — ber-styling penuh) ----------
// SheetJS versi gratis TIDAK menyimpan warna/border sel, jadi export ini
// memakai ExcelJS (CDN, gratis) agar hasilnya rapi saat dibuka di
// Excel / LibreOffice dan lolos pengecekan openpyxl.
// Gaya yang diterapkan di semua sheet:
//  • baris judul + tanggal export di atas,
//  • header berwarna oranye aksen, teks putih tebal,
//  • baris selang-seling (zebra), baris total tebal + garis atas,
//  • format angka: kalori tanpa desimal, protein/karbo/lemak & berat 1 desimal,
//  • lebar kolom otomatis mengikuti isi, freeze pane di bawah header, autofilter,
//  • warna kategori BMI di sheet Ringkasan.
const XL = {
  orange: 'FFEA580C', orangeLight: 'FFFFE8D6', green: 'FF16A34A',
  zebra: 'FFF3F4F6', white: 'FFFFFFFF', darkText: 'FF1A1D21',
  blue: 'FF2563EB', amber: 'FFD97706', red: 'FFDC2626',
};
function xlHeaderFill() { return { type: 'pattern', pattern: 'solid', fgColor: { argb: XL.orange } }; }
function xlThinBorder(color = 'FFD1D5DB') {
  return { top: { style: 'thin', color: { argb: color } }, left: { style: 'thin', color: { argb: color } },
    bottom: { style: 'thin', color: { argb: color } }, right: { style: 'thin', color: { argb: color } } };
}
function xlAddTitle(ws, title, subtitle, colCount) {
  ws.mergeCells(1, 1, 1, colCount);
  const t = ws.getCell(1, 1); t.value = title;
  t.font = { size: 16, bold: true, color: { argb: XL.orange } };
  t.alignment = { vertical: 'middle' };
  ws.getRow(1).height = 26;
  ws.mergeCells(2, 1, 2, colCount);
  const s = ws.getCell(2, 1); s.value = subtitle;
  s.font = { size: 10, italic: true, color: { argb: 'FF6B7280' } };
  ws.getRow(2).height = 16;
}
function xlStyleHeader(ws, headerRow, colCount) {
  const row = ws.getRow(headerRow);
  row.height = 22;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.fill = xlHeaderFill();
    cell.font = { bold: true, color: { argb: XL.white }, size: 11 };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = xlThinBorder();
  }
}
function xlStyleDataRows(ws, headerRow, lastRow, colCount, numberFormats = {}) {
  for (let r = headerRow + 1; r <= lastRow; r++) {
    const row = ws.getRow(r);
    const zebra = (r - headerRow) % 2 === 0;
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      cell.border = xlThinBorder();
      cell.alignment = { vertical: 'middle' };
      if (zebra) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XL.zebra } };
      if (numberFormats[c]) cell.numFmt = numberFormats[c];
    }
  }
}
function xlStyleTotalRow(ws, rowNum, colCount, numberFormats = {}) {
  const row = ws.getRow(rowNum);
  row.height = 22;
  for (let c = 1; c <= colCount; c++) {
    const cell = row.getCell(c);
    cell.font = { bold: true, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XL.orangeLight } };
    cell.border = { top: { style: 'medium', color: { argb: XL.orange } }, left: xlThinBorder().left,
      bottom: { style: 'double', color: { argb: XL.orange } }, right: xlThinBorder().right };
    if (numberFormats[c]) cell.numFmt = numberFormats[c];
  }
}
function xlAutoWidth(ws, colCount, minW = 12, maxW = 38, startRow = 4) {
  for (let c = 1; c <= colCount; c++) {
    let w = minW;
    ws.eachRow({ includeEmpty: false }, (row) => {
      if (row.number < startRow) return; // lewati baris judul (merged, panjang)
      const v = row.getCell(c).value;
      if (v !== null && v !== undefined) w = Math.max(w, String(v).length + 3);
    });
    ws.getColumn(c).width = Math.min(maxW, w);
  }
}
function xlFreezeAndFilter(ws, headerRow, lastRow, colCount) {
  ws.views = [{ state: 'frozen', ySplit: headerRow, xSplit: 0 }];
  ws.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: lastRow, column: colCount } };
}
function xlExportDateStr() {
  return new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

async function exportExcel() {
  if (!window.ExcelJS) { $('excelStatus').textContent = 'Library Excel belum termuat — periksa koneksi lalu coba lagi.'; return; }
  if (needSupabase()) { $('excelStatus').textContent = 'Supabase belum bisa dimuat, periksa koneksi lalu muat ulang halaman.'; return; }
  $('excelBtn').disabled = true;
  $('excelStatus').textContent = 'Menyiapkan file Excel…';
  try {
    const t = calcTargets(profile);
    const lw = await latestWeight();
    const wNow = lw ? Number(lw.weight_kg) : Number(profile.weight_kg);
    const bmi = bmiOf(profile, wNow);
    const cat = bmiCategory(bmi);
    const range = idealWeightRange(profile);
    const [allFood, weights] = await Promise.all([
      supabaseClient.from('food_logs').select('*').eq('user_id', user.id).order('date').order('created_at'),
      fetchWeights(),
    ]);
    const foods = allFood.data || [];
    const exportDate = xlExportDateStr();
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bulking Tracker';
    wb.created = new Date();

    // --- Sheet 1: Ringkasan (2 kolom, kategori BMI berwarna) ---
    const ws1 = wb.addWorksheet('Ringkasan');
    xlAddTitle(ws1, 'Bulking Tracker — Ringkasan', `Akun: @${profile.username} · Diekspor: ${exportDate}`, 2);
    const h1 = 4;
    ws1.getRow(h1).values = ['Item', 'Nilai'];
    xlStyleHeader(ws1, h1, 2);
    const summaryRows = [
      ['Nama tampilan', profile.display_name || '—'],
      ['Username', `@${profile.username}`],
      ['Umur', `${profile.age || '—'} tahun`],
      ['Jenis kelamin', profile.gender === 'wanita' ? 'Wanita' : 'Pria'],
      ['Tinggi', `${fmt(profile.height_cm, 1)} cm`],
      ['Berat saat ini', wNow],
      ['Berat target', Number(profile.target_weight_kg)],
      ['Berat ideal (BMI 18,5–24,9)', `${fmt(range.min, 1)}–${fmt(range.max, 1)} kg`],
      ['Aktivitas', ACTIVITY_LABEL[profile.activity_level] || '—'],
      ['BMR (Mifflin-St Jeor)', t.bmr],
      ['TDEE', t.tdee],
      ['Target kalori harian (TDEE + 300)', t.targetCal],
      ['Target protein harian', t.protein],
      ['Target karbo harian', t.carbs],
      ['Target lemak harian', t.fat],
      ['BMI', bmi],
      ['Kategori BMI', cat.label],
    ];
    summaryRows.forEach((r, i) => { const row = ws1.getRow(h1 + 1 + i); row.values = r; });
    // Format angka: berat & makro 1 desimal, kalori/BMR/TDEE tanpa desimal.
    const last1 = h1 + summaryRows.length;
    xlStyleDataRows(ws1, h1, last1, 2);
    [6, 7, 13, 14, 15].forEach((r) => { ws1.getCell(h1 + (r - 1), 2).numFmt = '#,##0.0'; });
    [10, 11, 12].forEach((r) => { ws1.getCell(h1 + (r - 1), 2).numFmt = '#,##0'; });
    ws1.getCell(h1 + 15, 2).numFmt = '#,##0.0';
    // Warna kategori BMI: sel nilai baris "Kategori BMI" (baris ke-17).
    const bmiCatCell = ws1.getCell(h1 + 17, 2);
    const catArgb = cat.key === 'kurus' ? XL.blue : cat.key === 'ideal' ? XL.green : cat.key === 'gemuk' ? XL.amber : XL.red;
    bmiCatCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: catArgb } };
    bmiCatCell.font = { bold: true, color: { argb: XL.white }, size: 11 };
    bmiCatCell.alignment = { horizontal: 'center', vertical: 'middle' };
    // Sel BMI juga ditebalkan.
    ws1.getCell(h1 + 15, 2).font = { bold: true };
    xlAutoWidth(ws1, 2, 14, 42);
    xlFreezeAndFilter(ws1, h1, last1, 2);

    // --- Sheet 2: Log Makanan ---
    const ws2 = wb.addWorksheet('Log Makanan');
    xlAddTitle(ws2, 'Bulking Tracker — Log Makanan', `Akun: @${profile.username} · Diekspor: ${exportDate}`, 7);
    const h2 = 4;
    ws2.getRow(h2).values = ['Tanggal', 'Jenis Makan', 'Makanan', 'Kalori (kkal)', 'Protein (g)', 'Karbo (g)', 'Lemak (g)'];
    xlStyleHeader(ws2, h2, 7);
    foods.forEach((f, i) => {
      ws2.getRow(h2 + 1 + i).values = [f.date, MEAL_LABEL[f.meal_type] || f.meal_type, f.food_name,
        Number(f.calories), Number(f.protein_g), Number(f.carbs_g), Number(f.fat_g)];
    });
    const last2 = h2 + foods.length;
    if (foods.length) xlStyleDataRows(ws2, h2, last2, 7, { 4: '#,##0', 5: '#,##0.0', 6: '#,##0.0', 7: '#,##0.0' });
    const tot2 = last2 + 1;
    const sums = sumMacros(foods);
    ws2.getRow(tot2).values = ['TOTAL', '', `${foods.length} entri`, sums.calories, +sums.protein.toFixed(1), +sums.carbs.toFixed(1), +sums.fat.toFixed(1)];
    xlStyleTotalRow(ws2, tot2, 7, { 4: '#,##0', 5: '#,##0.0', 6: '#,##0.0', 7: '#,##0.0' });
    xlAutoWidth(ws2, 7);
    xlFreezeAndFilter(ws2, h2, last2, 7);

    // --- Sheet 3: Ringkasan Harian ---
    const byDay = {};
    foods.forEach((f) => {
      byDay[f.date] = byDay[f.date] || { calories: 0, protein: 0, carbs: 0, fat: 0 };
      byDay[f.date].calories += Number(f.calories || 0);
      byDay[f.date].protein += Number(f.protein_g || 0);
      byDay[f.date].carbs += Number(f.carbs_g || 0);
      byDay[f.date].fat += Number(f.fat_g || 0);
    });
    const ws3 = wb.addWorksheet('Ringkasan Harian');
    xlAddTitle(ws3, 'Bulking Tracker — Ringkasan Harian', `Akun: @${profile.username} · Diekspor: ${exportDate} · Target: ${fmt(t.targetCal)} kkal/hari`, 7);
    const h3 = 4;
    ws3.getRow(h3).values = ['Tanggal', 'Kalori (kkal)', 'Protein (g)', 'Karbo (g)', 'Lemak (g)', 'Target Kalori (kkal)', 'Selisih (kkal)'];
    xlStyleHeader(ws3, h3, 7);
    const days = Object.keys(byDay).sort();
    days.forEach((d, i) => {
      const s = byDay[d];
      ws3.getRow(h3 + 1 + i).values = [d, Math.round(s.calories), +s.protein.toFixed(1), +s.carbs.toFixed(1), +s.fat.toFixed(1), t.targetCal, Math.round(s.calories - t.targetCal)];
    });
    const last3 = h3 + days.length;
    if (days.length) xlStyleDataRows(ws3, h3, last3, 7, { 2: '#,##0', 3: '#,##0.0', 4: '#,##0.0', 5: '#,##0.0', 6: '#,##0', 7: '#,##0' });
    const tot3 = last3 + 1;
    const avgCal = days.length ? Math.round(days.reduce((a, d) => a + byDay[d].calories, 0) / days.length) : 0;
    ws3.getRow(tot3).values = ['RATA-RATA / HARI', avgCal, '', '', '', t.targetCal, avgCal - t.targetCal];
    xlStyleTotalRow(ws3, tot3, 7, { 2: '#,##0', 6: '#,##0', 7: '#,##0' });
    xlAutoWidth(ws3, 7);
    xlFreezeAndFilter(ws3, h3, last3, 7);

    // --- Sheet 4: Berat Badan ---
    const ws4 = wb.addWorksheet('Berat Badan');
    xlAddTitle(ws4, 'Bulking Tracker — Berat Badan', `Akun: @${profile.username} · Diekspor: ${exportDate} · Target: ${fmt(profile.target_weight_kg, 1)} kg`, 3);
    const h4 = 4;
    ws4.getRow(h4).values = ['Tanggal', 'Berat (kg)', 'Perubahan (kg)'];
    xlStyleHeader(ws4, h4, 3);
    weights.forEach((w, i) => {
      const prev = i ? Number(weights[i - 1].weight_kg) : null;
      ws4.getRow(h4 + 1 + i).values = [w.date, Number(w.weight_kg), prev === null ? null : +(Number(w.weight_kg) - prev).toFixed(1)];
    });
    const last4 = h4 + weights.length;
    if (weights.length) xlStyleDataRows(ws4, h4, last4, 3, { 2: '#,##0.0', 3: '#,##0.0' });
    const tot4 = last4 + 1;
    const change = weights.length > 1 ? +(Number(weights[weights.length - 1].weight_kg) - Number(weights[0].weight_kg)).toFixed(1) : 0;
    ws4.getRow(tot4).values = ['TOTAL PERUBAHAN', weights.length ? Number(weights[weights.length - 1].weight_kg) : null, change];
    xlStyleTotalRow(ws4, tot4, 3, { 2: '#,##0.0', 3: '#,##0.0' });
    xlAutoWidth(ws4, 3);
    xlFreezeAndFilter(ws4, h4, last4, 3);

    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bulking-tracker-${profile.username}-${todayStr()}.xlsx`;
    a.click();
    URL.revokeObjectURL(a.href);
    $('excelStatus').textContent = `File Excel berhasil diunduh (${foods.length} makanan, ${weights.length} catatan berat, ${days.length} hari).`;
    toast('File Excel berhasil diunduh.');
  } catch (e) {
    console.error(e);
    $('excelStatus').textContent = 'Gagal membuat Excel: ' + (e.message || 'coba lagi.');
  } finally { $('excelBtn').disabled = false; }
}

// ---------- Laporan Bulanan (.xlsx) ----------
// 4 sheet: Ringkasan Bulan, Ringkasan Harian (semua tanggal 1..N),
// Log Makanan bulan itu, Berat Badan bulan itu. Styling sama dengan
// export lengkap: header oranye teks putih tebal, zebra, baris total /
// rata-rata tebal, freeze pane, autofilter, format angka, warna kategori
// BMI dan warna % target (hijau >=100%, kuning 80–99%, merah <80%).
async function exportMonthlyExcel() {
  if (!window.ExcelJS) { $('monthlyStatus').textContent = 'Library Excel belum termuat — periksa koneksi lalu coba lagi.'; return; }
  if (needSupabase()) { $('monthlyStatus').textContent = 'Supabase belum bisa dimuat, periksa koneksi lalu muat ulang halaman.'; return; }
  const monthStr = $('monthPicker').value || todayStr().slice(0, 7);
  const [year, month] = monthStr.split('-').map(Number);
  $('monthlyBtn').disabled = true;
  $('monthlyStatus').textContent = `Menyiapkan laporan ${MONTHS_ID[month - 1]} ${year}…`;
  try {
    const t = calcTargets(profile);
    const [allFood, weights] = await Promise.all([
      supabaseClient.from('food_logs').select('*').eq('user_id', user.id).order('date').order('created_at'),
      fetchWeights(),
    ]);
    const foods = allFood.data || [];
    const rep = buildMonthlyReportData(profile, t, foods, weights, year, month);
    const exportDate = xlExportDateStr();
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bulking Tracker';
    wb.created = new Date();
    const pctFill = (pct) => (pct >= 100 ? XL.green : pct >= 80 ? XL.amber : XL.red);
    const bmiFill = (label) => (label === 'Kurus' ? XL.blue : label === 'Ideal' ? XL.green : label === 'Gemuk' ? XL.amber : XL.red);

    // --- Sheet 1: Ringkasan Bulan ---
    const ws1 = wb.addWorksheet('Ringkasan Bulan');
    xlAddTitle(ws1, 'Bulking Tracker — Laporan Bulanan', `Akun: @${profile.username} · Bulan: ${rep.monthLabel} · Diekspor: ${exportDate}`, 2);
    const h1 = 4;
    ws1.getRow(h1).values = ['Item', 'Nilai'];
    xlStyleHeader(ws1, h1, 2);
    const coverRows = [
      ['Nama tampilan', profile.display_name || '—'],
      ['Username', `@${profile.username}`],
      ['Bulan', rep.monthLabel],
      ['Berat awal bulan', rep.startWeight],
      ['Berat akhir bulan', rep.endWeight],
      ['Perubahan berat', rep.weightChange],
      ['Rata-rata kalori / hari', rep.averages.calories],
      ['Rata-rata protein / hari', rep.averages.protein],
      ['Rata-rata karbo / hari', rep.averages.carbs],
      ['Rata-rata lemak / hari', rep.averages.fat],
      ['Total hari tercatat', rep.totalDaysRecorded],
      ['Hari mencapai target kalori', rep.daysTargetHit],
      ['Target kalori harian', t.targetCal],
      ['BMI awal bulan', rep.bmiStart],
      ['Kategori BMI awal', rep.bmiStartCategory],
      ['BMI akhir bulan', rep.bmiEnd],
      ['Kategori BMI akhir', rep.bmiEndCategory],
    ];
    coverRows.forEach((r, i) => { ws1.getRow(h1 + 1 + i).values = r; });
    const last1 = h1 + coverRows.length;
    xlStyleDataRows(ws1, h1, last1, 2);
    const fmtByLabel = (label, fmtStr) => {
      const i = coverRows.findIndex((r) => r[0] === label);
      if (i >= 0) ws1.getCell(h1 + 1 + i, 2).numFmt = fmtStr;
    };
    ['Berat awal bulan', 'Berat akhir bulan', 'Perubahan berat', 'Rata-rata protein / hari', 'Rata-rata karbo / hari', 'Rata-rata lemak / hari', 'BMI awal bulan', 'BMI akhir bulan']
      .forEach((l) => fmtByLabel(l, '#,##0.0'));
    ['Rata-rata kalori / hari', 'Target kalori harian'].forEach((l) => fmtByLabel(l, '#,##0'));
    const colorCatCell = (label, catLabel) => {
      const i = coverRows.findIndex((r) => r[0] === label);
      if (i < 0) return;
      const cell = ws1.getCell(h1 + 1 + i, 2);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bmiFill(catLabel) } };
      cell.font = { bold: true, color: { argb: XL.white }, size: 11 };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    };
    colorCatCell('Kategori BMI awal', rep.bmiStartCategory);
    colorCatCell('Kategori BMI akhir', rep.bmiEndCategory);
    ws1.getCell(h1 + 1 + coverRows.findIndex((r) => r[0] === 'BMI awal bulan'), 2).font = { bold: true };
    ws1.getCell(h1 + 1 + coverRows.findIndex((r) => r[0] === 'BMI akhir bulan'), 2).font = { bold: true };
    xlAutoWidth(ws1, 2, 14, 42);
    xlFreezeAndFilter(ws1, h1, last1, 2);

    // --- Sheet 2: Ringkasan Harian (semua tanggal 1..N) ---
    const ws2 = wb.addWorksheet('Ringkasan Harian');
    xlAddTitle(ws2, `Bulking Tracker — Ringkasan Harian ${rep.monthLabel}`, `Akun: @${profile.username} · Diekspor: ${exportDate} · Target: ${fmt(t.targetCal)} kkal/hari`, 8);
    const h2 = 4;
    ws2.getRow(h2).values = ['Tanggal', 'Kalori (kkal)', 'Protein (g)', 'Karbo (g)', 'Lemak (g)', '% Target', 'Berat (kg)', 'Status'];
    xlStyleHeader(ws2, h2, 8);
    rep.daily.forEach((d, i) => {
      ws2.getRow(h2 + 1 + i).values = [fmtExcelDate(d.date), d.calories, d.protein, d.carbs, d.fat, d.pct, d.weight, d.status];
    });
    const last2 = h2 + rep.daily.length;
    xlStyleDataRows(ws2, h2, last2, 8, { 2: '#,##0', 3: '#,##0.0', 4: '#,##0.0', 5: '#,##0.0', 6: '#,##0.0"%"', 7: '#,##0.0' });
    rep.daily.forEach((d, i) => {
      const row = ws2.getRow(h2 + 1 + i);
      const pctCell = row.getCell(6);
      pctCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: pctFill(d.pct) } };
      pctCell.font = { bold: true, color: { argb: XL.white } };
      pctCell.alignment = { horizontal: 'center', vertical: 'middle' };
      const stCell = row.getCell(8);
      stCell.font = { bold: true, color: { argb: d.status === 'Tercapai' ? XL.green : XL.red } };
      stCell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
    const tot2 = last2 + 1;
    ws2.getRow(tot2).values = ['TOTAL', rep.totals.calories, rep.totals.protein, rep.totals.carbs, rep.totals.fat, '', '', `${rep.totalDaysRecorded} hari tercatat`];
    xlStyleTotalRow(ws2, tot2, 8, { 2: '#,##0', 3: '#,##0.0', 4: '#,##0.0', 5: '#,##0.0' });
    const avg2 = tot2 + 1;
    const avgPct = rep.totalDaysRecorded ? +(rep.daily.filter((d) => d.recorded).reduce((a, d) => a + d.pct, 0) / rep.totalDaysRecorded).toFixed(1) : 0;
    ws2.getRow(avg2).values = ['RATA-RATA / HARI TERCATAT', rep.averages.calories, rep.averages.protein, rep.averages.carbs, rep.averages.fat, avgPct, '', `${rep.daysTargetHit} hari tercapai`];
    xlStyleTotalRow(ws2, avg2, 8, { 2: '#,##0', 3: '#,##0.0', 4: '#,##0.0', 5: '#,##0.0', 6: '#,##0.0"%"' });
    xlAutoWidth(ws2, 8);
    xlFreezeAndFilter(ws2, h2, last2, 8);

    // --- Sheet 3: Log Makanan bulan itu ---
    const ws3 = wb.addWorksheet('Log Makanan');
    xlAddTitle(ws3, `Bulking Tracker — Log Makanan ${rep.monthLabel}`, `Akun: @${profile.username} · Diekspor: ${exportDate}`, 7);
    const h3 = 4;
    ws3.getRow(h3).values = ['Tanggal', 'Jenis Makan', 'Makanan', 'Kalori (kkal)', 'Protein (g)', 'Karbo (g)', 'Lemak (g)'];
    xlStyleHeader(ws3, h3, 7);
    rep.foodsInMonth.forEach((f, i) => {
      ws3.getRow(h3 + 1 + i).values = [fmtExcelDate(f.date), MEAL_LABEL[f.meal_type] || f.meal_type, f.food_name,
        Number(f.calories), Number(f.protein_g), Number(f.carbs_g), Number(f.fat_g)];
    });
    const last3 = h3 + rep.foodsInMonth.length;
    if (rep.foodsInMonth.length) xlStyleDataRows(ws3, h3, last3, 7, { 4: '#,##0', 5: '#,##0.0', 6: '#,##0.0', 7: '#,##0.0' });
    const tot3 = last3 + 1;
    ws3.getRow(tot3).values = ['TOTAL', '', `${rep.foodsInMonth.length} entri`, rep.totals.calories, rep.totals.protein, rep.totals.carbs, rep.totals.fat];
    xlStyleTotalRow(ws3, tot3, 7, { 4: '#,##0', 5: '#,##0.0', 6: '#,##0.0', 7: '#,##0.0' });
    xlAutoWidth(ws3, 7);
    xlFreezeAndFilter(ws3, h3, last3, 7);

    // --- Sheet 4: Berat Badan bulan itu ---
    const ws4 = wb.addWorksheet('Berat Badan');
    xlAddTitle(ws4, `Bulking Tracker — Berat Badan ${rep.monthLabel}`, `Akun: @${profile.username} · Diekspor: ${exportDate} · Target: ${fmt(profile.target_weight_kg, 1)} kg`, 5);
    const h4 = 4;
    ws4.getRow(h4).values = ['Tanggal', 'Berat (kg)', 'BMI', 'Kategori', 'Perubahan (kg)'];
    xlStyleHeader(ws4, h4, 5);
    rep.weightRows.forEach((w, i) => {
      ws4.getRow(h4 + 1 + i).values = [fmtExcelDate(w.date), w.weight, w.bmi, w.category, w.change];
    });
    const last4 = h4 + rep.weightRows.length;
    if (rep.weightRows.length) xlStyleDataRows(ws4, h4, last4, 5, { 2: '#,##0.0', 3: '#,##0.0', 5: '#,##0.0' });
    rep.weightRows.forEach((w, i) => {
      const cell = ws4.getRow(h4 + 1 + i).getCell(4);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bmiFill(w.category) } };
      cell.font = { bold: true, color: { argb: XL.white } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
    const tot4 = last4 + 1;
    ws4.getRow(tot4).values = ['TOTAL PERUBAHAN', rep.endWeight, rep.bmiEnd, rep.bmiEndCategory, rep.weightChange];
    xlStyleTotalRow(ws4, tot4, 5, { 2: '#,##0.0', 3: '#,##0.0', 5: '#,##0.0' });
    xlAutoWidth(ws4, 5);
    xlFreezeAndFilter(ws4, h4, last4, 5);

    const buf = await wb.xlsx.writeBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bulking-laporan-bulanan-${rep.monthStr}.xlsx`;
    a.click();
    URL.revokeObjectURL(a.href);
    $('monthlyStatus').textContent = `Laporan ${rep.monthLabel} berhasil diunduh (${rep.totalDaysRecorded} hari tercatat, ${rep.daysTargetHit} hari mencapai target, perubahan berat ${rep.weightChange > 0 ? '+' : ''}${fmt(rep.weightChange, 1)} kg).`;
    toast('Laporan bulanan berhasil diunduh.');
  } catch (e) {
    console.error(e);
    $('monthlyStatus').textContent = 'Gagal membuat laporan bulanan: ' + (e.message || 'coba lagi.');
  } finally { $('monthlyBtn').disabled = false; }
}

// ---------- Tema ----------
// Dasar: prefers-color-scheme (CSS). Toggle manual menyimpan pilihan di
// localStorage dan memetakan ke token gelap/terang yang sama via data-theme.
function effectiveDark() {
  const saved = localStorage.getItem('bt-theme');
  if (saved) return saved === 'dark';
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}
function initTheme() {
  try {
    const btn = $('themeBtn');
    if (!btn) return;
    const saved = localStorage.getItem('bt-theme');
    if (saved) document.documentElement.setAttribute('data-theme', saved);
    btn.textContent = effectiveDark() ? '☀️' : '🌙';
    btn.addEventListener('click', () => {
      try {
        const next = effectiveDark() ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage.setItem('bt-theme', next);
        btn.textContent = next === 'dark' ? '☀️' : '🌙';
      } catch (e) { console.error('Gagal ganti tema:', e); }
    });
  } catch (e) { console.error('initTheme gagal:', e); }
}

// ---------- Init ----------
// Urutan init sengaja dibuat tahan-gagal: listener UI (tema, tab
// Masuk/Daftar, submit auth) dipasang PALING AWAL, sebelum pekerjaan
// lain, dan tiap tahap dibungkus try/catch sendiri — satu tahap yang
// gagal tidak boleh mematikan listener yang sudah terpasang. Supabase
// dimuat terakhir secara async dan tidak pernah memblokir UI.
function on(id, evt, fn) {
  try { const el = $(id); if (el) el.addEventListener(evt, fn); }
  catch (e) { console.error(`Listener ${id} gagal:`, e); }
}
function attachCoreListeners() {
  document.querySelectorAll('[data-tab]').forEach((b) => {
    try { b.addEventListener('click', () => switchTab(b.dataset.tab)); }
    catch (e) { console.error('Listener data-tab gagal:', e); }
  });
  on('modeLoginBtn', 'click', () => setAuthMode('login'));
  on('modeRegisterBtn', 'click', () => setAuthMode('register'));
  on('authForm', 'submit', (e) => {
    e.preventDefault();
    if (authMode === 'login') doLogin(e);
    else doRegister();
  });
  on('logoutBtn', 'click', doLogout);
  on('profileForm', 'submit', saveProfile);
  on('editProfileBtn', 'click', () => showView('onboardingView'));
  on('excelBtn', 'click', exportExcel);
  on('monthlyBtn', 'click', exportMonthlyExcel);
  on('foodDate', 'change', refreshFood);
  on('foodForm', 'submit', async (e) => {
    e.preventDefault();
    await addFood({
      name: $('foodName').value.trim(), meal_type: $('foodMeal').value, date: $('foodDate').value || todayStr(),
      calories: Number($('foodCalories').value), protein: Number($('foodProtein').value),
      carbs: Number($('foodCarbs').value), fat: Number($('foodFat').value),
    });
    e.target.reset(); $('foodDate').value = $('foodDate').value || todayStr();
  });
  on('weightForm', 'submit', async (e) => {
    e.preventDefault();
    if (needSupabase()) return;
    const { error } = await supabaseClient.from('weight_logs').upsert(
      { user_id: user.id, date: $('weightDate').value, weight_kg: Number($('weightInput').value) },
      { onConflict: 'user_id,date' },
    );
    if (error) return toast('Gagal menyimpan berat.');
    toast('Berat tersimpan.');
    await refreshWeight(); await refreshDashboard();
  });
  on('workoutForm', 'submit', async (e) => {
    e.preventDefault();
    if (needSupabase()) return;
    const { error } = await supabaseClient.from('workouts').insert({
      user_id: user.id, date: $('workoutDate').value, exercise: $('workoutExercise').value.trim(),
      sets: Number($('workoutSets').value), reps: Number($('workoutReps').value), weight_kg: Number($('workoutWeight').value),
    });
    if (error) return toast('Gagal menyimpan latihan.');
    toast('Latihan ditambahkan.');
    e.target.reset(); $('workoutDate').value = todayStr();
    await refreshWorkouts();
  });
}
function init() {
  // Tahap 1 — listener UI PALING AWAL (tema + tab + auth).
  try { initTheme(); } catch (e) { console.error('initTheme gagal:', e); }
  try { attachCoreListeners(); } catch (e) { console.error('attachCoreListeners gagal:', e); }
  // Tahap 2 — banner + preset + tanggal default (tahan-gagal).
  try {
    if (!CONFIGURED) {
      const b = $('setupBanner');
      b.innerHTML = '<strong>Supabase belum diatur.</strong> Salin <code>config.js.example</code> menjadi <code>config.js</code>, isi Project URL dan anon key dari Supabase, lalu muat ulang halaman. Panduan lengkap ada di README.';
      b.classList.remove('hidden');
      // Pesan merah yang sama di bawah form login (menetap, bukan toast).
      showError($('authError'), 'Supabase belum diatur — isi config.js dulu (lihat README).');
    }
  } catch (e) { console.error('Banner setup gagal:', e); }
  try {
    renderPresets();
    $('foodDate').value = todayStr();
    $('weightDate').value = todayStr();
    $('workoutDate').value = todayStr();
    $('monthPicker').value = todayStr().slice(0, 7); // bulan berjalan, YYYY-MM
  } catch (e) { console.error('Preset/tanggal gagal:', e); }
  // Tampilkan halaman login segera — jangan tunggu Supabase.
  try { showView('authView'); } catch (e) { console.error('showView gagal:', e); }
  // Tahap 3 — Supabase async, tidak memblokir UI. Kalau gagal, banner
  // memberi tahu user; listener di atas tetap berfungsi.
  loadSupabase().then(async (client) => {
    try {
      if (!client) { if (CONFIGURED) showSupabaseLoadError(); return; }
      // Sesi yang masih aktif: langsung masuk.
      const { data } = await client.auth.getSession();
      if (data.session) { user = data.session.user; await loadProfile(false); }
      client.auth.onAuthStateChange((_event, session) => {
        if (!session && user) { user = null; profile = null; showView('authView'); }
      });
    } catch (e) { console.error('Sesi Supabase gagal:', e); }
  });
}
init();
