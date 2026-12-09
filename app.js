// Bulking Tracker — VERSI TANPA LOGIN (9 Des 2026)
// Tanpa akun, tanpa Supabase, tanpa config.js, tanpa panggilan jaringan
// ke server mana pun untuk data. Semua data tersimpan di localStorage
// browser/HP masing-masing, terpisah per profil.
// Alasan: Supabase diblokir DNS di jaringan Indonesia (register selalu
// "Failed to fetch", host *.supabase.co tidak resolve) — jadi backend
// server diganti penyimpanan lokal. Satu-satunya CDN yang masih dipakai
// adalah ExcelJS (jsDelivr, terbukti bisa dijangkau); bila CDN itu mati,
// aplikasi inti tetap jalan dan export Excel menampilkan pesan merah.

// ---------- Penyimpanan lokal ----------
// Satu kunci menyimpan SEMUA profil + data: { version, activeProfileId, profiles[] }
// Tiap profil: { id, display_name, age, gender, height_cm, weight_kg,
//   target_weight_kg, activity_level, created_at,
//   foods: [{id,date,meal_type,food_name,calories,protein_g,carbs_g,fat_g}],
//   weights: [{id,date,weight_kg}], workouts: [{id,date,exercise,sets,reps,weight_kg}] }
const STORE_KEY = 'bt-profiles-v1';
function blankStore() { return { version: 1, activeProfileId: null, profiles: [] }; }
function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return blankStore();
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.profiles)) return blankStore();
    return { version: 1, activeProfileId: s.activeProfileId || null, profiles: s.profiles };
  } catch (e) { console.error('Gagal membaca data lokal:', e); return blankStore(); }
}
function saveStore() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
  catch (e) { toast('Penyimpanan perangkat penuh — cadangkan datamu (Profil > Cadangan data).'); console.error(e); }
}
function uid() { return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9); }
let store = loadStore();
function activeProfile() { return store.profiles.find((p) => p.id === store.activeProfileId) || null; }
function profileFoods(p) { return (p && p.foods) || []; }
function profileWeights(p) { return (p && p.weights) || []; }
function profileWorkouts(p) { return (p && p.workouts) || []; }
function newProfile(name) {
  const p = { id: uid(), display_name: name, age: null, gender: 'pria', height_cm: null,
    weight_kg: null, target_weight_kg: null, activity_level: 'sedang', created_at: new Date().toISOString(),
    foods: [], weights: [], workouts: [], presets: PRESETS.map((x) => ({ ...x })) };
  store.profiles.push(p); store.activeProfileId = p.id; saveStore(); return p;
}
// Preset cepat per profil. Profil lama (sebelum fitur edit preset) belum
// punya field presets — isi dengan 10 preset bawaan saat pertama dibuka.
function profilePresets(p) {
  if (!p) return [];
  if (!Array.isArray(p.presets)) { p.presets = PRESETS.map((x) => ({ ...x })); saveStore(); }
  return p.presets;
}
function deleteProfile(id) {
  store.profiles = store.profiles.filter((p) => p.id !== id);
  if (store.activeProfileId === id) store.activeProfileId = store.profiles.length ? store.profiles[0].id : null;
  saveStore();
}

// ---------- Konstanta ----------
const ACTIVITY = { sedentari: 1.2, ringan: 1.375, sedang: 1.55, aktif: 1.725, sangat_aktif: 1.9 };
const ACTIVITY_LABEL = { sedentari: 'Sedentari', ringan: 'Ringan', sedang: 'Sedang', aktif: 'Aktif', sangat_aktif: 'Sangat aktif' };
const MEAL_LABEL = { sarapan: 'Sarapan', makan_siang: 'Makan siang', makan_malam: 'Makan malam', camilan: 'Camilan' };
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
let profile = null; // profil aktif (referensi ke objek di store.profiles)

// ---------- Helper DOM ----------
const $ = (id) => document.getElementById(id);

// ---------- Tanggal realtime (WIB) ----------
// todayStr() HARUS tanggal WIB, bukan UTC: new Date().toISOString()
// adalah UTC, jadi di dini hari WIB (00:00–06:59) tanggalnya masih
// hari kemarin. Intl 'en-CA' menghasilkan format YYYY-MM-DD.
const WIB_TZ = 'Asia/Jakarta';
function todayStr() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: WIB_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch (e) {
    // Fallback: geser UTC +7 jam secara manual.
    return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
}
const currentMonthStr = () => todayStr().slice(0, 7);
// Tanggal WIB n hari lalu (untuk grafik 7 hari) — hitung dari tanggal
// WIB, bukan dari Date lokal/UTC, supaya tidak meleset di dini hari.
function wibDaysAgo(n) {
  const [y, m, d] = todayStr().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  dt.setUTCDate(dt.getUTCDate() - n);
  return dt.toISOString().slice(0, 10);
}
const FUTURE_DATE_MSG = 'Tanggal tidak boleh di masa depan — pilih hari ini atau sebelumnya.';
const FUTURE_MONTH_MSG = 'Bulan tidak boleh di masa depan — pilih bulan berjalan atau sebelumnya.';
// Perbandingan string YYYY-MM-DD / YYYY-MM valid secara leksikografis.
const isFutureDate = (iso) => typeof iso === 'string' && iso.length >= 10 && iso > todayStr();
const isFutureMonth = (ym) => typeof ym === 'string' && ym.length >= 7 && ym > currentMonthStr();
// Pasang batas max = hari ini (WIB) ke semua input tanggal dan bulan
// berjalan ke monthPicker. Dipanggil saat init DAN setiap kali tab/view
// dibuka, supaya kalau aplikasi dibiarkan terbuka melewati tengah malam,
// batasnya ikut berubah ke hari baru (realtime).
function applyDateLimits() {
  const today = todayStr();
  ['foodDate', 'weightDate', 'workoutDate'].forEach((id) => { const el = $(id); if (el) el.max = today; });
  const mp = $('monthPicker');
  if (mp) mp.max = currentMonthStr();
}
// Validasi satu input tanggal: bila di masa depan, kembalikan ke hari
// ini + tampilkan pesan MERAH. Mengembalikan true bila tanggal boleh dipakai.
function validateDateInput(el, errEl) {
  if (!el || !el.value) return true;
  if (isFutureDate(el.value)) {
    el.value = todayStr();
    if (errEl) showError(errEl, FUTURE_DATE_MSG);
    else toast(FUTURE_DATE_MSG);
    return false;
  }
  if (errEl) hideError(errEl);
  return true;
}
const fmt = (n, d = 0) => Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtDate = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const slug = (s) => String(s || 'profil').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'profil';
let toastTimer = null;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 3000);
}
function showError(el, msg) { el.textContent = msg; el.classList.remove('hidden'); }
function hideError(el) { el.classList.add('hidden'); el.textContent = ''; }
function showView(name) {
  ['profileView', 'onboardingView', 'appView'].forEach((id) => $(id).classList.toggle('hidden', id !== name));
  $('switchProfileBtn').classList.toggle('hidden', name === 'profileView');
  document.body.classList.toggle('is-auth', name === 'profileView');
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


// ---------- Profil: pilih / buat / ganti / hapus (tanpa login) ----------
function renderProfileList() {
  const list = $('profileList');
  if (!store.profiles.length) {
    list.innerHTML = '<p class="muted">Belum ada profil di perangkat ini. Buat profil pertamamu di bawah.</p>';
    return;
  }
  list.innerHTML = store.profiles.map((p) => {
    const t = (p.height_cm && p.weight_kg) ? calcTargets(p) : null;
    return `<div class="list-item profile-item"><div><strong>${escapeHtml(p.display_name)}</strong>
      <small>${t ? `Target ${fmt(t.targetCal)} kkal/hari · ${fmt(p.weight_kg, 1)} kg → ${fmt(p.target_weight_kg, 1)} kg` : 'Profil belum lengkap — lengkapi data bulkingmu.'}</small></div>
      <div class="row" style="gap:6px"><button class="btn primary btn-sm" type="button" data-open-profile="${p.id}">Buka</button>
      <button class="icon-btn" type="button" data-del-profile="${p.id}" title="Hapus profil">🗑️</button></div></div>`;
  }).join('');
  list.querySelectorAll('[data-open-profile]').forEach((b) => b.addEventListener('click', () => openProfile(b.dataset.openProfile)));
  list.querySelectorAll('[data-del-profile]').forEach((b) => b.addEventListener('click', () => {
    const p = store.profiles.find((x) => x.id === b.dataset.delProfile);
    if (!p) return;
    if (!window.confirm(`Hapus profil "${p.display_name}" beserta SEMUA datanya (makanan, berat, latihan) dari perangkat ini?`)) return;
    deleteProfile(p.id);
    if (profile && profile.id === p.id) profile = null;
    renderProfileList(); renderProfileSwitchList();
    toast(`Profil "${p.display_name}" dihapus.`);
  }));
}
function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function openProfile(id) {
  const p = store.profiles.find((x) => x.id === id);
  if (!p) return;
  store.activeProfileId = id; saveStore(); profile = p;
  if (!p.height_cm || !p.weight_kg) { $('displayName').value = p.display_name || ''; showView('onboardingView'); return; }
  enterApp();
}
function createProfile(e) {
  e.preventDefault();
  const name = $('newProfileName').value.trim();
  if (!name) return showError($('profilePickerError'), 'Nama profil wajib diisi.');
  if (name.length > 50) return showError($('profilePickerError'), 'Nama profil maksimal 50 karakter.');
  hideError($('profilePickerError'));
  const p = newProfile(name);
  profile = p; $('newProfileName').value = '';
  // Kosongkan form onboarding (jangan sampai nilai profil sebelumnya menempel).
  $('displayName').value = p.display_name;
  ['age', 'heightCm', 'weightKg', 'targetWeightKg'].forEach((id) => { $(id).value = ''; });
  $('gender').value = 'pria'; $('activityLevel').value = 'sedang';
  hideError($('profileError'));
  showView('onboardingView');
  toast(`Profil "${p.display_name}" dibuat. Lengkapi datamu.`);
}
function switchProfile() { profile = null; renderProfileList(); showView('profileView'); }

// ---------- Profil / onboarding ----------
function saveProfile(e) {
  e.preventDefault();
  if (!profile) return showError($('profileError'), 'Tidak ada profil aktif. Pilih atau buat profil dulu.');
  const payload = {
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
  Object.assign(profile, payload);
  // Catat berat awal sebagai entri hari ini (ganti bila tanggal sama sudah ada).
  const today = todayStr();
  const ex = profile.weights.find((w) => w.date === today);
  if (ex) ex.weight_kg = payload.weight_kg; else profile.weights.push({ id: uid(), date: today, weight_kg: payload.weight_kg });
  saveStore();
  toast('Profil tersimpan.');
  enterApp();
}
function enterApp() {
  showView('appView');
  $('helloName').textContent = profile.display_name || '—';
  $('displayName').value = profile.display_name || '';
  $('age').value = profile.age || '';
  $('gender').value = profile.gender || 'pria';
  $('heightCm').value = profile.height_cm || '';
  $('weightKg').value = profile.weight_kg || '';
  $('targetWeightKg').value = profile.target_weight_kg || '';
  $('activityLevel').value = profile.activity_level || 'sedang';
  renderProfileSummary(); renderProfileSwitchList();
  refreshAll();
}

// ---------- Tabs ----------
function switchTab(name) {
  applyDateLimits();
  document.querySelectorAll('.bottom-nav .tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  document.querySelectorAll('.tabpane').forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${name}`));
  if (name === 'dashboard') refreshDashboard();
  if (name === 'food') refreshFood();
  if (name === 'weight') refreshWeight();
  if (name === 'workout') refreshWorkouts();
  if (name === 'profile') { renderProfileSummary(); renderProfileSwitchList(); }
}

// ---------- Data (localStorage) ----------
function fetchFood(date) { return profileFoods(profile).filter((r) => r.date === date); }
function fetchFoodRange(from, to) { return profileFoods(profile).filter((r) => r.date >= from && r.date <= to); }
function fetchWeights() { return [...profileWeights(profile)].sort((a, b) => String(a.date).localeCompare(String(b.date))); }
function latestWeight() { const rows = fetchWeights(); return rows.length ? rows[rows.length - 1] : null; }
function fetchWorkouts() { return [...profileWorkouts(profile)].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 60); }
function sumMacros(rows) {
  return rows.reduce((a, r) => ({
    calories: a.calories + Number(r.calories || 0),
    protein: a.protein + Number(r.protein_g || 0),
    carbs: a.carbs + Number(r.carbs_g || 0),
    fat: a.fat + Number(r.fat_g || 0),
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
}

// ---------- Dashboard ----------
function macroBar(el, label, eaten, target, unit, kind) {
  const pct = target > 0 ? Math.min(100, Math.round((eaten / target) * 100)) : 0;
  el.innerHTML = `<div class="macro-head"><span>${label}</span><strong>${fmt(eaten, unit === 'g' ? 1 : 0)} / ${fmt(target, unit === 'g' ? 1 : 0)} ${unit} · ${pct}%</strong></div>
    <div class="bar ${kind || ''}"><span style="width:${pct}%"></span></div>`;
}
function refreshDashboard() {
  if (!profile) return;
  const t = calcTargets(profile);
  // Pill header: hanya "Target X kkal" (rincian makro ada di bar di bawah).
  $('targetLine').textContent = `${fmt(t.targetCal)} kkal`;
  const rows = fetchFood(todayStr());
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
  const lw = latestWeight();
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
  for (let i = 6; i >= 0; i--) { days.push(wibDaysAgo(i)); }
  const all = fetchFoodRange(days[0], days[6]);
  const byDay = {};
  all.forEach((r) => { byDay[r.date] = (byDay[r.date] || 0) + Number(r.calories || 0); });
  $('weekBars').innerHTML = days.map((d) => {
    const v = byDay[d] || 0;
    const met = v >= t.targetCal;
    const h = Math.min(100, Math.round((v / t.targetCal) * 100));
    const label = new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { weekday: 'short' });
    return `<div class="week-bar"><span class="val${met ? ' met' : ' low'}">${fmt(v)}</span><div class="bar-area"><div class="col${met ? '' : ' low'}" style="height:${Math.max(4, h)}%"></div></div><span class="day">${label}</span></div>`;
  }).join('');
}


// ---------- Makan ----------
function renderPresets() {
  const presets = profilePresets(profile);
  $('presetList').innerHTML = presets.map((p, i) =>
    `<span class="chip-wrap"><button class="chip" type="button" data-preset="${i}">${escapeHtml(p.name)} · ${fmt(p.calories)} kkal</button><button class="chip-del" type="button" data-del-preset="${i}" title="Hapus preset ${escapeHtml(p.name)}" aria-label="Hapus preset ${escapeHtml(p.name)}">✕</button></span>`).join('');
  $('presetList').querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    const p = profilePresets(profile)[Number(b.dataset.preset)];
    if (!p) return;
    addFood({ ...p, meal_type: $('foodMeal').value, date: $('foodDate').value || todayStr() });
  }));
  $('presetList').querySelectorAll('[data-del-preset]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const presets2 = profilePresets(profile);
    const removed = presets2.splice(Number(b.dataset.delPreset), 1)[0];
    saveStore(); renderPresets();
    toast(removed ? `Preset "${removed.name}" dihapus.` : 'Preset dihapus.');
  }));
}
function addPreset(e) {
  e.preventDefault();
  if (!profile) return;
  const name = $('presetName').value.trim();
  const calories = Number($('presetCalories').value);
  const protein = Number($('presetProtein').value) || 0;
  const carbs = Number($('presetCarbs').value) || 0;
  const fat = Number($('presetFat').value) || 0;
  if (!name) return toast('Nama preset wajib diisi.');
  if (!Number.isFinite(calories) || calories < 0) return toast('Kalori preset harus diisi angka ≥ 0.');
  profilePresets(profile).push({ name, calories, protein, carbs, fat });
  saveStore(); renderPresets();
  e.target.reset();
  $('presetProtein').value = '0'; $('presetCarbs').value = '0'; $('presetFat').value = '0';
  toast(`Preset "${name}" ditambahkan.`);
}
function resetPresets() {
  if (!profile) return;
  profile.presets = PRESETS.map((x) => ({ ...x }));
  saveStore(); renderPresets();
  toast('Preset bawaan dikembalikan.');
}
function addFood(item) {
  // Tanggal masa depan tidak boleh tersimpan (mis. diketik manual).
  if (isFutureDate(item.date)) {
    const fd = $('foodDate'); if (fd) fd.value = todayStr();
    showError($('foodError'), FUTURE_DATE_MSG);
    return false;
  }
  hideError($('foodError'));
  profile.foods.push({ id: uid(), date: item.date, meal_type: item.meal_type, food_name: item.name,
    calories: Number(item.calories) || 0, protein_g: Number(item.protein) || 0, carbs_g: Number(item.carbs) || 0, fat_g: Number(item.fat) || 0 });
  saveStore();
  toast(`${item.name} ditambahkan.`);
  refreshFood();
  return true;
}
function refreshFood() {
  // Preset dirender ulang di sini (bukan hanya saat init, karena saat init
  // profil aktif masih null) supaya chip selalu mengikuti profil aktif.
  renderPresets();
  applyDateLimits();
  let date = $('foodDate').value || todayStr();
  // Bila tanggal yang tersisa (mis. diketik manual / aplikasi dibiarkan
  // terbuka melewati tengah malam) sudah lewat hari ini, kembalikan ke
  // hari ini dan beri tahu dengan pesan merah.
  if (isFutureDate(date)) { date = todayStr(); showError($('foodError'), FUTURE_DATE_MSG); }
  $('foodDate').value = date;
  $('foodDateLabel').textContent = fmtDate(date);
  const rows = fetchFood(date);
  const s = sumMacros(rows);
  $('foodList').innerHTML = rows.length ? rows.map((r) => `
    <div class="list-item"><div><strong>${escapeHtml(r.food_name)}</strong>
      <small>${MEAL_LABEL[r.meal_type] || r.meal_type} · ${fmt(r.calories)} kkal · P ${fmt(r.protein_g, 1)} g · K ${fmt(r.carbs_g, 1)} g · L ${fmt(r.fat_g, 1)} g</small></div>
      <button class="icon-btn" type="button" data-del-food="${r.id}" title="Hapus">🗑️</button></div>`).join('')
    + `<div class="list-item"><strong>Total hari ini</strong><strong>${fmt(s.calories)} kkal · P ${fmt(s.protein, 1)} g</strong></div>`
    : '<p class="muted">Belum ada makanan di tanggal ini.</p>';
  $('foodList').querySelectorAll('[data-del-food]').forEach((b) => b.addEventListener('click', () => {
    profile.foods = profile.foods.filter((r) => r.id !== b.dataset.delFood); saveStore(); refreshFood();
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
  const amber = (cs.getPropertyValue('--fat') || '#e8b93e').trim();
  const surface = (cs.getPropertyValue('--surface') || '#ffffff').trim();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = dimColor;
  ctx.font = '12px system-ui';
  if (rows.length < 2) { ctx.fillText('Butuh minimal 2 catatan berat untuk menggambar grafik.', 16, H / 2); return; }
  const vals = rows.map((r) => Number(r.weight_kg));
  const target = profile && Number(profile.target_weight_kg) ? Number(profile.target_weight_kg) : null;
  let min = Math.min(...vals) - 1, max = Math.max(...vals) + 1;
  if (target !== null) { min = Math.min(min, target - 0.5); max = Math.max(max, target + 0.5); }
  const L = 46, R = 16, T = 16, B = 26; // padding area plot
  const px = (i) => L + (i * (W - L - R)) / (rows.length - 1);
  const py = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const pts = rows.map((r, i) => [px(i), py(Number(r.weight_kg))]);
  // Grid + label sumbu Y (atas/tengah/bawah).
  ctx.strokeStyle = borderColor; ctx.lineWidth = 1; ctx.beginPath();
  for (let g = 0; g <= 4; g++) { const y = T + g * ((H - T - B) / 4); ctx.moveTo(L, y); ctx.lineTo(W - R, y); }
  ctx.stroke();
  ctx.fillStyle = dimColor; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(fmt(max, 1) + ' kg', 4, T + 2);
  ctx.fillText(fmt((max + min) / 2, 1) + ' kg', 4, T + (H - T - B) / 2);
  ctx.fillText(fmt(min, 1) + ' kg', 4, H - B - 2);
  // Garis target (putus-putus, kuning) + labelnya.
  if (target !== null) {
    const y = py(target);
    ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = amber; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(W - R, y); ctx.stroke(); ctx.restore();
    ctx.fillStyle = amber; ctx.textAlign = 'right';
    ctx.fillText('Target ' + fmt(target, 1) + ' kg', W - R, Math.max(10, y - 10));
    ctx.textAlign = 'left';
  }
  // Isi area di bawah kurva (aksen, transparan).
  const hex = accentBright.replace('#', '');
  const rgba = (a) => `rgba(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)}, ${a})`;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  smoothPath(ctx, pts);
  ctx.lineTo(pts[pts.length - 1][0], H - B);
  ctx.lineTo(pts[0][0], H - B);
  ctx.closePath();
  ctx.fillStyle = rgba(0.14); ctx.fill();
  // Kurva halus (Catmull-Rom -> Bezier) + titik berbingkai.
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); smoothPath(ctx, pts);
  ctx.strokeStyle = accentBright; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  pts.forEach(([x, y]) => {
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = accent; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = surface; ctx.stroke();
  });
  // Label tanggal: awal, tengah, akhir — rapi di bawah sumbu. Label tepi
  // diratakan ke dalam (kiri/kanan) supaya tidak terpotong tepi canvas.
  ctx.fillStyle = dimColor; ctx.textBaseline = 'top';
  const xi = [...new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1])];
  xi.forEach((i) => {
    ctx.textAlign = i === 0 ? 'left' : (i === rows.length - 1 ? 'right' : 'center');
    ctx.fillText(fmtDate(rows[i].date), i === 0 ? L : (i === rows.length - 1 ? W - R : px(i)), H - 18);
  });
  ctx.textAlign = 'left';
}
// Kurva halus melewati semua titik (Catmull-Rom): path sudah di-moveTo titik pertama.
function smoothPath(ctx, pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p2[0], p2[1]);
  }
}
function refreshWeight() {
  applyDateLimits();
  if (isFutureDate($('weightDate').value)) $('weightDate').value = todayStr();
  $('weightDate').value = $('weightDate').value || todayStr();
  const rows = fetchWeights();
  drawWeightChart(rows);
  const desc = [...rows].reverse();
  $('weightList').innerHTML = desc.length ? desc.map((r, i) => {
    const prev = desc[i + 1];
    const diff = prev ? Number(r.weight_kg) - Number(prev.weight_kg) : null;
    return `<div class="list-item"><div><strong>${fmt(r.weight_kg, 1)} kg</strong>
      <small>${fmtDate(r.date)}${diff === null ? '' : ` · ${diff > 0 ? '+' : ''}${fmt(diff, 1)} kg dari catatan sebelumnya`}</small></div>
      <button class="icon-btn" type="button" data-del-weight="${r.id}" title="Hapus">🗑️</button></div>`;
  }).join('') : '<p class="muted">Belum ada catatan berat.</p>';
  $('weightList').querySelectorAll('[data-del-weight]').forEach((b) => b.addEventListener('click', () => {
    profile.weights = profile.weights.filter((r) => r.id !== b.dataset.delWeight); saveStore(); refreshWeight(); refreshDashboard();
  }));
}


// ---------- Latihan ----------
function refreshWorkouts() {
  applyDateLimits();
  if (isFutureDate($('workoutDate').value)) $('workoutDate').value = todayStr();
  $('workoutDate').value = $('workoutDate').value || todayStr();
  const rows = fetchWorkouts();
  $('workoutList').innerHTML = rows.length ? rows.map((r) => `
    <div class="list-item"><div><strong>${escapeHtml(r.exercise)}</strong>
      <small>${fmtDate(r.date)} · ${r.sets} set × ${r.reps} repetisi · ${fmt(r.weight_kg, 1)} kg</small></div>
      <button class="icon-btn" type="button" data-del-workout="${r.id}" title="Hapus">🗑️</button></div>`).join('')
    : '<p class="muted">Belum ada latihan tercatat.</p>';
  $('workoutList').querySelectorAll('[data-del-workout]').forEach((b) => b.addEventListener('click', () => {
    profile.workouts = profile.workouts.filter((r) => r.id !== b.dataset.delWorkout); saveStore(); refreshWorkouts();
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
    <div class="mini-box"><span>Makro harian</span><strong>P ${fmt(t.protein, 1)} · K ${fmt(t.carbs, 1)} · L ${fmt(t.fat, 1)} g</strong></div>
  </div><dl class="kv">
    <dt>Nama</dt><dd>${escapeHtml(profile.display_name || '—')}</dd>
    <dt>Umur / Jenis kelamin</dt><dd>${profile.age || '—'} th · ${profile.gender === 'wanita' ? 'Wanita' : 'Pria'}</dd>
    <dt>Tinggi / Berat</dt><dd>${fmt(profile.height_cm, 1)} cm · ${fmt(profile.weight_kg, 1)} kg</dd>
    <dt>Berat target</dt><dd>${fmt(profile.target_weight_kg, 1)} kg</dd>
    <dt>Aktivitas</dt><dd>${ACTIVITY_LABEL[profile.activity_level] || '—'}</dd>
    <dt>BMI</dt><dd>${fmt(bmi, 1)} · ${cat.label}</dd>
    <dt>Berat ideal</dt><dd>${fmt(range.min, 1)}–${fmt(range.max, 1)} kg</dd>
  </dl>`;
}


function renderProfileSwitchList() {
  const el = $('profileSwitchList');
  if (!el) return;
  el.innerHTML = store.profiles.map((p) => `
    <div class="list-item profile-item"><div><strong>${escapeHtml(p.display_name)}</strong>
      <small>${p.id === (profile && profile.id) ? 'Profil aktif' : 'Ketuk untuk beralih'}</small></div>
      <div class="row" style="gap:6px">${p.id === (profile && profile.id) ? '' : `<button class="btn secondary btn-sm" type="button" data-switch-profile="${p.id}">Buka</button>`}
      <button class="icon-btn" type="button" data-del-profile2="${p.id}" title="Hapus profil">🗑️</button></div></div>`).join('')
    || '<p class="muted">Belum ada profil.</p>';
  el.querySelectorAll('[data-switch-profile]').forEach((b) => b.addEventListener('click', () => openProfile(b.dataset.switchProfile)));
  el.querySelectorAll('[data-del-profile2]').forEach((b) => b.addEventListener('click', () => {
    const p = store.profiles.find((x) => x.id === b.dataset.delProfile2);
    if (!p) return;
    if (!window.confirm(`Hapus profil "${p.display_name}" beserta SEMUA datanya dari perangkat ini?`)) return;
    const wasActive = profile && profile.id === p.id;
    deleteProfile(p.id);
    if (wasActive) { profile = null; renderProfileList(); showView('profileView'); }
    else renderProfileSwitchList();
  }));
}

function refreshAll() { refreshDashboard(); refreshFood(); refreshWeight(); refreshWorkouts(); }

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
  if (!window.ExcelJS) { const s = $('excelStatus'); s.textContent = 'Library Excel gagal dimuat — periksa koneksi internet lalu muat ulang halaman dan coba lagi.'; s.classList.add('error'); return; }
  $('excelStatus').classList.remove('error');
  $('excelBtn').disabled = true;
  $('excelStatus').textContent = 'Menyiapkan file Excel…';
  try {
    const t = calcTargets(profile);
    const lw = latestWeight();
    const wNow = lw ? Number(lw.weight_kg) : Number(profile.weight_kg);
    const bmi = bmiOf(profile, wNow);
    const cat = bmiCategory(bmi);
    const range = idealWeightRange(profile);
    const foods = [...profileFoods(profile)].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const weights = fetchWeights();
    const exportDate = xlExportDateStr();
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bulking Tracker';
    wb.created = new Date();

    // --- Sheet 1: Ringkasan (2 kolom, kategori BMI berwarna) ---
    const ws1 = wb.addWorksheet('Ringkasan');
    xlAddTitle(ws1, 'Bulking Tracker — Ringkasan', `Profil: ${profile.display_name} · Diekspor: ${exportDate}`, 2);
    const h1 = 4;
    ws1.getRow(h1).values = ['Item', 'Nilai'];
    xlStyleHeader(ws1, h1, 2);
    const summaryRows = [
      ['Nama tampilan', profile.display_name || '—'],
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
    xlAddTitle(ws2, 'Bulking Tracker — Log Makanan', `Profil: ${profile.display_name} · Diekspor: ${exportDate}`, 7);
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
    xlAddTitle(ws3, 'Bulking Tracker — Ringkasan Harian', `Profil: ${profile.display_name} · Diekspor: ${exportDate} · Target: ${fmt(t.targetCal)} kkal/hari`, 7);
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
    xlAddTitle(ws4, 'Bulking Tracker — Berat Badan', `Profil: ${profile.display_name} · Diekspor: ${exportDate} · Target: ${fmt(profile.target_weight_kg, 1)} kg`, 3);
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
    a.download = `bulking-tracker-${slug(profile.display_name)}-${todayStr()}.xlsx`;
    a.click();
    URL.revokeObjectURL(a.href);
    $('excelStatus').classList.remove('error');
    $('excelStatus').textContent = `File Excel berhasil diunduh (${foods.length} makanan, ${weights.length} catatan berat, ${days.length} hari).`;
    toast('File Excel berhasil diunduh.');
  } catch (e) {
    console.error(e);
    const s = $('excelStatus'); s.textContent = 'Gagal membuat Excel: ' + (e.message || 'coba lagi.'); s.classList.add('error');
  } finally { $('excelBtn').disabled = false; }
}

// ---------- Laporan Bulanan (.xlsx) ----------
// 4 sheet: Ringkasan Bulan, Ringkasan Harian (semua tanggal 1..N),
// Log Makanan bulan itu, Berat Badan bulan itu. Styling sama dengan
// export lengkap: header oranye teks putih tebal, zebra, baris total /
// rata-rata tebal, freeze pane, autofilter, format angka, warna kategori
// BMI dan warna % target (hijau >=100%, kuning 80–99%, merah <80%).
async function exportMonthlyExcel() {
  // Validasi bulan DULU, sebelum cek ExcelJS — supaya bulan masa depan
  // selalu ditolak dengan pesan merah, walau CDN Excel sedang mati.
  const monthStr = $('monthPicker').value || currentMonthStr();
  if (isFutureMonth(monthStr)) {
    $('monthPicker').value = currentMonthStr();
    const s = $('monthlyStatus');
    s.textContent = FUTURE_MONTH_MSG;
    s.classList.add('error');
    return;
  }
  if (!window.ExcelJS) { const s = $('monthlyStatus'); s.textContent = 'Library Excel gagal dimuat — periksa koneksi internet lalu muat ulang halaman dan coba lagi.'; s.classList.add('error'); return; }
  $('monthlyStatus').classList.remove('error');
  const [year, month] = monthStr.split('-').map(Number);
  $('monthlyBtn').disabled = true;
  $('monthlyStatus').textContent = `Menyiapkan laporan ${MONTHS_ID[month - 1]} ${year}…`;
  try {
    const t = calcTargets(profile);
    const foods = [...profileFoods(profile)].sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const weights = fetchWeights();
    const rep = buildMonthlyReportData(profile, t, foods, weights, year, month);
    const exportDate = xlExportDateStr();
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bulking Tracker';
    wb.created = new Date();
    const pctFill = (pct) => (pct >= 100 ? XL.green : pct >= 80 ? XL.amber : XL.red);
    const bmiFill = (label) => (label === 'Kurus' ? XL.blue : label === 'Ideal' ? XL.green : label === 'Gemuk' ? XL.amber : XL.red);

    // --- Sheet 1: Ringkasan Bulan ---
    const ws1 = wb.addWorksheet('Ringkasan Bulan');
    xlAddTitle(ws1, 'Bulking Tracker — Laporan Bulanan', `Profil: ${profile.display_name} · Bulan: ${rep.monthLabel} · Diekspor: ${exportDate}`, 2);
    const h1 = 4;
    ws1.getRow(h1).values = ['Item', 'Nilai'];
    xlStyleHeader(ws1, h1, 2);
    const coverRows = [
      ['Nama tampilan', profile.display_name || '—'],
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
    xlAddTitle(ws2, `Bulking Tracker — Ringkasan Harian ${rep.monthLabel}`, `Profil: ${profile.display_name} · Diekspor: ${exportDate} · Target: ${fmt(t.targetCal)} kkal/hari`, 8);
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
    xlAddTitle(ws3, `Bulking Tracker — Log Makanan ${rep.monthLabel}`, `Profil: ${profile.display_name} · Diekspor: ${exportDate}`, 7);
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
    xlAddTitle(ws4, `Bulking Tracker — Berat Badan ${rep.monthLabel}`, `Profil: ${profile.display_name} · Diekspor: ${exportDate} · Target: ${fmt(profile.target_weight_kg, 1)} kg`, 5);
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
    $('monthlyStatus').classList.remove('error');
    $('monthlyStatus').textContent = `Laporan ${rep.monthLabel} berhasil diunduh (${rep.totalDaysRecorded} hari tercatat, ${rep.daysTargetHit} hari mencapai target, perubahan berat ${rep.weightChange > 0 ? '+' : ''}${fmt(rep.weightChange, 1)} kg).`;
    toast('Laporan bulanan berhasil diunduh.');
  } catch (e) {
    console.error(e);
    const s = $('monthlyStatus'); s.textContent = 'Gagal membuat laporan bulanan: ' + (e.message || 'coba lagi.'); s.classList.add('error');
  } finally { $('monthlyBtn').disabled = false; }
}


// ---------- Cadangan JSON (pindah HP) ----------
function exportBackup() {
  try {
    const blob = new Blob([JSON.stringify({ app: 'bulking-tracker', version: 1, exportedAt: new Date().toISOString(), store }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bulking-tracker-cadangan-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    const s = $('backupStatus'); s.classList.remove('error'); s.textContent = `Cadangan berhasil diunduh (${store.profiles.length} profil). Simpan file ini baik-baik.`;
    toast('Cadangan berhasil diunduh.');
  } catch (e) { const s = $('backupStatus'); s.textContent = 'Gagal membuat cadangan: ' + (e.message || 'coba lagi.'); s.classList.add('error'); }
}
function importBackup(file) {
  const s = $('backupStatus');
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      const incoming = data && data.store ? data.store : data;
      if (!incoming || !Array.isArray(incoming.profiles)) throw new Error('File bukan cadangan Bulking Tracker yang valid.');
      let added = 0, replaced = 0;
      incoming.profiles.forEach((p) => {
        if (!p || !p.id || !p.display_name) return;
        p.foods = Array.isArray(p.foods) ? p.foods : [];
        p.weights = Array.isArray(p.weights) ? p.weights : [];
        p.workouts = Array.isArray(p.workouts) ? p.workouts : [];
        const i = store.profiles.findIndex((x) => x.id === p.id);
        if (i >= 0) { store.profiles[i] = p; replaced++; } else { store.profiles.push(p); added++; }
      });
      if (incoming.activeProfileId && store.profiles.some((p) => p.id === incoming.activeProfileId)) store.activeProfileId = incoming.activeProfileId;
      if (!store.activeProfileId && store.profiles.length) store.activeProfileId = store.profiles[0].id;
      saveStore();
      profile = activeProfile();
      s.classList.remove('error'); s.textContent = `Cadangan dipulihkan: ${added} profil baru, ${replaced} profil diperbarui.`;
      toast('Cadangan berhasil dipulihkan.');
      renderProfileSwitchList();
      if (profile) enterApp(); else { renderProfileList(); showView('profileView'); }
    } catch (e) { s.textContent = 'Gagal memulihkan cadangan: ' + (e.message || 'file tidak valid.'); s.classList.add('error'); }
  };
  reader.onerror = () => { s.textContent = 'Gagal membaca file cadangan.'; s.classList.add('error'); };
  reader.readAsText(file);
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
function on(id, evt, fn) {
  try { const el = $(id); if (el) el.addEventListener(evt, fn); }
  catch (e) { console.error(`Listener ${id} gagal:`, e); }
}
function attachCoreListeners() {
  document.querySelectorAll('[data-tab]').forEach((b) => {
    try { b.addEventListener('click', () => switchTab(b.dataset.tab)); }
    catch (e) { console.error('Listener data-tab gagal:', e); }
  });
  on('createProfileForm', 'submit', createProfile);
  on('switchProfileBtn', 'click', switchProfile);
  on('profileForm', 'submit', saveProfile);
  on('editProfileBtn', 'click', () => { $('displayName').value = profile.display_name || ''; showView('onboardingView'); });
  on('newProfileBtn', 'click', switchProfile);
  on('excelBtn', 'click', exportExcel);
  on('monthlyBtn', 'click', exportMonthlyExcel);
  on('backupBtn', 'click', exportBackup);
  on('restoreBtn', 'click', () => $('restoreFile').click());
  on('presetForm', 'submit', addPreset);
  on('resetPresetsBtn', 'click', resetPresets);
  on('restoreFile', 'change', (e) => { const f = e.target.files && e.target.files[0]; if (f) importBackup(f); e.target.value = ''; });
  on('foodDate', 'change', () => { validateDateInput($('foodDate'), $('foodError')); refreshFood(); });
  on('weightDate', 'change', () => { validateDateInput($('weightDate'), $('weightError')); refreshWeight(); });
  on('workoutDate', 'change', () => { validateDateInput($('workoutDate'), $('workoutError')); refreshWorkouts(); });
  on('monthPicker', 'change', () => {
    if (isFutureMonth($('monthPicker').value)) {
      $('monthPicker').value = currentMonthStr();
      const s = $('monthlyStatus');
      s.textContent = FUTURE_MONTH_MSG;
      s.classList.add('error');
    } else { const s = $('monthlyStatus'); s.classList.remove('error'); s.textContent = ''; }
  });
  on('foodForm', 'submit', (e) => {
    e.preventDefault();
    // novalidate: cek required di JS supaya pesan merah kita yang tampil
    // (validasi native browser akan memblokir submit sebelum handler jalan,
    // sehingga pesan "tanggal masa depan" tidak pernah terlihat).
    const foodName = $('foodName').value.trim();
    if (!foodName) { showError($('foodError'), 'Nama makanan wajib diisi.'); return; }
    if (!validateDateInput($('foodDate'), $('foodError'))) return;
    const ok = addFood({
      name: foodName, meal_type: $('foodMeal').value, date: $('foodDate').value || todayStr(),
      calories: Number($('foodCalories').value), protein: Number($('foodProtein').value),
      carbs: Number($('foodCarbs').value), fat: Number($('foodFat').value),
    });
    if (!ok) return;
    e.target.reset(); $('foodDate').value = $('foodDate').value || todayStr();
  });
  on('weightForm', 'submit', (e) => {
    e.preventDefault();
    if (!validateDateInput($('weightDate'), $('weightError'))) return;
    const d = $('weightDate').value, w = Number($('weightInput').value);
    if (!d || !w) { toast('Isi tanggal dan berat dulu.'); return; }
    hideError($('weightError'));
    const ex = profile.weights.find((r) => r.date === d);
    if (ex) ex.weight_kg = w; else profile.weights.push({ id: uid(), date: d, weight_kg: w });
    saveStore();
    toast('Berat tersimpan.');
    refreshWeight(); refreshDashboard();
  });
  on('workoutForm', 'submit', (e) => {
    e.preventDefault();
    const exercise = $('workoutExercise').value.trim();
    if (!exercise) { showError($('workoutError'), 'Nama latihan wajib diisi.'); return; }
    if (!validateDateInput($('workoutDate'), $('workoutError'))) return;
    hideError($('workoutError'));
    profile.workouts.push({ id: uid(), date: $('workoutDate').value, exercise,
      sets: Number($('workoutSets').value), reps: Number($('workoutReps').value), weight_kg: Number($('workoutWeight').value) });
    saveStore();
    toast('Latihan ditambahkan.');
    e.target.reset(); $('workoutDate').value = todayStr();
    refreshWorkouts();
  });
}
function init() {
  // iOS Safari: kontrol tanggal/bulan native dirender content-box
  // (padding+border ditambahkan di atas width/height), sehingga input
  // meluber ~30px ke kanan dan ~22px lebih tinggi dari input lain.
  // Tandai <body> supaya CSS bisa mengompensasi hanya di iOS — engine
  // lain sudah border-box dan tidak boleh tersentuh.
  try {
    if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) document.body.classList.add('is-ios');
  } catch (e) { /* abaikan */ }
  try { initTheme(); } catch (e) { console.error('initTheme gagal:', e); }
  try { attachCoreListeners(); } catch (e) { console.error('attachCoreListeners gagal:', e); }
  try {
    renderPresets();
    applyDateLimits();
    $('foodDate').value = todayStr();
    $('weightDate').value = todayStr();
    $('workoutDate').value = todayStr();
    $('monthPicker').value = currentMonthStr();
  } catch (e) { console.error('Preset/tanggal gagal:', e); }
  // Realtime: batas tanggal ikut berubah bila aplikasi dibiarkan terbuka
  // melewati tengah malam, dan saat kembali ke tab/jendela ini.
  try {
    setInterval(applyDateLimits, 60000);
    window.addEventListener('focus', applyDateLimits);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) applyDateLimits(); });
  } catch (e) { console.error('Batas tanggal realtime gagal:', e); }
  // Tanpa login: langsung ke pemilih profil, atau ke profil aktif bila sudah ada.
  try {
    profile = activeProfile();
    if (profile && profile.height_cm && profile.weight_kg) enterApp();
    else if (profile) { $('displayName').value = profile.display_name || ''; showView('onboardingView'); }
    else { renderProfileList(); showView('profileView'); }
  } catch (e) { console.error('init gagal:', e); renderProfileList(); showView('profileView'); }
}
init();
