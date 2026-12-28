/**
 * ============================================================================
 * js/app.js — HiaceTrans v2.0 (Customer PWA + AI Asisten + Hidden Admin)
 * ============================================================================
 */
(function () {
  const CFG = window.HIACETRANS_CONFIG || {};
  const API = window.HiaceAPI;

  // ---------- LOCAL DATE HELPERS (ANTI BUG ZONA WAKTU UTC) ----------
  function toIsoLocal(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function todayIso() {
    return toIsoLocal(new Date());
  }

  function addDaysIso(baseIso, offset) {
    const [y, m, d] = baseIso.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, (d || 1) + offset);
    return toIsoLocal(dt);
  }

  function diffDaysInclusive(startIso, endIso) {
    if (!startIso || !endIso) return 1;
    const [sy, sm, sd] = startIso.split('-').map(Number);
    const [ey, em, ed] = endIso.split('-').map(Number);
    const s = new Date(sy, sm - 1, sd);
    const e = new Date(ey, em - 1, ed);
    return Math.max(1, Math.round((e - s) / 86400000) + 1);
  }

  function formatDateId(iso) {
    if (!iso) return '-';
    const [y, m, d] = String(iso).split('-').map(Number);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${d} ${months[(m || 1) - 1]} ${y}`;
  }

  function rp(num) {
    return 'Rp ' + (Number(num) || 0).toLocaleString('id-ID');
  }

  function normalizeWa(num) {
    let clean = String(num || '').replace(/\D/g, '');
    if (clean.startsWith('0')) clean = '62' + clean.slice(1);
    return clean;
  }

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  // ---------- SEED DATA UNTUK MODE DEMO ----------
  const _t0 = todayIso();
  const DEFAULT_STATE = {
    settings: {
      brandName: CFG.APP_NAME || 'HiaceTrans',
      adminWa: CFG.DEFAULT_WA || '6287865505110',
      dpPercent: 30,
      overtimePercent: 10,
      rekeningInfo: 'BCA 1234567890 a.n. HiaceTrans',
      durasiText: 'Batas kembali jam 12.00 siang',
      aiChatLimit: 15,
      notifWaAktif: true,
      fonnteMasked: ''
    },
    units: [
      {
        id: 'U-001',
        nama: 'Toyota Hiace Commuter',
        plat: 'F 7012 AB',
        kapasitas: 14,
        tarifDalam: 1300000,
        tarifAntar: 1500000,
        fasilitas: 'AC Dingin, Audio Bluetooth, Reclining Seat, Bagasi Luas',
        foto: './images/hiace-commuter.jpg',
        kmTerakhir: 42500,
        status: 'Aktif'
      }
    ],
    drivers: [
      { id: 'D-001', nama: 'Atho (Owner & Supir)', wa: '6287865505110', status: 'Siap' }
    ],
    bookings: [],
    services: [],
    logs: [],
    cashflow: [],
    crm: [],
    lockedRanges: []
  };

  const STATUS_STYLES = {
    'Menunggu DP': 'bg-amber-100 text-amber-800 border-amber-200',
    'DP Masuk': 'bg-emerald-100 text-emerald-800 border-emerald-200',
    'Jalan': 'bg-sky-100 text-sky-800 border-sky-200',
    'Selesai': 'bg-slate-200 text-slate-700 border-slate-300',
    'Batal': 'bg-rose-100 text-rose-700 border-rose-200'
  };

  let state = loadState();
  const _now = new Date();
  let ui = {
    mode: 'customer',
    adminTab: 'overview',
    adminPin: sessionStorage.getItem('hiacetrans_admin_pin') || '',
    selectedUnitId: state.units[0]?.id || 'U-001',
    route: 'Dalam Kota',
    calYear: _now.getFullYear(),
    calMonth: _now.getMonth(),
    selectingEnd: false,
    bookingFilter: 'Semua',
    bookingSearch: '',
    aiChatOpen: false,
    aiSessionCount: Number(sessionStorage.getItem(CFG.AI_SESSION_KEY || 'hiacetrans_ai_session_count') || 0),
    aiHistory: [
      { role: 'bot', text: 'Halo! Saya Asisten AI HiaceTrans. Silakan tanya soal kapasitas, tarif Dalam/Antar Kota, overtime, atau tanggal kosong.' }
    ]
  };

  // ---------- STATE & STORAGE ----------
  function loadState() {
    try {
      const raw = localStorage.getItem(CFG.STORAGE_KEY || 'hiacetrans_v2_state');
      if (raw) {
        const parsed = JSON.parse(raw);
        return Object.assign(JSON.parse(JSON.stringify(DEFAULT_STATE)), parsed);
      }
    } catch (e) {}
    return JSON.parse(JSON.stringify(DEFAULT_STATE));
  }

  function saveState() {
    try {
      localStorage.setItem(CFG.STORAGE_KEY || 'hiacetrans_v2_state', JSON.stringify(state));
    } catch (e) {}
  }

  function showToast(msg, type = 'success') {
    const box = document.getElementById('toast-container');
    if (!box) return;
    const color = type === 'error'
      ? 'bg-rose-600 text-white'
      : type === 'info'
      ? 'bg-slate-800 text-white'
      : 'bg-teal-800 text-white';
    const el = document.createElement('div');
    el.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2 fade-slide ${color}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function openModal(htmlContent) {
    document.getElementById('modal-box').innerHTML = htmlContent;
    document.getElementById('modal-overlay').classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
  }

  function closeModal() {
    document.getElementById('modal-overlay').classList.add('hidden');
  }
  window.closeModal = closeModal;

  // ---------- LOCKED DATE CHECK ----------
  function isDateLockedForUnit(isoDate, unitId) {
    if (API.hasLiveBackend() && Array.isArray(state.lockedRanges) && ui.mode === 'customer') {
      const hit = state.lockedRanges.some((r) =>
        r.id_unit === unitId && isoDate >= r.tgl_mulai && isoDate <= r.tgl_selesai
      );
      if (hit) return true;
    }
    return state.bookings.some((b) =>
      b.idUnit === unitId &&
      (b.status === 'DP Masuk' || b.status === 'Jalan') &&
      isoDate >= b.tglMulai &&
      isoDate <= b.tglSelesai
    );
  }

  function hasRangeConflict(startIso, endIso, unitId) {
    if (!startIso || !endIso) return false;
    const [sy, sm, sd] = startIso.split('-').map(Number);
    const [ey, em, ed] = endIso.split('-').map(Number);
    const cur = new Date(sy, sm - 1, sd);
    const end = new Date(ey, em - 1, ed);
    while (cur <= end) {
      if (isDateLockedForUnit(toIsoLocal(cur), unitId)) return true;
      cur.setDate(cur.getDate() + 1);
    }
    return false;
  }

  // ---------- BACKEND SYNC (SWR + LIVE) ----------
  function mapBackendUnit(u) {
    return {
      id: u.id_unit,
      nama: u.nama_mobil,
      plat: u.plat_nomor,
      kapasitas: Number(u.kapasitas) || 14,
      tarifDalam: Number(u.tarif_dalam_kota) || 1300000,
      tarifAntar: Number(u.tarif_antar_kota) || 1500000,
      fasilitas: u.fasilitas || '',
      foto: u.foto_url || './images/hiace-commuter.jpg',
      kmTerakhir: Number(u.km_terakhir) || 0,
      status: u.status || 'Aktif'
    };
  }

  function mapBackendBooking(b) {
    return {
      kode: b.kode_booking,
      idUnit: b.id_unit,
      nama: b.nama_penyewa,
      wa: b.no_wa,
      rute: b.jenis_rute,
      tglMulai: b.tgl_mulai,
      tglSelesai: b.tgl_selesai,
      hari: Number(b.jumlah_hari) || 1,
      jemput: b.titik_jemput,
      tujuan: b.tujuan,
      totalSewa: Number(b.total_sewa) || 0,
      dp: Number(b.nominal_dp) || 0,
      buktiDpUrl: b.bukti_dp_url || '',
      overtimeJam: Number(b.overtime_jam) || 0,
      biayaOvertime: Number(b.biaya_overtime) || 0,
      biayaTambahan: Number(b.biaya_tambahan) || 0,
      status: b.status_order || 'Menunggu DP',
      idSupir: b.id_supir || '',
      statusKendaraan: b.status_kendaraan || 'Belum Jalan',
      jamJalan: b.jam_jalan || '',
      jamKembali: b.jam_kembali || '',
      otManualOverride: Boolean(b.ot_manual_override),
      otLewatTengahMalam: Boolean(b.ot_lewat_tengah_malam),
      catatanPulang: b.catatan_pulang || '',
      catatan: b.catatan || ''
    };
  }

  async function syncFromServer() {
    const banner = document.getElementById('mode-banner');
    if (!API.hasLiveBackend()) {
      banner.textContent = 'Mode Demo Simulasi Lokal — siap dihubungkan ke Google Apps Script & Google Sheets.';
      return;
    }
    banner.textContent = 'Terhubung ke Google Sheets (GAS Turbo) • Data disinkronkan real-time.';
    const res = await API.call('get_init_data', {}, { method: 'GET' });
    if (res && res.success && res.data) {
      if (Array.isArray(res.data.units) && res.data.units.length) {
        state.units = res.data.units.map(mapBackendUnit);
        if (!state.units.some((u) => u.id === ui.selectedUnitId)) {
          ui.selectedUnitId = state.units[0].id;
        }
      }
      if (Array.isArray(res.data.lockedRanges)) {
        state.lockedRanges = res.data.lockedRanges;
      }
      if (res.data.settings) {
        Object.assign(state.settings, res.data.settings);
      }
      API.swrSet('init', res.data);
      saveState();
      renderAll();
    }
  }

  async function syncAdminDashboard() {
    if (!API.hasLiveBackend() || !ui.adminPin) return;
    const res = await API.call('admin_get_dashboard', {}, { pin: ui.adminPin });
    if (res && res.success && res.data) {
      const d = res.data;
      if (Array.isArray(d.units)) state.units = d.units.map(mapBackendUnit);
      if (Array.isArray(d.bookings)) state.bookings = d.bookings.map(mapBackendBooking);
      if (Array.isArray(d.drivers)) state.drivers = d.drivers.map((x) => ({ id: x.id_supir, nama: x.nama, wa: String(x.no_wa || '').replace(/^'/, ''), status: x.status }));
      if (Array.isArray(d.services)) state.services = d.services.map((x) => ({
        id: x.id_servis, idUnit: x.id_unit, jenis: x.jenis, tglTerakhir: String(x.tanggal_terakhir || '').replace(/^'/, ''),
        jatuhTempoTgl: String(x.jatuh_tempo_tgl || '').replace(/^'/, ''), jatuhTempoKm: Number(x.jatuh_tempo_km) || 0,
        biaya: Number(x.biaya) || 0, bengkel: x.bengkel_lokasi, status: x.status, catatan: x.catatan
      }));
      if (Array.isArray(d.cashflow)) state.cashflow = d.cashflow.map((x) => ({
        id: x.id_kas, tanggal: String(x.tanggal || '').replace(/^'/, ''), idUnit: x.id_unit, kodeBooking: x.kode_booking,
        jenis: x.jenis, kategori: x.kategori, nominal: Number(x.nominal) || 0, ket: x.keterangan
      }));
      if (Array.isArray(d.crm)) state.crm = d.crm.map((x) => ({
        id: x.KontakID, nama: x.Nama, wa: String(x.NoWA || '').replace(/^'/, ''), segmen: x.Segmen,
        jumlahPesan: Number(x.JumlahPesan) || 1, terakhir: String(x.TerakhirDihubungi || '').replace(/^'/, '')
      }));
      if (d.settings) Object.assign(state.settings, d.settings);
      saveState();
      renderAll();
    }
  }

  // ---------- RENDER BRAND & CUSTOMER ----------
  function renderBrand() {
    const s = state.settings;
    document.getElementById('brand-name-header').textContent = s.brandName;
    document.getElementById('footer-copy').textContent = `${s.brandName} — Layanan Sewa Armada & Supir`;
    const primaryUnit = state.units.find((u) => u.id === ui.selectedUnitId) || state.units[0];
    if (primaryUnit) {
      document.getElementById('hero-price-dalam').textContent = rp(primaryUnit.tarifDalam);
      document.getElementById('hero-price-antar').textContent = rp(primaryUnit.tarifAntar);
    }
    document.getElementById('hero-duration-note').textContent =
      `${s.durasiText} • Overtime ${s.overtimePercent}%/jam • DP ${s.dpPercent}% kunci tanggal.`;
  }

  function renderCustomerFleet() {
    const grid = document.getElementById('customer-fleet-grid');
    const activeUnits = state.units.filter((u) => u.status === 'Aktif');
    document.getElementById('fleet-count-badge').textContent = `${activeUnits.length} Unit Aktif`;
    grid.innerHTML = activeUnits.map((u) => {
      const isSel = u.id === ui.selectedUnitId;
      return `
        <div data-select-unit="${esc(u.id)}" class="depth-card cursor-pointer rounded-2xl border-2 transition overflow-hidden bg-white shadow-sm ${isSel ? 'border-teal-700 ring-2 ring-teal-100' : 'border-slate-200 hover:border-slate-300'}">
          <div class="h-36 bg-slate-100 relative overflow-hidden">
            ${u.foto
              ? `<img src="${esc(u.foto)}" alt="${esc(u.nama)}" loading="lazy" class="w-full h-full object-cover" />`
              : `<div class="w-full h-full flex items-center justify-center text-slate-400"><i data-lucide="car" class="w-10 h-10"></i></div>`}
            ${isSel ? `<span class="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-teal-700 text-white text-[11px] font-bold shadow">Dipilih</span>` : ''}
          </div>
          <div class="p-4">
            <div class="flex items-center justify-between gap-2">
              <h4 class="font-bold text-slate-900 text-sm">${esc(u.nama)}</h4>
              <span class="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">${u.kapasitas} Kursi</span>
            </div>
            <p class="text-[11px] text-slate-500 mt-1 line-clamp-2">${esc(u.fasilitas)}</p>
            <div class="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
              <span class="text-slate-500">Dalam / Antar Kota</span>
              <span class="font-bold text-teal-800">${(u.tarifDalam / 1e6).toFixed(1)}jt / ${(u.tarifAntar / 1e6).toFixed(1)}jt</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('[data-select-unit]').forEach((el) => {
      el.addEventListener('click', () => {
        ui.selectedUnitId = el.getAttribute('data-select-unit');
        renderCustomerFleet();
        renderBrand();
        renderCalendar();
        updateBookingSummary();
        if (window.lucide) lucide.createIcons();
      });
    });
  }

  function renderCalendar() {
    const unit = state.units.find((u) => u.id === ui.selectedUnitId) || state.units[0];
    document.getElementById('cal-unit-subtitle').textContent = unit ? `${unit.nama} (${unit.plat})` : '-';
    const monthsFull = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    document.getElementById('cal-month-label').textContent = `${monthsFull[ui.calMonth]} ${ui.calYear}`;

    const firstDay = new Date(ui.calYear, ui.calMonth, 1).getDay();
    const daysInMonth = new Date(ui.calYear, ui.calMonth + 1, 0).getDate();
    const startVal = document.getElementById('input-tgl-mulai').value;
    const endVal = document.getElementById('input-tgl-selesai').value;
    const tIso = todayIso();

    let html = '';
    for (let i = 0; i < firstDay; i++) html += '<div class="h-9"></div>';

    for (let day = 1; day <= daysInMonth; day++) {
      const mm = String(ui.calMonth + 1).padStart(2, '0');
      const dd = String(day).padStart(2, '0');
      const iso = `${ui.calYear}-${mm}-${dd}`;
      const isPast = iso < tIso;
      const locked = isDateLockedForUnit(iso, ui.selectedUnitId);
      const inSel = !isPast && startVal && endVal && iso >= startVal && iso <= endVal;

      let cls = 'h-9 rounded-lg text-xs font-semibold flex items-center justify-center transition ';
      if (isPast) cls += 'bg-slate-200/80 text-slate-400 border border-slate-200 cursor-not-allowed';
      else if (locked) cls += 'bg-rose-100 text-rose-600 border border-rose-200 cursor-not-allowed line-through';
      else if (inSel) cls += 'bg-teal-700 text-white shadow-sm cursor-pointer';
      else cls += 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer';

      html += `<button type="button" data-cal-date="${iso}" ${(isPast || locked) ? 'disabled' : ''} class="${cls}">${day}</button>`;
    }

    const grid = document.getElementById('cal-days-grid');
    grid.innerHTML = html;
    grid.querySelectorAll('[data-cal-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.getAttribute('data-cal-date');
        const sEl = document.getElementById('input-tgl-mulai');
        const eEl = document.getElementById('input-tgl-selesai');
        if (!ui.selectingEnd || picked < sEl.value) {
          sEl.value = picked;
          eEl.value = picked;
          ui.selectingEnd = true;
        } else {
          eEl.value = picked;
          ui.selectingEnd = false;
        }
        renderCalendar();
        updateBookingSummary();
      });
    });
  }

  function updateRouteButtons() {
    const unit = state.units.find((u) => u.id === ui.selectedUnitId) || state.units[0];
    if (!unit) return;
    const bDalam = document.getElementById('route-dalam');
    const bAntar = document.getElementById('route-antar');
    document.getElementById('route-dalam-price').textContent = `${rp(unit.tarifDalam)} / hari`;
    document.getElementById('route-antar-price').textContent = `${rp(unit.tarifAntar)} / hari`;

    if (ui.route === 'Dalam Kota') {
      bDalam.className = 'tap-target rounded-xl border-2 border-teal-700 bg-teal-50 p-3 text-left transition';
      bAntar.className = 'tap-target rounded-xl border-2 border-slate-200 bg-white hover:bg-slate-50 p-3 text-left transition';
    } else {
      bDalam.className = 'tap-target rounded-xl border-2 border-slate-200 bg-white hover:bg-slate-50 p-3 text-left transition';
      bAntar.className = 'tap-target rounded-xl border-2 border-teal-700 bg-teal-50 p-3 text-left transition';
    }
  }

  function updateBookingSummary() {
    updateRouteButtons();
    const unit = state.units.find((u) => u.id === ui.selectedUnitId) || state.units[0];
    if (!unit) return;
    const startIso = document.getElementById('input-tgl-mulai').value;
    const endIso = document.getElementById('input-tgl-selesai').value;
    const days = diffDaysInclusive(startIso, endIso);
    const rate = ui.route === 'Dalam Kota' ? unit.tarifDalam : unit.tarifAntar;
    const total = days * rate;
    const dp = Math.round(total * (state.settings.dpPercent / 100));

    document.getElementById('summary-unit-route').textContent = `${unit.nama} • ${ui.route}`;
    document.getElementById('summary-days').textContent = `${days} Hari (Full Day)`;
    document.getElementById('summary-total').textContent = rp(total);
    document.getElementById('summary-dp-label').textContent = `Minimal DP (${state.settings.dpPercent}%) untuk kunci tanggal`;
    document.getElementById('summary-dp').textContent = rp(dp);

    const conflict = hasRangeConflict(startIso, endIso, unit.id);
    document.getElementById('booking-conflict-banner').classList.toggle('hidden', !conflict);
    const btnSub = document.getElementById('btn-submit-booking');
    btnSub.disabled = conflict;
    btnSub.classList.toggle('opacity-50', conflict);
  }

  // ---------- ADMIN RENDERING ----------
  function getReturnBadgeClass(st) {
    if (st === 'Sudah Pulang') return 'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-200';
    if (st === 'Sedang Jalan') return 'bg-sky-100 text-sky-800 border-sky-200 hover:bg-sky-200';
    return 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200';
  }

  function renderAdminOverview() {
    const totalB = state.bookings.length;
    const dpB = state.bookings.filter((b) => b.status === 'DP Masuk' || b.status === 'Jalan').length;
    const rev = state.bookings
      .filter((b) => b.status !== 'Batal')
      .reduce((acc, b) => acc + (b.totalSewa + (b.biayaOvertime || 0) + (b.biayaTambahan || 0)), 0);
    const kasIn = state.cashflow.filter((k) => k.jenis === 'Pemasukan').reduce((a, b) => a + b.nominal, 0);
    const kasOut = state.cashflow.filter((k) => k.jenis === 'Pengeluaran').reduce((a, b) => a + b.nominal, 0);

    document.getElementById('kpi-total-booking').textContent = totalB;
    document.getElementById('kpi-dp-booking').textContent = dpB;
    document.getElementById('kpi-revenue').textContent = rp(rev);
    document.getElementById('kpi-net-profit').textContent = rp(kasIn - kasOut);

    const upcoming = state.bookings
      .filter((b) => b.status !== 'Batal' && b.status !== 'Selesai')
      .sort((a, b) => String(a.tglMulai).localeCompare(String(b.tglMulai)))
      .slice(0, 5);

    const box = document.getElementById('overview-upcoming-list');
    box.innerHTML = upcoming.length === 0
      ? '<div class="text-sm text-slate-400 text-center py-6">Belum ada jadwal aktif.</div>'
      : upcoming.map((b) => {
          const unit = state.units.find((u) => u.id === b.idUnit);
          const drv = state.drivers.find((d) => d.id === b.idSupir);
          return `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <div>
                <div class="flex items-center gap-2">
                  <span class="font-bold text-sm text-slate-900">${esc(b.nama)}</span>
                  <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_STYLES[b.status] || ''}">${esc(b.status)}</span>
                </div>
                <div class="text-xs text-slate-500 mt-0.5">${esc(unit ? unit.nama : b.idUnit)} • ${esc(b.rute)} ke ${esc(b.tujuan)} • ${formatDateId(b.tglMulai)} (${b.hari} hr)</div>
              </div>
              <div class="text-left sm:text-right shrink-0">
                <div class="font-bold text-sm text-teal-800">${rp(b.totalSewa + (b.biayaOvertime || 0) + (b.biayaTambahan || 0))}</div>
                <div class="text-[11px] text-slate-500">Supir: ${esc(drv ? drv.nama : 'Belum ditentukan')}</div>
              </div>
            </div>
          `;
        }).join('');

    const srvBox = document.getElementById('overview-service-list');
    const soonSrv = state.services.filter((s) => s.status !== 'Selesai').slice(0, 4);
    srvBox.innerHTML = soonSrv.length === 0
      ? '<div class="text-xs text-slate-400 text-center py-6">Semua servis &amp; pajak aman.</div>'
      : soonSrv.map((s) => {
          const unit = state.units.find((u) => u.id === s.idUnit);
          return `
            <div class="p-3 rounded-xl border border-amber-200/80 bg-amber-50/60 text-xs flex items-center justify-between gap-2">
              <div>
                <div class="font-bold text-slate-900">${esc(s.jenis)}</div>
                <div class="text-slate-600">${esc(unit ? unit.plat : s.idUnit)} • Tempo: ${formatDateId(s.jatuhTempoTgl)}</div>
              </div>
              <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold text-[10px]">${esc(s.status)}</span>
            </div>
          `;
        }).join('');
  }

  function renderAdminBookings() {
    const chips = ['Semua', 'Menunggu DP', 'DP Masuk', 'Jalan', 'Selesai', 'Batal'];
    const chipBox = document.getElementById('booking-filter-chips');
    chipBox.innerHTML = chips.map((c) => `
      <button type="button" data-filter-status="${c}" class="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition ${
        ui.bookingFilter === c ? 'bg-teal-700 text-white border-teal-700' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
      }">${c}</button>
    `).join('');
    chipBox.querySelectorAll('[data-filter-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.bookingFilter = btn.getAttribute('data-filter-status');
        renderAdminBookings();
      });
    });

    const q = ui.bookingSearch.trim().toLowerCase();
    const rows = state.bookings.filter((b) => {
      const matchStatus = ui.bookingFilter === 'Semua' || b.status === ui.bookingFilter;
      const matchQ = !q || [b.kode, b.nama, b.tujuan, b.jemput].join(' ').toLowerCase().includes(q);
      return matchStatus && matchQ;
    });

    const tbody = document.getElementById('admin-bookings-tbody');
    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="py-10 text-center text-slate-400 text-sm">Tidak ada pesanan yang cocok.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map((b) => {
      const unit = state.units.find((u) => u.id === b.idUnit);
      return `
        <tr class="hover:bg-slate-50/70">
          <td class="py-3 px-4">
            <div class="font-bold text-slate-900">${esc(b.nama)}</div>
            <div class="text-[11px] text-slate-500">${esc(b.kode)} • ${esc(b.wa)}</div>
            ${b.buktiDpUrl ? `<a href="${esc(b.buktiDpUrl)}" target="_blank" rel="noopener" class="inline-block text-[10px] font-semibold text-teal-700 hover:underline mt-0.5">Lihat Bukti DP ↗</a>` : ''}
          </td>
          <td class="py-3 px-4">
            <div class="font-semibold text-slate-800">${esc(unit ? unit.nama : b.idUnit)}</div>
            <div class="text-[11px] text-slate-500">${esc(b.rute)} → ${esc(b.tujuan)}</div>
          </td>
          <td class="py-3 px-4 whitespace-nowrap text-xs">
            <div class="font-medium text-slate-800">${formatDateId(b.tglMulai)}</div>
            <div class="text-slate-500">${b.hari} hari</div>
          </td>
          <td class="py-3 px-4">
            <select data-assign-driver="${esc(b.kode)}" class="text-xs rounded-lg border border-slate-300 bg-white px-2 py-1.5">
              <option value="">-- Pilih --</option>
              ${state.drivers.map((d) => `<option value="${esc(d.id)}" ${b.idSupir === d.id ? 'selected' : ''}>${esc(d.nama)}</option>`).join('')}
            </select>
          </td>
          <td class="py-3 px-4 whitespace-nowrap">
            <div class="font-bold text-slate-900 text-xs">${rp(b.totalSewa + (b.biayaOvertime || 0) + (b.biayaTambahan || 0))}</div>
            <div class="text-[11px] text-slate-500">DP: ${rp(b.dp)}</div>
            ${(b.biayaOvertime > 0 || b.biayaTambahan > 0) ? `<div class="text-[10px] font-semibold text-amber-700 mt-0.5">+OT/Biaya: ${rp((b.biayaOvertime || 0) + (b.biayaTambahan || 0))}</div>` : ''}
          </td>
          <td class="py-3 px-4">
            <select data-change-status="${esc(b.kode)}" class="text-xs font-semibold rounded-lg border px-2 py-1.5 ${STATUS_STYLES[b.status] || ''}">
              ${['Menunggu DP', 'DP Masuk', 'Jalan', 'Selesai', 'Batal'].map((st) =>
                `<option value="${st}" ${b.status === st ? 'selected' : ''}>${st}</option>`
              ).join('')}
            </select>
          </td>
          <td class="py-3 px-4 whitespace-nowrap">
            <button type="button" data-verify-kode="${esc(b.kode)}" class="text-[11px] font-bold px-2.5 py-1 rounded-full border transition ${getReturnBadgeClass(b.statusKendaraan)}">
              ${esc(b.statusKendaraan || 'Belum Jalan')}
            </button>
          </td>
          <td class="py-3 px-4 text-right whitespace-nowrap">
            <div class="inline-flex items-center gap-1">
              <button type="button" data-verify-kode="${esc(b.kode)}" class="px-2 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800">QR</button>
              <button type="button" data-ot-kode="${esc(b.kode)}" class="px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800">OT</button>
              <button type="button" data-log-kode="${esc(b.kode)}" class="px-2 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-800">KM</button>
              <button type="button" data-invoice-kode="${esc(b.kode)}" class="px-2 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700">Bill</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-change-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const kode = sel.getAttribute('data-change-status');
        const b = state.bookings.find((x) => x.kode === kode);
        if (!b) return;
        const oldStatus = b.status;
        b.status = sel.value;

        // Catat kas otomatis di lokal
        if (b.status === 'DP Masuk' && oldStatus !== 'DP Masuk') {
          addCashflowLocalOnce(kode, b.idUnit, 'Pemasukan', 'DP Booking', b.dp, `DP ${kode} (${b.nama})`);
        } else if (b.status === 'Selesai' && oldStatus !== 'Selesai') {
          const sisa = Math.max(0, b.totalSewa + (b.biayaOvertime || 0) + (b.biayaTambahan || 0) - b.dp);
          if (sisa > 0) addCashflowLocalOnce(kode, b.idUnit, 'Pemasukan', 'Pelunasan', sisa, `Pelunasan ${kode} (${b.nama})`);
        }

        saveState();
        renderAll();
        showToast(`Status ${kode} diubah ke ${sel.value}`);
        if (API.hasLiveBackend()) {
          await API.call('update_booking', { kode_booking: kode, status_order: sel.value }, { pin: ui.adminPin });
        }
      });
    });

    tbody.querySelectorAll('[data-assign-driver]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const kode = sel.getAttribute('data-assign-driver');
        const b = state.bookings.find((x) => x.kode === kode);
        if (!b) return;
        b.idSupir = sel.value;
        saveState();
        showToast(`Supir ${kode} diperbarui`);
        if (API.hasLiveBackend()) {
          await API.call('update_booking', { kode_booking: kode, id_supir: sel.value }, { pin: ui.adminPin });
        }
      });
    });

    tbody.querySelectorAll('[data-verify-kode]').forEach((btn) => btn.addEventListener('click', () => openVerifyReturnModal(btn.getAttribute('data-verify-kode'))));
    tbody.querySelectorAll('[data-ot-kode]').forEach((btn) => btn.addEventListener('click', () => openOvertimeModal(btn.getAttribute('data-ot-kode'))));
    tbody.querySelectorAll('[data-log-kode]').forEach((btn) => btn.addEventListener('click', () => openTripLogModal(btn.getAttribute('data-log-kode'))));
    tbody.querySelectorAll('[data-invoice-kode]').forEach((btn) => btn.addEventListener('click', () => openInvoiceModal(btn.getAttribute('data-invoice-kode'))));
  }

  function addCashflowLocalOnce(kode, idUnit, jenis, kategori, nominal, ket) {
    const exists = state.cashflow.some((k) => k.kodeBooking === kode && k.kategori === kategori);
    if (exists) return;
    state.cashflow.push({
      id: 'K-' + String(Date.now()).slice(-4),
      tanggal: todayIso(),
      idUnit,
      kodeBooking: kode,
      jenis,
      kategori,
      nominal,
      ket
    });
  }

  function renderAdminFleet() {
    const grid = document.getElementById('admin-fleet-grid');
    grid.innerHTML = state.units.map((u) => `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
        <div class="h-32 bg-slate-100 relative overflow-hidden">
          ${u.foto ? `<img src="${esc(u.foto)}" alt="${esc(u.nama)}" class="w-full h-full object-cover" />` : `<div class="w-full h-full flex items-center justify-center text-slate-400"><i data-lucide="car" class="w-10 h-10"></i></div>`}
          <span class="absolute top-2.5 right-2.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${u.status === 'Aktif' ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}">${esc(u.status)}</span>
        </div>
        <div class="p-4 flex-1 flex flex-col justify-between gap-3">
          <div>
            <div class="font-bold text-slate-900">${esc(u.nama)}</div>
            <div class="text-xs text-slate-500">${esc(u.plat)} • ${u.kapasitas} kursi • ${(u.kmTerakhir || 0).toLocaleString('id-ID')} km</div>
            <div class="text-xs text-slate-700 mt-2 space-y-0.5">
              <div>Dalam Kota: <strong>${rp(u.tarifDalam)}</strong></div>
              <div>Antar Kota: <strong>${rp(u.tarifAntar)}</strong></div>
            </div>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            <button type="button" data-edit-unit="${esc(u.id)}" class="py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700">Edit</button>
            <button type="button" data-toggle-unit="${esc(u.id)}" class="py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800">${u.status === 'Aktif' ? 'Perawatan' : 'Aktifkan'}</button>
            <button type="button" data-del-unit="${esc(u.id)}" class="py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700">Hapus</button>
          </div>
        </div>
      </div>
    `).join('');

    grid.querySelectorAll('[data-edit-unit]').forEach((btn) => btn.addEventListener('click', () => openUnitModal(btn.getAttribute('data-edit-unit'))));
    grid.querySelectorAll('[data-toggle-unit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const u = state.units.find((x) => x.id === btn.getAttribute('data-toggle-unit'));
        if (!u) return;
        u.status = u.status === 'Aktif' ? 'Perawatan' : 'Aktif';
        saveState();
        renderAll();
        showToast(`${u.nama} diubah ke ${u.status}`);
        if (API.hasLiveBackend()) {
          await API.call('upsert_unit', { id_unit: u.id, nama_mobil: u.nama, plat_nomor: u.plat, kapasitas: u.kapasitas, tarif_dalam_kota: u.tarifDalam, tarif_antar_kota: u.tarifAntar, fasilitas: u.fasilitas, foto_url: u.foto, status: u.status }, { pin: ui.adminPin });
        }
      });
    });
    grid.querySelectorAll('[data-del-unit]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-unit');
        if (state.units.length <= 1) return showToast('Sisakan minimal 1 unit armada', 'error');
        state.units = state.units.filter((x) => x.id !== id);
        if (ui.selectedUnitId === id) ui.selectedUnitId = state.units[0].id;
        saveState();
        renderAll();
        showToast('Unit dihapus');
        if (API.hasLiveBackend()) await API.call('delete_unit', { id_unit: id }, { pin: ui.adminPin });
      });
    });
  }

  function renderAdminServices() {
    const box = document.getElementById('admin-service-list');
    if (!state.services.length) {
      box.innerHTML = '<div class="col-span-full text-center py-8 text-sm text-slate-400 bg-white rounded-2xl border border-slate-200">Belum ada pengingat servis/pajak.</div>';
      return;
    }
    box.innerHTML = state.services.map((s) => {
      const unit = state.units.find((u) => u.id === s.idUnit);
      return `
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-3">
          <div>
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-slate-900 text-sm">${esc(s.jenis)}</span>
              <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full ${s.status === 'Selesai' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${esc(s.status)}</span>
            </div>
            <div class="text-xs text-slate-500 mt-1">${esc(unit ? `${unit.nama} (${unit.plat})` : s.idUnit)} • ${esc(s.bengkel || '-')}</div>
            <div class="text-xs text-slate-700 mt-2 space-y-0.5">
              <div>Jatuh Tempo: <strong>${formatDateId(s.jatuhTempoTgl)}</strong> ${s.jatuhTempoKm ? `atau ${Number(s.jatuhTempoKm).toLocaleString('id-ID')} km` : ''}</div>
              <div>Estimasi Biaya: <strong>${rp(s.biaya)}</strong></div>
            </div>
          </div>
          <div class="flex gap-2">
            <button type="button" data-done-srv="${esc(s.id)}" class="flex-1 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold">${s.status === 'Selesai' ? 'Buka Lagi' : 'Tandai Selesai'}</button>
            <button type="button" data-del-srv="${esc(s.id)}" class="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold">Hapus</button>
          </div>
        </div>
      `;
    }).join('');

    box.querySelectorAll('[data-done-srv]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const s = state.services.find((x) => x.id === btn.getAttribute('data-done-srv'));
        if (!s) return;
        s.status = s.status === 'Selesai' ? 'Terjadwal' : 'Selesai';
        saveState();
        renderAll();
        if (API.hasLiveBackend()) {
          await API.call('upsert_service', { id_servis: s.id, id_unit: s.idUnit, jenis: s.jenis, tanggal_terakhir: s.tglTerakhir, jatuh_tempo_tgl: s.jatuhTempoTgl, jatuh_tempo_km: s.jatuhTempoKm, biaya: s.biaya, bengkel_lokasi: s.bengkel, status: s.status }, { pin: ui.adminPin });
        }
      });
    });
    box.querySelectorAll('[data-del-srv]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-srv');
        state.services = state.services.filter((x) => x.id !== id);
        saveState();
        renderAll();
        if (API.hasLiveBackend()) await API.call('delete_service', { id_servis: id }, { pin: ui.adminPin });
      });
    });
  }

  function renderAdminFinance() {
    const drvBox = document.getElementById('admin-drivers-list');
    drvBox.innerHTML = state.drivers.map((d) => `
      <div class="flex items-center justify-between p-3 rounded-xl border border-slate-200 bg-slate-50">
        <div>
          <div class="font-bold text-sm text-slate-900">${esc(d.nama)}</div>
          <div class="text-xs text-slate-500">+${normalizeWa(d.wa)}</div>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">${esc(d.status)}</span>
          <button type="button" data-del-drv="${esc(d.id)}" class="text-xs text-rose-600 hover:underline">Hapus</button>
        </div>
      </div>
    `).join('');

    drvBox.querySelectorAll('[data-del-drv]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-drv');
        state.drivers = state.drivers.filter((x) => x.id !== id);
        saveState();
        renderAll();
        if (API.hasLiveBackend()) await API.call('delete_driver', { id_supir: id }, { pin: ui.adminPin });
      });
    });

    const kasIn = state.cashflow.filter((k) => k.jenis === 'Pemasukan').reduce((a, b) => a + b.nominal, 0);
    const kasOut = state.cashflow.filter((k) => k.jenis === 'Pengeluaran').reduce((a, b) => a + b.nominal, 0);
    document.getElementById('kas-total-in').textContent = rp(kasIn);
    document.getElementById('kas-total-out').textContent = rp(kasOut);

    const kasBox = document.getElementById('admin-kas-list');
    kasBox.innerHTML = state.cashflow.slice().reverse().map((k) => `
      <div class="py-3 flex items-center justify-between gap-2 text-xs">
        <div>
          <div class="font-semibold text-slate-800">${esc(k.kategori)} — ${esc(k.ket)}</div>
          <div class="text-slate-400">${formatDateId(k.tanggal)}</div>
        </div>
        <div class="font-bold whitespace-nowrap ${k.jenis === 'Pemasukan' ? 'text-emerald-700' : 'text-rose-700'}">
          ${k.jenis === 'Pemasukan' ? '+' : '-'} ${rp(k.nominal)}
        </div>
      </div>
    `).join('');

    const crmBox = document.getElementById('admin-crm-list');
    crmBox.innerHTML = (state.crm || []).map((c) => `
      <div class="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs">
        <div>
          <div class="font-bold text-slate-900">${esc(c.nama)}</div>
          <div class="text-slate-500">+${normalizeWa(c.wa)} • ${c.jumlahPesan || 1}x pesan</div>
        </div>
        <a href="https://wa.me/${normalizeWa(c.wa)}" target="_blank" rel="noopener" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700">Chat WA</a>
      </div>
    `).join('');
  }

  function renderSettingsForm() {
    const s = state.settings;
    document.getElementById('set-brand').value = s.brandName || 'HiaceTrans';
    document.getElementById('set-wa').value = s.adminWa || '6287865505110';
    document.getElementById('set-dp').value = s.dpPercent || 30;
    document.getElementById('set-ot').value = s.overtimePercent || 10;
    document.getElementById('set-ai-limit').value = s.aiChatLimit !== undefined ? s.aiChatLimit : 15;
    document.getElementById('set-rekening').value = s.rekeningInfo || '';
    document.getElementById('set-durasi').value = s.durasiText || '';
    document.getElementById('set-wa-aktif').checked = s.notifWaAktif !== false;
    const fInp = document.getElementById('set-fonnte-token');
    fInp.value = '';
    fInp.placeholder = s.fonnteMasked ? `Tersimpan (${s.fonnteMasked}) — isi untuk ganti` : 'Tempel Token Fonnte di sini (opsional)...';
  }

  // ---------- MODALS: OVERTIME, QR VERIFY, TRIP LOG, UNIT, SERVICE, DRIVER, KAS ----------
  function timeToMinutes(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return 0;
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  }

  function openOvertimeModal(kode) {
    const b = state.bookings.find((x) => x.kode === kode);
    if (!b) return;
    const unit = state.units.find((u) => u.id === b.idUnit) || state.units[0];
    const tarifHarian = b.rute === 'Dalam Kota' ? unit.tarifDalam : unit.tarifAntar;
    const tarifOtPerJam = Math.round(tarifHarian * (state.settings.overtimePercent / 100));
    let currentHours = b.overtimeJam || 0;

    openModal(`
      <div class="flex items-start justify-between mb-4">
        <div>
          <div class="text-xs font-semibold text-amber-700 uppercase">Tambah Overtime &amp; Biaya</div>
          <h3 class="text-lg font-extrabold text-slate-900">${esc(b.nama)} <span class="text-sm font-mono text-slate-400">(${esc(b.kode)})</span></h3>
          <p class="text-xs text-slate-500 mt-0.5">${esc(b.rute)} • Tarif OT: <strong>${rp(tarifOtPerJam)}/jam</strong></p>
        </div>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-ot-calc" class="space-y-4">
        <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
          <label class="block text-xs font-semibold text-slate-600 mb-3">1. Ada berapa jam overtime?</label>
          <div class="flex items-center justify-center gap-4">
            <button type="button" id="ot-btn-minus" class="w-12 h-12 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xl font-bold text-slate-700">−</button>
            <div class="min-w-[92px]">
              <div id="ot-display-hours" class="text-3xl font-extrabold text-slate-900">${currentHours}</div>
              <div class="text-[11px] text-slate-500 font-medium">jam</div>
            </div>
            <button type="button" id="ot-btn-plus" class="w-12 h-12 rounded-xl bg-teal-700 hover:bg-teal-800 text-xl font-bold text-white shadow-sm">+</button>
          </div>
          <div id="ot-cap-note" class="hidden mt-3 rounded-lg bg-amber-100 text-amber-900 px-3 py-1.5 text-[11px] font-semibold">
            ≥ 4 jam otomatis dihitung 1 hari penuh (${rp(tarifHarian)})
          </div>
        </div>
        <div>
          <label for="ot-extra-fee" class="block text-xs font-semibold text-slate-700 mb-1">2. Biaya tambahan lain <span class="text-slate-400 font-normal">(tol, parkir, inap)</span></label>
          <input id="ot-extra-fee" type="number" min="0" value="${b.biayaTambahan || 0}" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" />
        </div>
        <div class="rounded-2xl bg-teal-50 border border-teal-200 p-4 space-y-1.5 text-xs">
          <div class="flex justify-between text-slate-600"><span>Sewa Dasar</span><span class="font-semibold">${rp(b.totalSewa)}</span></div>
          <div class="flex justify-between text-slate-600"><span>Biaya Overtime (<span id="ot-sum-hrs">0</span> jam)</span><span id="ot-res-fee" class="font-bold text-amber-800">Rp 0</span></div>
          <div class="flex justify-between text-slate-600"><span>Biaya Tambahan</span><span id="ot-sum-extra" class="font-semibold">Rp 0</span></div>
          <div class="flex justify-between text-slate-600"><span>Sudah DP</span><span>- ${rp(b.dp)}</span></div>
          <div class="border-t border-teal-200 pt-2 mt-1 flex justify-between items-baseline">
            <span class="text-sm font-bold text-teal-900">Sisa Pelunasan</span>
            <span id="ot-res-sisa" class="text-lg font-extrabold text-teal-900">Rp 0</span>
          </div>
        </div>
        <details class="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
          <summary class="cursor-pointer font-semibold text-slate-600 select-none">Opsi lanjutan (hitung dari jam / harga damai)</summary>
          <div class="pt-3 space-y-3">
            <div class="grid grid-cols-2 gap-2">
              <div><label class="block text-[11px] text-slate-500 mb-1">Jam Berangkat</label><input id="ot-jam-jalan" type="time" value="${b.jamJalan || '07:00'}" class="w-full rounded-lg border px-2.5 py-2 text-xs" /></div>
              <div><label class="block text-[11px] text-slate-500 mb-1">Jam Kembali</label><input id="ot-jam-kembali" type="time" value="${b.jamKembali || '12:00'}" class="w-full rounded-lg border px-2.5 py-2 text-xs" /></div>
            </div>
            <div class="flex items-center justify-between gap-2">
              <label class="flex items-center gap-1.5 text-[11px] text-slate-600"><input id="ot-next-day" type="checkbox" ${b.otLewatTengahMalam ? 'checked' : ''} class="w-3.5 h-3.5 accent-teal-700" /> Lewat tengah malam</label>
              <button type="button" id="ot-btn-hitung-jam" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-[11px]">Hitung Otomatis</button>
            </div>
            <div class="border-t pt-2.5">
              <label class="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 mb-1"><input id="ot-manual-check" type="checkbox" ${b.otManualOverride ? 'checked' : ''} class="w-3.5 h-3.5 accent-teal-700" /> Ganti biaya OT manual (harga damai)</label>
              <input id="ot-manual-fee" type="number" min="0" value="${b.biayaOvertime || 0}" ${b.otManualOverride ? '' : 'disabled'} class="w-full rounded-lg border px-2.5 py-2 text-xs disabled:bg-slate-100" />
            </div>
          </div>
        </details>
        <div class="flex gap-2 justify-end pt-1">
          <button type="button" onclick="closeModal()" class="tap-target px-4 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700">Batal</button>
          <button type="submit" class="tap-target px-6 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shadow-sm">Simpan</button>
        </div>
      </form>
    `);

    let finalOtFee = 0;
    function updateView() {
      document.getElementById('ot-display-hours').textContent = currentHours;
      const isCapped = currentHours >= 4;
      const autoFee = isCapped ? tarifHarian : currentHours * tarifOtPerJam;
      const manualChecked = document.getElementById('ot-manual-check').checked;
      const manualInput = document.getElementById('ot-manual-fee');
      manualInput.disabled = !manualChecked;
      finalOtFee = manualChecked ? (Number(manualInput.value) || 0) : autoFee;
      const extraFee = Number(document.getElementById('ot-extra-fee').value) || 0;
      const sisa = Math.max(0, b.totalSewa + finalOtFee + extraFee - b.dp);

      document.getElementById('ot-cap-note').classList.toggle('hidden', !isCapped || manualChecked);
      document.getElementById('ot-sum-hrs').textContent = currentHours;
      document.getElementById('ot-res-fee').textContent = rp(finalOtFee);
      document.getElementById('ot-sum-extra').textContent = rp(extraFee);
      document.getElementById('ot-res-sisa').textContent = rp(sisa);
    }

    document.getElementById('ot-btn-minus').addEventListener('click', () => { if (currentHours > 0) { currentHours--; updateView(); } });
    document.getElementById('ot-btn-plus').addEventListener('click', () => { if (currentHours < 24) { currentHours++; updateView(); } });
    document.getElementById('ot-btn-hitung-jam').addEventListener('click', () => {
      let endMin = timeToMinutes(document.getElementById('ot-jam-kembali').value);
      if (document.getElementById('ot-next-day').checked) endMin += 1440;
      const lateMin = Math.max(0, endMin - 12 * 60);
      currentHours = lateMin > 30 ? Math.ceil((lateMin - 30) / 60) : 0;
      updateView();
      showToast(currentHours > 0 ? `Terhitung ${currentHours} jam overtime` : 'Tepat waktu (0 jam)');
    });
    ['ot-extra-fee', 'ot-manual-check', 'ot-manual-fee'].forEach((id) => {
      document.getElementById(id).addEventListener('input', updateView);
      document.getElementById(id).addEventListener('change', updateView);
    });
    updateView();

    document.getElementById('form-ot-calc').addEventListener('submit', async (e) => {
      e.preventDefault();
      b.overtimeJam = currentHours;
      b.jamJalan = document.getElementById('ot-jam-jalan').value;
      b.jamKembali = document.getElementById('ot-jam-kembali').value;
      b.otLewatTengahMalam = document.getElementById('ot-next-day').checked;
      b.otManualOverride = document.getElementById('ot-manual-check').checked;
      b.biayaOvertime = finalOtFee;
      b.biayaTambahan = Number(document.getElementById('ot-extra-fee').value) || 0;
      saveState();
      closeModal();
      renderAll();
      showToast(`Biaya / OT ${b.kode} disimpan`);
      if (API.hasLiveBackend()) {
        await API.call('update_booking', {
          kode_booking: b.kode, overtime_jam: b.overtimeJam, biaya_overtime: b.biayaOvertime,
          biaya_tambahan: b.biayaTambahan, jam_jalan: b.jamJalan, jam_kembali: b.jamKembali,
          ot_manual_override: b.otManualOverride, ot_lewat_tengah_malam: b.otLewatTengahMalam
        }, { pin: ui.adminPin });
      }
    });
  }

  function openTripLogModal(kode) {
    const b = state.bookings.find((x) => x.kode === kode);
    if (!b) return;
    const unit = state.units.find((u) => u.id === b.idUnit);
    openModal(`
      <div class="flex items-center justify-between mb-4">
        <div>
          <div class="text-xs font-semibold text-sky-700 uppercase">Log Perjalanan &amp; Struk Tol</div>
          <h3 class="text-base font-extrabold text-slate-900">${esc(b.kode)} — ${esc(unit ? unit.nama : b.idUnit)}</h3>
        </div>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-trip-log" class="space-y-3">
        <div class="grid grid-cols-2 gap-3">
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">KM Awal</label><input id="log-km-awal" type="number" value="${unit ? unit.kmTerakhir : 0}" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">KM Akhir</label><input id="log-km-akhir" type="number" placeholder="42850" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        </div>
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Catatan BBM</label><input id="log-bbm" placeholder="Solar full / isi Rp 200.000" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Kondisi Kembali</label><input id="log-kondisi" placeholder="Bersih, aman, tidak ada lecet" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Foto Struk Tol/Parkir (opsional)</label><input id="log-struk-file" type="file" accept="image/*" class="w-full text-xs border rounded-xl p-2" /></div>
        <button type="submit" class="tap-target w-full rounded-xl bg-teal-700 text-white font-bold text-sm">Simpan Log Perjalanan</button>
      </form>
    `);

    document.getElementById('form-trip-log').addEventListener('submit', async (e) => {
      e.preventDefault();
      const kmAwal = Number(document.getElementById('log-km-awal').value) || 0;
      const kmAkhir = Number(document.getElementById('log-km-akhir').value) || 0;
      if (unit && kmAkhir > unit.kmTerakhir) unit.kmTerakhir = kmAkhir;

      let strukUrl = '';
      const f = document.getElementById('log-struk-file').files[0];
      if (f && API.hasLiveBackend()) {
        const b64 = await API.compressImageToBase64(f);
        const up = await API.call('upload_file', { base64: b64, filename: `struk_${b.kode}.jpg` });
        if (up && up.success) strukUrl = up.data.file_url;
      }

      saveState();
      closeModal();
      renderAll();
      showToast('Log perjalanan disimpan!');
      if (API.hasLiveBackend()) {
        await API.call('save_trip_log', {
          kode_booking: b.kode, id_unit: b.idUnit, id_supir: b.idSupir,
          km_awal: kmAwal, km_akhir: kmAkhir,
          bbm_note: document.getElementById('log-bbm').value.trim(),
          kondisi_kembali: document.getElementById('log-kondisi').value.trim(),
          struk_tol_parkir_url: strukUrl
        }, { pin: ui.adminPin });
      }
    });
  }

  function openQrPosterModal() {
    const defaultUrl = (window.location.origin && !window.location.origin.startsWith('file'))
      ? window.location.origin + '/'
      : 'https://hiacetrans.vercel.app/';

    openModal(`
      <div class="flex items-start justify-between mb-3">
        <div>
          <div class="text-xs font-semibold text-teal-700 uppercase">Materi Cetak A4 / A5</div>
          <h3 class="text-lg font-extrabold text-slate-900">Poster Siap Cetak QR Booking</h3>
        </div>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="space-y-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1">Link Tujuan QR Code</label>
          <div class="flex gap-2">
            <input id="poster-target-url" type="url" value="${esc(defaultUrl)}" class="tap-target flex-1 rounded-xl border border-slate-300 px-3 text-xs font-mono" />
            <button id="btn-poster-refresh" type="button" class="px-3 rounded-xl bg-teal-700 text-white text-xs font-bold">Perbarui</button>
          </div>
        </div>
        <div id="poster-qr-src" class="hidden"></div>
        <div class="rounded-2xl border border-slate-200 bg-slate-100 p-3 flex justify-center">
          <img id="poster-preview-img" alt="Preview Poster QR Booking" class="w-full max-w-[300px] h-auto rounded-xl shadow-md border bg-white" />
        </div>
        <div class="grid grid-cols-2 gap-2">
          <button id="btn-poster-download" type="button" class="tap-target rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm">
            <i data-lucide="download" class="w-4 h-4"></i> Unduh Poster PNG
          </button>
          <button id="btn-poster-print" type="button" class="tap-target rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm">
            <i data-lucide="printer" class="w-4 h-4"></i> Cetak / PDF
          </button>
        </div>
      </div>
    `);

    let posterDataUrl = '';
    const buildPoster = () => {
      const targetUrl = document.getElementById('poster-target-url').value.trim() || defaultUrl;
      renderQrInto('poster-qr-src', targetUrl, 360);
      setTimeout(() => {
        const unit = state.units[0] || { nama: 'Toyota Hiace Commuter', kapasitas: 14, tarifDalam: 1300000, tarifAntar: 1500000 };
        const canvas = document.createElement('canvas');
        canvas.width = 1240;
        canvas.height = 1754; // A4 @ 150 DPI
        const ctx = canvas.getContext('2d');

        // Background gradient
        const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
        bg.addColorStop(0, '#0f766e');
        bg.addColorStop(0.36, '#115e59');
        bg.addColorStop(0.361, '#f8fafc');
        bg.addColorStop(1, '#f1f5f9');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Decorative circles in header
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath(); ctx.arc(1120, 120, 220, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(110, 420, 160, 0, Math.PI * 2); ctx.fill();

        // Brand Header
        ctx.fillStyle = '#ccfbf1';
        ctx.textAlign = 'center';
        ctx.font = 'bold 28px Inter, Arial, sans-serif';
        ctx.fillText('LAYANAN SEWA ARMADA & SUPIR PROFESIONAL', 620, 105);

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 76px Inter, Arial, sans-serif';
        ctx.fillText(state.settings.brandName || 'HiaceTrans', 620, 195);

        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 30px Inter, Arial, sans-serif';
        ctx.fillText(`${unit.nama} (${unit.kapasitas} Kursi) • Bersih, Nyaman & Terpercaya`, 620, 250);

        // Main White Poster Card
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
        ctx.shadowBlur = 35;
        ctx.beginPath();
        ctx.roundRect(90, 310, 1060, 1210, 44);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Big CTA Banner inside card
        ctx.fillStyle = '#0f766e';
        ctx.beginPath();
        ctx.roundRect(150, 365, 940, 108, 28);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 46px Inter, Arial, sans-serif';
        ctx.fillText('SCAN DI SINI UNTUK BOOKING', 620, 434);

        // QR Frame
        ctx.strokeStyle = '#14b8a6';
        ctx.lineWidth = 8;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(350, 520, 540, 540, 36);
        ctx.fill();
        ctx.stroke();

        const qrSrc = document.getElementById('poster-qr-src');
        const qrCanvas = qrSrc.querySelector('canvas');
        const qrImg = qrSrc.querySelector('img');
        try {
          if (qrCanvas) ctx.drawImage(qrCanvas, 390, 560, 460, 460);
          else if (qrImg && qrImg.complete) ctx.drawImage(qrImg, 390, 560, 460, 460);
        } catch (e) {}

        ctx.fillStyle = '#0f766e';
        ctx.font = 'bold 26px monospace';
        ctx.fillText(targetUrl.replace(/^https?:\/\//, ''), 620, 1110);

        // Price Cards
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect(150, 1155, 450, 165, 24); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(640, 1155, 450, 165, 24); ctx.fill(); ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 24px Inter, Arial, sans-serif';
        ctx.fillText('TARIF DALAM KOTA', 375, 1210);
        ctx.fillText('TARIF ANTAR KOTA', 865, 1210);

        ctx.fillStyle = '#0f172a';
        ctx.font = '900 44px Inter, Arial, sans-serif';
        ctx.fillText(rp(unit.tarifDalam) + '/hr', 375, 1272);
        ctx.fillStyle = '#0f766e';
        ctx.fillText(rp(unit.tarifAntar) + '/hr', 865, 1272);

        // Feature Highlights
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 26px Inter, Arial, sans-serif';
        ctx.fillText('✓ Cek Tanggal Kosong Real-Time   ✓ Hitung DP 30% Otomatis', 620, 1390);
        ctx.fillText('✓ Nota Gambar Ber-QR Resmi   ✓ Tanya Jawab Asisten AI', 620, 1440);

        // Bottom WA Strip
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(90, 1560, 1060, 120, 30);
        ctx.fill();
        ctx.fillStyle = '#a7f3d0';
        ctx.font = 'bold 24px Inter, Arial, sans-serif';
        ctx.fillText('BUTUH KONSULTASI RUTE? HUBUNGI WHATSAPP ADMIN', 620, 1608);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 38px Inter, Arial, sans-serif';
        ctx.fillText('+' + normalizeWa(state.settings.adminWa), 620, 1654);

        posterDataUrl = canvas.toDataURL('image/png');
        const imgEl = document.getElementById('poster-preview-img');
        if (imgEl) imgEl.src = posterDataUrl;
      }, 90);
    };

    buildPoster();
    document.getElementById('btn-poster-refresh').addEventListener('click', buildPoster);
    document.getElementById('btn-poster-download').addEventListener('click', () => {
      if (!posterDataUrl) return;
      downloadDataUrl(posterDataUrl, `Poster_QR_${(state.settings.brandName || 'HiaceTrans').replace(/\s+/g, '_')}.png`);
      showToast('Poster QR siap cetak berhasil diunduh!');
    });
    document.getElementById('btn-poster-print').addEventListener('click', () => {
      if (!posterDataUrl) return;
      const w = window.open('', '_blank');
      if (!w) return showToast('Izinkan pop-up untuk mencetak poster', 'error');
      w.document.write(`<html><head><title>Cetak Poster QR</title><style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#fff;}img{max-width:100%;max-height:100vh;}</style></head><body><img src="${posterDataUrl}" onload="window.print()"/></body></html>`);
      w.document.close();
    });
  }

  function openAdminScanModal() {
    openModal(`
      <div class="flex items-center justify-between mb-3">
        <div>
          <div class="text-xs font-semibold text-teal-700 uppercase">Verifikasi Barcode / QR Admin</div>
          <h3 class="text-base font-extrabold text-slate-900">Scan / Cari Kode Booking</h3>
        </div>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <p class="text-xs text-slate-500 mb-3">Masukkan hasil scan barcode/QR (mis. <code>BK-DEMO-01</code> atau <code>HIACETRANS|BK-DEMO-01</code>).</p>
      <div class="flex gap-2">
        <input id="scan-kode-input" type="text" value="${esc(state.bookings[0]?.kode || '')}" class="tap-target flex-1 rounded-xl border border-slate-300 px-3 text-sm font-mono uppercase" />
        <button id="btn-scan-go" type="button" class="tap-target px-4 rounded-xl bg-slate-900 text-white text-sm font-bold">Buka</button>
      </div>
    `);
    document.getElementById('btn-scan-go').addEventListener('click', () => {
      const raw = document.getElementById('scan-kode-input').value.trim().toUpperCase();
      const kode = raw.includes('|') ? raw.split('|').pop() : raw;
      const found = state.bookings.find((x) => x.kode.toUpperCase() === kode);
      if (!found) return showToast(`Kode ${kode} tidak ditemukan`, 'error');
      openVerifyReturnModal(found.kode);
    });
  }

  function openVerifyReturnModal(kode) {
    const b = state.bookings.find((x) => x.kode === kode);
    if (!b) return;
    const unit = state.units.find((u) => u.id === b.idUnit);
    const totalBill = b.totalSewa + (b.biayaOvertime || 0) + (b.biayaTambahan || 0);
    const sisa = Math.max(0, totalBill - b.dp);

    openModal(`
      <div class="flex items-start justify-between mb-4">
        <div>
          <div class="text-xs font-semibold text-teal-700 uppercase">Verifikasi QR &amp; Status Kendaraan</div>
          <h3 class="text-lg font-extrabold text-slate-900">${esc(b.kode)} — ${esc(b.nama)}</h3>
          <p class="text-xs text-slate-500">${esc(unit ? unit.nama : b.idUnit)} • ${esc(b.rute)} ke ${esc(b.tujuan)}</p>
        </div>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="flex flex-col sm:flex-row items-center gap-4 rounded-2xl bg-slate-50 border border-slate-200 p-4 mb-4">
        <div class="text-center shrink-0">
          <div id="admin-verify-qr" class="p-2 bg-white border border-slate-200 rounded-xl inline-block"></div>
          <div class="text-[10px] font-mono text-slate-500 mt-1">${esc(b.kode)}</div>
        </div>
        <div class="text-xs space-y-1.5 flex-1 w-full">
          <div class="flex justify-between"><span class="text-slate-500">Status Order</span><span class="font-bold">${esc(b.status)}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Total Tagihan</span><span class="font-bold text-teal-800">${rp(totalBill)}</span></div>
          <div class="flex justify-between"><span class="text-slate-500">Sisa Pelunasan</span><span class="font-bold text-slate-900">${rp(sisa)}</span></div>
          <button type="button" id="btn-verify-open-ot" class="mt-1 w-full py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold hover:bg-amber-100">
            Hitung / Edit Overtime (${b.overtimeJam || 0} jam)
          </button>
        </div>
      </div>
      <form id="form-verify-return" class="space-y-3">
        <div>
          <label class="block text-xs font-semibold text-slate-700 mb-1.5">Status Kepulangan Kendaraan</label>
          <div class="grid grid-cols-3 gap-2">
            ${['Belum Jalan', 'Sedang Jalan', 'Sudah Pulang'].map((st) => `
              <label class="cursor-pointer rounded-xl border p-2.5 text-center text-xs font-semibold has-[:checked]:border-teal-700 has-[:checked]:bg-teal-50 has-[:checked]:text-teal-900">
                <input type="radio" name="ret_status" value="${st}" ${(b.statusKendaraan || 'Belum Jalan') === st ? 'checked' : ''} class="sr-only" />
                ${st}
              </label>
            `).join('')}
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">Jam Kembali Aktual</label><input id="ret-jam-kembali" type="time" value="${b.jamKembali || ''}" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">Status Order</label>
            <select id="ret-order-status" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm bg-white">
              ${['Menunggu DP', 'DP Masuk', 'Jalan', 'Selesai', 'Batal'].map((st) => `<option value="${st}" ${b.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
        </div>
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Catatan Cek Unit Pulang</label><input id="ret-note" type="text" value="${esc(b.catatanPulang || '')}" placeholder="Mobil bersih, BBM aman, dll." class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        <div class="flex gap-2 justify-end pt-1">
          <button type="button" onclick="closeModal()" class="tap-target px-4 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700">Tutup</button>
          <button type="submit" class="tap-target px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold">Simpan Verifikasi</button>
        </div>
      </form>
    `);
    renderQrInto('admin-verify-qr', `HIACETRANS|${b.kode}`, 116);
    document.getElementById('btn-verify-open-ot').addEventListener('click', () => openOvertimeModal(b.kode));
    document.getElementById('form-verify-return').addEventListener('submit', async (e) => {
      e.preventDefault();
      const retStatus = e.target.querySelector('input[name="ret_status"]:checked').value;
      b.statusKendaraan = retStatus;
      b.jamKembali = document.getElementById('ret-jam-kembali').value;
      b.status = document.getElementById('ret-order-status').value;
      b.catatanPulang = document.getElementById('ret-note').value.trim();
      if (retStatus === 'Sudah Pulang' && b.status === 'Jalan') {
        b.status = 'Selesai';
        const sisa = Math.max(0, b.totalSewa + (b.biayaOvertime || 0) + (b.biayaTambahan || 0) - b.dp);
        if (sisa > 0) addCashflowLocalOnce(b.kode, b.idUnit, 'Pemasukan', 'Pelunasan', sisa, `Pelunasan ${b.kode} (${b.nama})`);
      }
      saveState();
      closeModal();
      renderAll();
      showToast(`Verifikasi ${b.kode} disimpan: ${retStatus}`);
      if (API.hasLiveBackend()) {
        await API.call('update_booking', {
          kode_booking: b.kode, status_kendaraan: b.statusKendaraan, jam_kembali: b.jamKembali,
          status_order: b.status, catatan_pulang: b.catatanPulang
        }, { pin: ui.adminPin });
      }
    });
  }

  function openInvoiceModal(kode) {
    const b = state.bookings.find((x) => x.kode === kode);
    if (!b) return;
    const unit = state.units.find((u) => u.id === b.idUnit);
    const drv = state.drivers.find((d) => d.id === b.idSupir);
    const total = b.totalSewa + (b.biayaOvertime || 0) + (b.biayaTambahan || 0);
    const sisa = Math.max(0, total - b.dp);

    openModal(`
      <div class="flex items-start justify-between mb-4">
        <div>
          <div class="text-xs font-semibold text-teal-700 uppercase">Invoice Ringkas</div>
          <h3 class="text-lg font-extrabold text-slate-900">${esc(b.kode)}</h3>
        </div>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="space-y-2.5 text-sm border rounded-xl p-4 bg-slate-50">
        <div class="flex justify-between"><span class="text-slate-500">Penyewa</span><span class="font-semibold">${esc(b.nama)} (${esc(b.wa)})</span></div>
        <div class="flex justify-between"><span class="text-slate-500">Unit</span><span class="font-semibold">${esc(unit ? unit.nama : b.idUnit)}</span></div>
        <div class="flex justify-between"><span class="text-slate-500">Rute / Tujuan</span><span class="font-semibold">${esc(b.rute)} — ${esc(b.tujuan)}</span></div>
        <div class="flex justify-between"><span class="text-slate-500">Tanggal</span><span class="font-semibold">${formatDateId(b.tglMulai)} s/d ${formatDateId(b.tglSelesai)} (${b.hari} hr)</span></div>
        <div class="flex justify-between"><span class="text-slate-500">Supir</span><span class="font-semibold">${esc(drv ? drv.nama : 'Belum ditentukan')}</span></div>
        <div class="border-t pt-2 flex justify-between"><span class="text-slate-600">Total Sewa</span><span class="font-bold">${rp(b.totalSewa)}</span></div>
        <div class="flex justify-between"><span class="text-slate-600">Overtime (${b.overtimeJam || 0} jam)</span><span class="font-bold">${rp(b.biayaOvertime || 0)}</span></div>
        <div class="flex justify-between"><span class="text-slate-600">Biaya Tambahan</span><span class="font-bold">${rp(b.biayaTambahan || 0)}</span></div>
        <div class="flex justify-between text-teal-800"><span class="font-semibold">Total Tagihan</span><span class="font-extrabold">${rp(total)}</span></div>
        <div class="flex justify-between text-xs text-slate-600"><span>DP Kunci Tanggal</span><span>${rp(b.dp)}</span></div>
        <div class="flex justify-between text-xs font-bold text-slate-900"><span>Sisa Pelunasan</span><span>${rp(sisa)}</span></div>
      </div>
      <div class="mt-4 flex gap-2 justify-end">
        <button type="button" onclick="closeModal()" class="tap-target px-4 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700">Tutup</button>
      </div>
    `);
  }

  function openUnitModal(editId = '') {
    const existing = editId ? state.units.find((u) => u.id === editId) : null;
    openModal(`
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-bold text-slate-900">${existing ? 'Edit Unit Armada' : 'Tambah Unit Armada Baru'}</h3>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-upsert-unit" class="space-y-3">
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Nama Mobil *</label><input id="nu-nama" required value="${esc(existing ? existing.nama : '')}" placeholder="Contoh: Toyota Hiace Premio" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">Plat Nomor</label><input id="nu-plat" value="${esc(existing ? existing.plat : '')}" placeholder="F 1234 XY" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">Kapasitas Kursi</label><input id="nu-kap" type="number" value="${existing ? existing.kapasitas : 14}" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">Tarif Dalam Kota</label><input id="nu-dalam" type="number" value="${existing ? existing.tarifDalam : 1300000}" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">Tarif Antar Kota</label><input id="nu-antar" type="number" value="${existing ? existing.tarifAntar : 1500000}" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        </div>
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Fasilitas Singkat</label><input id="nu-fas" value="${esc(existing ? existing.fasilitas : 'AC Dingin, Audio, Reclining Seat')}" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        <button type="submit" class="tap-target w-full rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm">Simpan Unit</button>
      </form>
    `);
    document.getElementById('form-upsert-unit').addEventListener('submit', async (e) => {
      e.preventDefault();
      const nama = document.getElementById('nu-nama').value.trim();
      if (!nama) return;
      const obj = {
        id: existing ? existing.id : ('U-' + String(Date.now()).slice(-4)),
        nama,
        plat: document.getElementById('nu-plat').value.trim() || 'F 0000 AA',
        kapasitas: Number(document.getElementById('nu-kap').value) || 14,
        tarifDalam: Number(document.getElementById('nu-dalam').value) || 1300000,
        tarifAntar: Number(document.getElementById('nu-antar').value) || 1500000,
        fasilitas: document.getElementById('nu-fas').value.trim(),
        foto: existing ? existing.foto : './images/hiace-commuter.jpg',
        kmTerakhir: existing ? existing.kmTerakhir : 0,
        status: existing ? existing.status : 'Aktif'
      };
      if (existing) Object.assign(existing, obj);
      else state.units.push(obj);
      saveState();
      closeModal();
      renderAll();
      showToast(`Unit ${nama} disimpan!`);
      if (API.hasLiveBackend()) {
        await API.call('upsert_unit', { id_unit: obj.id, nama_mobil: obj.nama, plat_nomor: obj.plat, kapasitas: obj.kapasitas, tarif_dalam_kota: obj.tarifDalam, tarif_antar_kota: obj.tarifAntar, fasilitas: obj.fasilitas, foto_url: obj.foto, status: obj.status }, { pin: ui.adminPin });
      }
    });
  }

  function openAddServiceModal() {
    openModal(`
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-bold text-slate-900">Tambah Pengingat Servis / Pajak</h3>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-add-srv" class="space-y-3">
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
          <select id="ns-unit" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm bg-white">
            ${state.units.map((u) => `<option value="${esc(u.id)}">${esc(u.nama)} (${esc(u.plat)})</option>`).join('')}
          </select>
        </div>
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Jenis</label>
          <select id="ns-jenis" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm bg-white">
            <option>Ganti Oli</option><option>Servis</option><option>Pajak Tahunan</option><option>Pajak 5 Tahun</option><option>KIR</option><option>Asuransi</option>
          </select>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">Jatuh Tempo Tgl</label><input id="ns-tgl" type="date" value="${addDaysIso(todayIso(), 30)}" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">Estimasi Biaya</label><input id="ns-biaya" type="number" value="650000" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        </div>
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Bengkel / Samsat</label><input id="ns-bengkel" placeholder="Auto2000 / Samsat" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        <button type="submit" class="tap-target w-full rounded-xl bg-teal-700 text-white font-bold text-sm">Simpan Pengingat</button>
      </form>
    `);
    document.getElementById('form-add-srv').addEventListener('submit', async (e) => {
      e.preventDefault();
      const obj = {
        id: 'SRV-' + String(Date.now()).slice(-4),
        idUnit: document.getElementById('ns-unit').value,
        jenis: document.getElementById('ns-jenis').value,
        tglTerakhir: todayIso(),
        jatuhTempoTgl: document.getElementById('ns-tgl').value,
        jatuhTempoKm: 0,
        biaya: Number(document.getElementById('ns-biaya').value) || 0,
        bengkel: document.getElementById('ns-bengkel').value.trim(),
        status: 'Terjadwal',
        catatan: ''
      };
      state.services.unshift(obj);
      saveState();
      closeModal();
      renderAll();
      showToast('Pengingat servis/pajak disimpan');
      if (API.hasLiveBackend()) {
        await API.call('upsert_service', { id_unit: obj.idUnit, jenis: obj.jenis, tanggal_terakhir: obj.tglTerakhir, jatuh_tempo_tgl: obj.jatuhTempoTgl, biaya: obj.biaya, bengkel_lokasi: obj.bengkel, status: obj.status }, { pin: ui.adminPin });
      }
    });
  }

  function openAddDriverModal() {
    openModal(`
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-bold text-slate-900">Tambah Data Supir</h3>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-add-driver" class="space-y-3">
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Nama Supir *</label><input id="nd-nama" required placeholder="Contoh: Mas Arif" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Nomor WA *</label><input id="nd-wa" required placeholder="0812..." class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        <button type="submit" class="tap-target w-full rounded-xl bg-teal-700 text-white font-bold text-sm">Simpan Supir</button>
      </form>
    `);
    document.getElementById('form-add-driver').addEventListener('submit', async (e) => {
      e.preventDefault();
      const obj = {
        id: 'D-' + String(Date.now()).slice(-4),
        nama: document.getElementById('nd-nama').value.trim(),
        wa: normalizeWa(document.getElementById('nd-wa').value.trim()),
        status: 'Siap'
      };
      state.drivers.push(obj);
      saveState();
      closeModal();
      renderAll();
      showToast('Supir baru tersimpan');
      if (API.hasLiveBackend()) await API.call('upsert_driver', { nama: obj.nama, no_wa: obj.wa, status: obj.status }, { pin: ui.adminPin });
    });
  }

  function openAddKasModal() {
    openModal(`
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-bold text-slate-900">Catat Transaksi Kas</h3>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <form id="form-add-kas" class="space-y-3">
        <div class="grid grid-cols-2 gap-3">
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">Jenis</label>
            <select id="nk-jenis" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm bg-white"><option value="Pemasukan">Pemasukan</option><option value="Pengeluaran">Pengeluaran</option></select>
          </div>
          <div><label class="block text-xs font-semibold text-slate-700 mb-1">Kategori</label><input id="nk-kat" value="Pelunasan" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        </div>
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Nominal (Rp) *</label><input id="nk-nom" type="number" required placeholder="500000" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        <div><label class="block text-xs font-semibold text-slate-700 mb-1">Keterangan *</label><input id="nk-ket" required placeholder="Contoh: Uang jalan Bandung" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm" /></div>
        <button type="submit" class="tap-target w-full rounded-xl bg-teal-700 text-white font-bold text-sm">Simpan Catatan</button>
      </form>
    `);
    document.getElementById('form-add-kas').addEventListener('submit', async (e) => {
      e.preventDefault();
      const obj = {
        id: 'K-' + String(Date.now()).slice(-4),
        tanggal: todayIso(),
        idUnit: state.units[0]?.id || 'U-001',
        kodeBooking: '',
        jenis: document.getElementById('nk-jenis').value,
        kategori: document.getElementById('nk-kat').value.trim() || 'Lainnya',
        nominal: Number(document.getElementById('nk-nom').value) || 0,
        ket: document.getElementById('nk-ket').value.trim()
      };
      state.cashflow.push(obj);
      saveState();
      closeModal();
      renderAll();
      showToast('Catatan kas disimpan');
      if (API.hasLiveBackend()) {
        await API.call('add_cashflow', { tanggal: obj.tanggal, id_unit: obj.idUnit, jenis: obj.jenis, kategori: obj.kategori, nominal: obj.nominal, keterangan: obj.ket }, { pin: ui.adminPin });
      }
    });
  }

  // ---------- QR, BARCODE, NOTA PNG & E-TICKET ----------
  function getBookingShareLink(kode) {
    const base = (window.location.href || '').split('#')[0].split('?')[0];
    return `${base}#/booking/${kode}`;
  }

  function copyTextSafe(text, okMsg = 'Disalin') {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text));
    } else fallbackCopy(text);
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); showToast('Disalin'); } catch (e) {}
    ta.remove();
  }

  function renderQrInto(containerId, payload, size = 140) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.innerHTML = '';
    if (typeof QRCode !== 'undefined') {
      try {
        new QRCode(el, { text: payload, width: size, height: size, colorDark: '#0f172a', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
        return;
      } catch (e) {}
    }
    const bars = payload.split('').map((ch, i) => `<rect x="${i * 6}" y="0" width="${(ch.charCodeAt(0) % 3) + 1}" height="48" fill="#0f172a"/>`).join('');
    el.innerHTML = `<svg viewBox="0 0 ${Math.max(payload.length * 6, 80)} 48" class="w-40 h-12 mx-auto">${bars}</svg>`;
  }

  function drawBarcodeOnCanvas(ctx, code, x, y, width, height) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, width, height + 18);
    const bars = [2, 1, 2, 1];
    for (let i = 0; i < code.length; i++) {
      const c = code.charCodeAt(i);
      bars.push((c % 3) + 1, ((c >> 2) % 2) + 1, ((c >> 4) % 3) + 1, 1);
    }
    bars.push(2, 1, 2);
    const unitW = width / bars.reduce((a, b) => a + b, 0);
    let cx = x;
    ctx.fillStyle = '#0f172a';
    bars.forEach((b, idx) => {
      if (idx % 2 === 0) ctx.fillRect(cx, y, b * unitW, height);
      cx += b * unitW;
    });
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(code, x + width / 2, y + height + 14);
  }

  function generateNotaDataUrl(booking, qrSourceEl) {
    const unit = state.units.find((u) => u.id === booking.idUnit);
    const otFee = booking.biayaOvertime || 0;
    const extraFee = booking.biayaTambahan || 0;
    const totalBill = booking.totalSewa + otFee + extraFee;
    const sisa = Math.max(0, totalBill - booking.dp);
    const shareLink = getBookingShareLink(booking.kode);

    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 1040;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.fillRect(28, 28, 664, 984);
    ctx.strokeRect(28, 28, 664, 984);

    ctx.fillStyle = '#0f766e';
    ctx.fillRect(28, 28, 664, 132);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = 'bold 30px Inter, Arial, sans-serif';
    ctx.fillText(state.settings.brandName, 56, 80);
    ctx.font = '15px Inter, Arial, sans-serif';
    ctx.fillStyle = '#ccfbf1';
    ctx.fillText('Nota Booking & Verifikasi Armada + Supir', 56, 108);
    ctx.fillText(`WA Admin / Supir: +${normalizeWa(state.settings.adminWa)}`, 56, 132);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.font = '12px Inter, Arial, sans-serif';
    ctx.fillText('KODE BOOKING', 664, 72);
    ctx.font = 'bold 24px monospace';
    ctx.fillText(booking.kode, 664, 102);
    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(`STATUS: ${booking.status.toUpperCase()}`, 664, 128);

    let y = 200;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f766e';
    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.fillText('DETAIL PEMESANAN', 56, y);
    y += 14;
    ctx.strokeStyle = '#e2e8f0';
    ctx.beginPath(); ctx.moveTo(56, y); ctx.lineTo(664, y); ctx.stroke();
    y += 28;

    const rows = [
      ['Penyewa', `${booking.nama} (${booking.wa})`],
      ['Armada', `${unit ? unit.nama : booking.idUnit} (${unit ? unit.kapasitas : 14} Kursi)`],
      ['Jenis Rute', booking.rute],
      ['Tanggal Sewa', `${formatDateId(booking.tglMulai)} s/d ${formatDateId(booking.tglSelesai)} (${booking.hari} hr)`],
      ['Titik Jemput', booking.jemput],
      ['Tujuan', booking.tujuan],
      ['Status Unit', booking.statusKendaraan || 'Belum Jalan'],
      ['Catatan', booking.catatan || '-']
    ];
    rows.forEach(([k, v]) => {
      ctx.fillStyle = '#64748b';
      ctx.font = '15px Inter, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(k, 56, y);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 15px Inter, Arial, sans-serif';
      ctx.textAlign = 'right';
      const val = String(v).length > 40 ? String(v).slice(0, 39) + '…' : String(v);
      ctx.fillText(val, 664, y);
      y += 30;
    });

    y += 14;
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(56, y, 608, 198);
    ctx.strokeStyle = '#cbd5e1';
    ctx.strokeRect(56, y, 608, 198);
    y += 30;

    [
      [`Sewa Dasar (${booking.hari} hari)`, rp(booking.totalSewa)],
      [`Overtime (${booking.overtimeJam || 0} jam)`, rp(otFee)],
      ['Biaya Tambahan (Tol/Parkir/Lain)', rp(extraFee)]
    ].forEach(([k, v]) => {
      ctx.fillStyle = '#475569';
      ctx.font = '15px Inter, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(k, 76, y);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 15px Inter, Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(v, 644, y);
      y += 28;
    });

    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath(); ctx.moveTo(76, y - 6); ctx.lineTo(644, y - 6); ctx.stroke();
    y += 18;
    ctx.fillStyle = '#0f766e';
    ctx.font = 'bold 20px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TOTAL BILL TAGIHAN', 76, y);
    ctx.textAlign = 'right';
    ctx.fillText(rp(totalBill), 644, y);
    y += 28;
    ctx.fillStyle = '#475569';
    ctx.font = '14px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`DP Kunci Tanggal (${state.settings.dpPercent}%)`, 76, y);
    ctx.textAlign = 'right';
    ctx.fillText(rp(booking.dp), 644, y);
    y += 24;
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Sisa Pelunasan', 76, y);
    ctx.textAlign = 'right';
    ctx.fillText(rp(sisa), 644, y);

    y += 58;
    ctx.fillStyle = '#0f766e';
    ctx.font = 'bold 13px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('VERIFIKASI ADMIN (BARCODE & QR CODE)', 56, y);
    y += 18;
    drawBarcodeOnCanvas(ctx, booking.kode, 56, y + 18, 360, 74);

    if (qrSourceEl) {
      const qrCanvas = qrSourceEl.querySelector('canvas');
      const qrImg = qrSourceEl.querySelector('img');
      try {
        if (qrCanvas) ctx.drawImage(qrCanvas, 516, y, 132, 132);
        else if (qrImg && qrImg.complete) ctx.drawImage(qrImg, 516, y, 132, 132);
      } catch (e) {}
    }

    y += 168;
    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 12px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('*Belum termasuk parkir, tol, makan & inap supir.', 56, y);
    y += 22;
    ctx.fillStyle = '#334155';
    ctx.font = '12px Inter, Arial, sans-serif';
    ctx.fillText(`DP Transfer: ${state.settings.rekeningInfo}`, 56, y);
    y += 22;
    ctx.fillStyle = '#0f766e';
    ctx.font = '12px monospace';
    ctx.fillText(`Cek Bill: ${shareLink.length > 74 ? shareLink.slice(0, 73) + '…' : shareLink}`, 56, y);
    return canvas.toDataURL('image/png');
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function shareNotaOneTap(dataUrl, filename, waText, waUrl) {
    try {
      const parts = dataUrl.split(',');
      const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/png';
      const bin = atob(parts[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const file = new File([arr], filename, { type: mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename, text: waText });
        showToast('Nota gambar & teks siap dikirim!');
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    downloadDataUrl(dataUrl, filename);
    showToast('Nota PNG diunduh — silakan lampirkan di chat WA', 'info');
    setTimeout(() => window.open(waUrl, '_blank', 'noopener,noreferrer'), 350);
  }

  function openWaConfirmationModal(booking) {
    const unit = state.units.find((u) => u.id === booking.idUnit);
    const billLink = getBookingShareLink(booking.kode);
    const totalBill = booking.totalSewa + (booking.biayaOvertime || 0) + (booking.biayaTambahan || 0);
    const waText =
`Halo ${state.settings.brandName}, saya kirim booking baru:
Kode Booking: ${booking.kode}
Unit: ${unit ? unit.nama : booking.idUnit}
Rute: ${booking.rute}
Tanggal: ${formatDateId(booking.tglMulai)} s/d ${formatDateId(booking.tglSelesai)} (${booking.hari} hari)
Total Bill Estimasi: ${rp(totalBill)}
Minimal DP (${state.settings.dpPercent}%): ${rp(booking.dp)}

Link Cek Bill Tagihan & Status:
${billLink}

*(Nota gambar dengan barcode verifikasi terlampir)*`;

    const waUrl = `https://wa.me/${normalizeWa(state.settings.adminWa)}?text=${encodeURIComponent(waText)}`;
    openModal(`
      <div class="text-center mb-3">
        <div class="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 mx-auto flex items-center justify-center mb-1.5"><i data-lucide="check" class="w-5 h-5"></i></div>
        <h3 class="text-base sm:text-lg font-extrabold text-slate-900">Nota Gambar Siap (${esc(booking.kode)})</h3>
        <p class="text-[11px] text-slate-500 mt-0.5">Kirim nota gambar ber-QR ke WA Admin, atau pantau lewat link cek bill.</p>
      </div>
      <div id="wa-modal-qr" class="hidden"></div>
      <div class="rounded-xl border border-slate-200 bg-slate-100 p-2 flex justify-center">
        <img id="nota-preview-img" alt="Preview Nota Booking" class="w-full max-w-[280px] h-auto rounded-lg shadow-sm border bg-white" />
      </div>
      <div class="mt-3 rounded-xl border border-teal-200 bg-teal-50 p-2.5 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <div class="text-[10px] font-bold text-teal-800 uppercase">Link Cek Bill Tagihan</div>
          <div class="text-[11px] font-mono text-teal-900 truncate">${esc(billLink)}</div>
        </div>
        <button type="button" id="btn-copy-booking-link" class="px-2.5 py-1.5 rounded-lg bg-white border border-teal-200 text-teal-800 text-[11px] font-bold shrink-0">Salin</button>
      </div>
      <div class="mt-3 space-y-2">
        <button type="button" id="btn-one-tap-send" class="tap-target w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm">
          <i data-lucide="send" class="w-4 h-4"></i> Kirim Nota Gambar + Link (1-Klik)
        </button>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" id="btn-download-nota-png" class="tap-target rounded-xl bg-slate-900 text-white font-semibold text-xs flex items-center justify-center gap-1.5"><i data-lucide="download" class="w-4 h-4"></i> Unduh PNG</button>
          <a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="tap-target rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold text-xs flex items-center justify-center gap-1.5"><i data-lucide="message-circle" class="w-4 h-4"></i> Teks WA Saja</a>
        </div>
      </div>
      <div class="mt-2 grid grid-cols-2 gap-2">
        <button type="button" id="btn-copy-wa-msg" class="tap-target rounded-xl border border-slate-300 text-slate-800 font-semibold text-xs flex items-center justify-center gap-1.5"><i data-lucide="copy" class="w-4 h-4"></i> Salin Teks WA</button>
        <button type="button" id="btn-open-eticket-from-wa" class="tap-target rounded-xl border border-teal-200 bg-teal-50 text-teal-800 font-bold text-xs flex items-center justify-center gap-1.5"><i data-lucide="ticket" class="w-4 h-4"></i> Cek Bill Pelanggan</button>
      </div>
    `);

    renderQrInto('wa-modal-qr', `HIACETRANS|${booking.kode}`, 132);
    let notaUrl = '';
    setTimeout(() => {
      notaUrl = generateNotaDataUrl(booking, document.getElementById('wa-modal-qr'));
      const img = document.getElementById('nota-preview-img');
      if (img) img.src = notaUrl;
    }, 80);

    document.getElementById('btn-one-tap-send').addEventListener('click', () => {
      if (!notaUrl) notaUrl = generateNotaDataUrl(booking, document.getElementById('wa-modal-qr'));
      shareNotaOneTap(notaUrl, `Nota_${booking.kode}.png`, waText, waUrl);
    });
    document.getElementById('btn-download-nota-png').addEventListener('click', () => {
      if (!notaUrl) notaUrl = generateNotaDataUrl(booking, document.getElementById('wa-modal-qr'));
      downloadDataUrl(notaUrl, `Nota_${booking.kode}.png`);
      showToast('Nota PNG diunduh!');
    });
    document.getElementById('btn-copy-wa-msg').addEventListener('click', () => copyTextSafe(waText, 'Teks WA disalin!'));
    document.getElementById('btn-copy-booking-link').addEventListener('click', () => copyTextSafe(billLink, 'Link disalin!'));
    document.getElementById('btn-open-eticket-from-wa').addEventListener('click', () => openCustomerTicketModal(booking.kode));
  }

  function openCustomerTicketModal(prefillKode = '') {
    const targetKode = prefillKode || (state.bookings[0]?.kode || '');
    openModal(`
      <div class="flex items-start justify-between mb-4">
        <div>
          <div class="text-xs font-semibold text-teal-700 uppercase">Cek Status &amp; E-Ticket Pelanggan</div>
          <h3 class="text-lg font-extrabold text-slate-900">Link Kode Booking &amp; Bill</h3>
        </div>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="flex gap-2 mb-4">
        <input id="ticket-search-kode" type="text" value="${esc(targetKode)}" placeholder="Masukkan kode (mis. BK-DEMO-01)" class="tap-target flex-1 rounded-xl border border-slate-300 px-3 text-sm font-mono uppercase" />
        <button id="btn-ticket-lookup" type="button" class="tap-target px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold shrink-0">Cek</button>
      </div>
      <div id="ticket-result-area"></div>
    `);

    async function drawTicket(kode) {
      const box = document.getElementById('ticket-result-area');
      const clean = String(kode || '').trim().toUpperCase();
      let b = state.bookings.find((x) => x.kode.toUpperCase() === clean);

      if (!b && API.hasLiveBackend() && clean) {
        box.innerHTML = '<div class="py-6 text-center text-xs text-slate-400">Mencari data booking...</div>';
        const r = await API.call('get_booking_public', { kode: clean }, { method: 'GET' });
        if (r && r.success && r.data) {
          b = mapBackendBooking(r.data);
          b.namaUnitLive = r.data.nama_unit;
        }
      }

      if (!b) {
        box.innerHTML = `<div class="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-sm text-slate-500">Kode booking <strong>${esc(clean || '-')}</strong> tidak ditemukan.</div>`;
        return;
      }

      const unit = state.units.find((u) => u.id === b.idUnit);
      const totalBill = b.totalSewa + (b.biayaOvertime || 0) + (b.biayaTambahan || 0);
      const sisa = Math.max(0, totalBill - b.dp);
      const shareLink = getBookingShareLink(b.kode);

      box.innerHTML = `
        <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div><div class="text-xs text-slate-500">Kode Booking</div><div class="font-mono font-extrabold text-base text-slate-900">${esc(b.kode)}</div></div>
            <div class="flex flex-wrap gap-1.5">
              <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${STATUS_STYLES[b.status] || ''}">${esc(b.status)}</span>
              <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${getReturnBadgeClass(b.statusKendaraan)}">${esc(b.statusKendaraan || 'Belum Jalan')}</span>
            </div>
          </div>
          <div class="flex flex-col sm:flex-row items-center gap-4 bg-white border border-slate-200 rounded-xl p-3">
            <div id="customer-ticket-qr" class="shrink-0 p-1.5 bg-white border border-slate-200 rounded-lg"></div>
            <div class="text-xs space-y-1 flex-1 min-w-0">
              <div class="font-bold text-slate-900">${esc(b.nama)}</div>
              <div class="text-slate-600">${esc(b.namaUnitLive || (unit ? unit.nama : b.idUnit))} • ${esc(b.rute)}</div>
              <div class="text-slate-600">${formatDateId(b.tglMulai)} s/d ${formatDateId(b.tglSelesai)} (${b.hari} hr)</div>
              <div class="text-slate-500">Jemput: ${esc(b.jemput)} → ${esc(b.tujuan)}</div>
            </div>
          </div>
          <div class="bg-white border border-slate-200 rounded-xl p-3 text-xs space-y-1.5">
            <div class="flex justify-between"><span class="text-slate-600">Sewa Dasar (${b.hari} hr)</span><span class="font-semibold">${rp(b.totalSewa)}</span></div>
            <div class="flex justify-between"><span class="text-slate-600">Overtime (${b.overtimeJam || 0} jam)</span><span class="font-semibold">${rp(b.biayaOvertime || 0)}</span></div>
            <div class="flex justify-between"><span class="text-slate-600">Biaya Tambahan</span><span class="font-semibold">${rp(b.biayaTambahan || 0)}</span></div>
            <div class="border-t pt-1.5 flex justify-between text-sm font-extrabold text-teal-800"><span>Total Bill</span><span>${rp(totalBill)}</span></div>
            <div class="flex justify-between text-slate-600"><span>DP (${state.settings.dpPercent}%)</span><span>- ${rp(b.dp)}</span></div>
            <div class="flex justify-between font-bold text-slate-900"><span>Sisa Pelunasan</span><span>${rp(sisa)}</span></div>
          </div>
          <div class="flex items-center gap-2 bg-teal-50 border border-teal-200 rounded-xl p-2.5">
            <div class="flex-1 min-w-0"><div class="text-[10px] font-semibold text-teal-800 uppercase">Link Khusus Booking</div><div class="text-[11px] font-mono text-teal-900 truncate">${esc(shareLink)}</div></div>
            <button type="button" id="btn-ticket-copy-link" class="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold shrink-0">Salin</button>
          </div>
          <button type="button" id="btn-ticket-download-png" class="tap-target w-full rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1.5">
            <i data-lucide="download" class="w-4 h-4"></i> Unduh Nota Gambar (Barcode + QR)
          </button>
        </div>
      `;
      renderQrInto('customer-ticket-qr', `HIACETRANS|${b.kode}`, 112);
      document.getElementById('btn-ticket-copy-link').addEventListener('click', () => copyTextSafe(shareLink, 'Link disalin!'));
      document.getElementById('btn-ticket-download-png').addEventListener('click', () => {
        downloadDataUrl(generateNotaDataUrl(b, document.getElementById('customer-ticket-qr')), `Nota_${b.kode}.png`);
        showToast('Nota PNG diunduh!');
      });
    }

    drawTicket(targetKode);
    document.getElementById('btn-ticket-lookup').addEventListener('click', () => drawTicket(document.getElementById('ticket-search-kode').value));
  }

  // ---------- AI ASISTEN PELANGGAN ----------
  function renderAiChat() {
    const limit = Number(state.settings.aiChatLimit || 0);
    const left = limit > 0 ? Math.max(0, limit - ui.aiSessionCount) : '∞';
    document.getElementById('ai-chat-quota-label').textContent = limit > 0
      ? `Sisa ${left} dari ${limit} tanya jawab sesi ini`
      : 'Siap membantu info unit & harga';

    const box = document.getElementById('ai-chat-messages');
    box.innerHTML = ui.aiHistory.map((m) => `
      <div class="flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}">
        <div class="max-w-[85%] rounded-2xl px-3 py-2 leading-relaxed ${
          m.role === 'user'
            ? 'bg-teal-700 text-white rounded-br-xs'
            : 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs shadow-2xs'
        }">${esc(m.text)}</div>
      </div>
    `).join('');
    box.scrollTop = box.scrollHeight;
  }

  function simulateLocalAiReply(q) {
    const low = q.toLowerCase();
    const u = state.units[0] || {};
    if (/tarif|harga|biaya|sewa/.test(low)) {
      return `Untuk ${u.nama || 'Toyota Hiace Commuter'} (${u.kapasitas || 14} kursi), tarif Dalam Kota ${rp(u.tarifDalam)}/hari dan Antar Kota ${rp(u.tarifAntar)}/hari. Sudah termasuk unit, supir, dan BBM standar. DP ${state.settings.dpPercent}% untuk kunci tanggal.`;
    }
    if (/overtime|telat|jam|paket|tol|parkir|makan/.test(low)) {
      return `Batas kembali jam 12.00 siang (toleransi 30 menit). Overtime ${state.settings.overtimePercent}%/jam, dan ≥ 4 jam dihitung 1 hari penuh. Biaya di luar paket: tol, parkir, makan supir (Rp 50–75 rb/hr), dan inap supir (Rp 100–150 rb/mlm).`;
    }
    if (/kosong|tanggal|jadwal|tersedia/.test(low)) {
      const locked = state.bookings.filter((b) => b.status === 'DP Masuk' || b.status === 'Jalan').map((b) => `${formatDateId(b.tglMulai)}–${formatDateId(b.tglSelesai)}`);
      return locked.length
        ? `Tanggal yang sudah terisi: ${locked.join(', ')}. Selain tanggal tersebut di kalender hijau masih kosong dan bisa langsung dipesan!`
        : 'Saat ini seluruh tanggal terdekat masih kosong! Silakan pilih tanggal hijau di kalender.';
    }
    return `Kami melayani sewa ${u.nama || 'Hiace'} dengan supir (tidak lepas kunci). Silakan pilih tanggal di kalender atau hubungi WA Admin +${normalizeWa(state.settings.adminWa)} untuk konsultasi rute.`;
  }

  async function sendAiQuestion(questionText) {
    const q = String(questionText || '').trim();
    if (!q) return;
    const limit = Number(state.settings.aiChatLimit || 0);
    if (limit > 0 && ui.aiSessionCount >= limit) {
      showToast(`Batas ${limit} pertanyaan sesi ini tercapai`, 'info');
      ui.aiHistory.push({ role: 'bot', text: `Batas ${limit} pertanyaan sesi ini sudah tercapai. Silakan klik tombol WA Admin untuk tanya langsung ya!` });
      renderAiChat();
      return;
    }

    ui.aiHistory.push({ role: 'user', text: q });
    ui.aiSessionCount++;
    sessionStorage.setItem(CFG.AI_SESSION_KEY || 'hiacetrans_ai_session_count', String(ui.aiSessionCount));
    renderAiChat();

    let reply = '';
    if (API.hasLiveBackend()) {
      ui.aiHistory.push({ role: 'bot', text: 'Sedang mengetik...' });
      renderAiChat();
      const res = await API.call('ai_chat', { question: q, sessionCount: ui.aiSessionCount - 1 });
      ui.aiHistory.pop();
      reply = (res && res.success && res.data && res.data.jawaban) ? res.data.jawaban : simulateLocalAiReply(q);
    } else {
      reply = simulateLocalAiReply(q);
    }

    ui.aiHistory.push({ role: 'bot', text: reply });
    renderAiChat();
  }

  // ---------- MODE SWITCHING & ADMIN PIN ----------
  async function enterAdminMode_() {
    switchMode('admin');
    await syncAdminDashboard();
    const aiPanel = document.getElementById('panel-ai-setup');
    if (window.AiSetup && aiPanel) {
      window.AiSetup.pasang(aiPanel, {
        api: (aksi, data) => API.call(aksi, data, { pin: ui.adminPin }),
        toast: showToast,
        saatBerubah: () => syncFromServer()
      });
    }
  }

  function openAdminPinModal() {
    if (ui.adminPin) {
      enterAdminMode_();
      return;
    }
    openModal(`
      <div class="flex items-center justify-between mb-3">
        <div>
          <div class="text-xs font-semibold text-teal-700 uppercase">Akses Terbatas</div>
          <h3 class="text-base font-extrabold text-slate-900">Masukkan PIN Pengelola</h3>
        </div>
        <button type="button" onclick="closeModal()" class="p-1.5 rounded-lg hover:bg-slate-100"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <p class="text-xs text-slate-500 mb-3">${API.hasLiveBackend() ? 'Masukkan PIN Admin yang tersimpan di server GAS.' : 'Mode Demo: PIN default adalah <strong>123456</strong>.'}</p>
      <form id="form-admin-pin" class="space-y-3">
        <input id="input-admin-pin" type="password" inputmode="numeric" required placeholder="PIN Admin (mis. 123456)" class="tap-target w-full rounded-xl border border-slate-300 px-3 text-sm text-center font-mono tracking-widest" />
        <button type="submit" class="tap-target w-full rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm">Masuk Panel Admin</button>
      </form>
    `);
    setTimeout(() => document.getElementById('input-admin-pin')?.focus(), 80);

    document.getElementById('form-admin-pin').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pin = document.getElementById('input-admin-pin').value.trim();
      if (API.hasLiveBackend()) {
        const res = await API.call('admin_login', { pin });
        if (!res || !res.success) return showToast((res && res.message) || 'PIN salah', 'error');
      } else if (pin !== '123456') {
        return showToast('PIN salah (Demo: 123456)', 'error');
      }
      ui.adminPin = pin;
      sessionStorage.setItem('hiacetrans_admin_pin', pin);
      closeModal();
      await enterAdminMode_();
    });
  }

  function switchMode(mode) {
    ui.mode = mode;
    const isCust = mode === 'customer';
    document.getElementById('view-customer').classList.toggle('hidden', !isCust);
    document.getElementById('view-admin').classList.toggle('hidden', isCust);
    document.getElementById('btn-back-to-customer').classList.toggle('hidden', isCust);
    document.getElementById('btn-back-to-customer').classList.toggle('flex', !isCust);
    document.getElementById('btn-open-ai-chat').classList.toggle('hidden', !isCust);
    if (!isCust) document.getElementById('ai-chat-panel').classList.add('hidden');
    renderAll();
  }

  function switchAdminTab(tab) {
    ui.adminTab = tab;
    document.querySelectorAll('.admin-tab').forEach((btn) => {
      const active = btn.getAttribute('data-admin-tab') === tab;
      btn.className = active
        ? 'admin-tab px-4 py-2.5 text-sm font-semibold rounded-t-xl border-b-2 border-teal-700 text-teal-800 bg-white whitespace-nowrap flex items-center gap-2'
        : 'admin-tab px-4 py-2.5 text-sm font-semibold rounded-t-xl border-b-2 border-transparent text-slate-600 hover:text-slate-900 whitespace-nowrap flex items-center gap-2';
    });
    document.querySelectorAll('.admin-panel').forEach((p) => p.classList.add('hidden'));
    document.getElementById(`admin-panel-${tab}`).classList.remove('hidden');
  }

  function renderAll() {
    renderBrand();
    renderCustomerFleet();
    renderCalendar();
    updateBookingSummary();
    renderAdminOverview();
    renderAdminBookings();
    renderAdminFleet();
    renderAdminServices();
    renderAdminFinance();
    renderSettingsForm();
    renderAiChat();
    if (window.lucide) lucide.createIcons();
  }

  // ---------- EVENT BINDINGS & PARALLAX ----------
  let tickingScroll = false;
  window.addEventListener('scroll', () => {
    if (!tickingScroll) {
      requestAnimationFrame(() => {
        document.documentElement.style.setProperty('--scroll-y', `${Math.min(window.scrollY, 600)}px`);
        tickingScroll = false;
      });
      tickingScroll = true;
    }
  }, { passive: true });

  document.getElementById('btn-header-cek-booking').addEventListener('click', () => openCustomerTicketModal());
  document.getElementById('btn-footer-admin').addEventListener('click', openAdminPinModal);
  document.getElementById('btn-back-to-customer').addEventListener('click', () => switchMode('customer'));
  document.getElementById('btn-admin-verify-scan').addEventListener('click', openAdminScanModal);
  document.getElementById('btn-scroll-booking').addEventListener('click', () => document.getElementById('booking-section').scrollIntoView({ behavior: 'smooth' }));
  document.getElementById('btn-goto-bookings').addEventListener('click', () => switchAdminTab('bookings'));
  document.getElementById('btn-goto-service').addEventListener('click', () => switchAdminTab('service'));

  document.querySelectorAll('.admin-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchAdminTab(btn.getAttribute('data-admin-tab')));
  });

  document.getElementById('route-dalam').addEventListener('click', () => { ui.route = 'Dalam Kota'; updateBookingSummary(); });
  document.getElementById('route-antar').addEventListener('click', () => { ui.route = 'Antar Kota'; updateBookingSummary(); });

  document.getElementById('input-tgl-mulai').addEventListener('change', (e) => {
    const eEl = document.getElementById('input-tgl-selesai');
    if (eEl.value < e.target.value) eEl.value = e.target.value;
    renderCalendar();
    updateBookingSummary();
  });
  document.getElementById('input-tgl-selesai').addEventListener('change', () => {
    renderCalendar();
    updateBookingSummary();
  });

  document.getElementById('cal-prev-month').addEventListener('click', () => {
    ui.calMonth--;
    if (ui.calMonth < 0) { ui.calMonth = 11; ui.calYear--; }
    renderCalendar();
  });
  document.getElementById('cal-next-month').addEventListener('click', () => {
    ui.calMonth++;
    if (ui.calMonth > 11) { ui.calMonth = 0; ui.calYear++; }
    renderCalendar();
  });

  document.getElementById('admin-booking-search').addEventListener('input', (e) => {
    ui.bookingSearch = e.target.value;
    renderAdminBookings();
  });

  document.getElementById('btn-open-add-unit').addEventListener('click', () => openUnitModal(''));
  document.getElementById('btn-open-qr-poster').addEventListener('click', openQrPosterModal);
  document.getElementById('btn-open-add-service').addEventListener('click', openAddServiceModal);
  document.getElementById('btn-open-add-driver').addEventListener('click', openAddDriverModal);
  document.getElementById('btn-open-add-kas').addEventListener('click', openAddKasModal);
  document.getElementById('modal-overlay').addEventListener('click', (e) => { if (e.target.id === 'modal-overlay') closeModal(); });

  // AI Chat Widget
  const toggleAiPanel = (show) => {
    ui.aiChatOpen = show;
    document.getElementById('ai-chat-panel').classList.toggle('hidden', !show);
    if (show) {
      renderAiChat();
      document.getElementById('ai-chat-input')?.focus();
    }
  };
  document.getElementById('btn-open-ai-chat').addEventListener('click', () => toggleAiPanel(!ui.aiChatOpen));
  document.getElementById('btn-hero-ask-ai').addEventListener('click', () => toggleAiPanel(true));
  document.getElementById('btn-close-ai-chat').addEventListener('click', () => toggleAiPanel(false));
  document.querySelectorAll('[data-ai-quick]').forEach((btn) => {
    btn.addEventListener('click', () => sendAiQuestion(btn.getAttribute('data-ai-quick')));
  });
  document.getElementById('ai-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('ai-chat-input');
    const txt = inp.value.trim();
    if (!txt) return;
    inp.value = '';
    sendAiQuestion(txt);
  });

  // Booking Form Submit
  document.getElementById('booking-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nama = document.getElementById('input-nama').value.trim();
    const wa = normalizeWa(document.getElementById('input-wa').value.trim());
    const jemput = document.getElementById('input-jemput').value.trim();
    const tujuan = document.getElementById('input-tujuan').value.trim();
    const tglMulai = document.getElementById('input-tgl-mulai').value;
    const tglSelesai = document.getElementById('input-tgl-selesai').value;
    const catatan = document.getElementById('input-catatan').value.trim();

    if (!nama || !wa || !jemput || !tujuan || !tglMulai || !tglSelesai) {
      return showToast('Mohon lengkapi semua kolom wajib (*)', 'error');
    }
    if (hasRangeConflict(tglMulai, tglSelesai, ui.selectedUnitId)) {
      return showToast('Tanggal yang dipilih sudah terbooking', 'error');
    }

    const btn = document.getElementById('btn-submit-booking');
    btn.disabled = true;

    let buktiDpUrl = '';
    const fileDp = document.getElementById('input-bukti-dp').files[0];
    if (fileDp) {
      try {
        const b64 = await API.compressImageToBase64(fileDp);
        if (API.hasLiveBackend()) {
          const up = await API.call('upload_file', { base64: b64, filename: `dp_${Date.now()}.jpg` });
          if (up && up.success) buktiDpUrl = up.data.file_url;
        } else {
          buktiDpUrl = b64;
        }
      } catch (err) {}
    }

    const unit = state.units.find((u) => u.id === ui.selectedUnitId) || state.units[0];
    const hari = diffDaysInclusive(tglMulai, tglSelesai);
    const rate = ui.route === 'Dalam Kota' ? unit.tarifDalam : unit.tarifAntar;
    const totalSewa = hari * rate;
    const dp = Math.round(totalSewa * (state.settings.dpPercent / 100));

    let newBooking = {
      kode: 'BK-' + String(Date.now()).slice(-6),
      idUnit: unit.id, nama, wa, rute: ui.route, tglMulai, tglSelesai, hari,
      jemput, tujuan, totalSewa, dp, buktiDpUrl,
      overtimeJam: 0, biayaOvertime: 0, biayaTambahan: 0,
      status: 'Menunggu DP', statusKendaraan: 'Belum Jalan', idSupir: '', catatan
    };

    if (API.hasLiveBackend()) {
      const res = await API.call('create_booking', {
        id_unit: unit.id, nama_penyewa: nama, no_wa: wa, jenis_rute: ui.route,
        tgl_mulai: tglMulai, tgl_selesai: tglSelesai, titik_jemput: jemput,
        tujuan, bukti_dp_url: buktiDpUrl, catatan
      });
      if (!res || !res.success) {
        btn.disabled = false;
        return showToast((res && res.message) || 'Gagal menyimpan booking', 'error');
      }
      if (res.data && res.data.booking) newBooking = mapBackendBooking(res.data.booking);
    }

    state.bookings.unshift(newBooking);
    saveState();
    renderAll();
    e.target.reset();
    document.getElementById('input-tgl-mulai').value = tglMulai;
    document.getElementById('input-tgl-selesai').value = tglSelesai;
    updateBookingSummary();
    btn.disabled = false;
    openWaConfirmationModal(newBooking);
  });

  // Settings Form Submit
  document.getElementById('settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    state.settings.brandName = document.getElementById('set-brand').value.trim() || 'HiaceTrans';
    state.settings.adminWa = normalizeWa(document.getElementById('set-wa').value.trim() || '6287865505110');
    state.settings.dpPercent = Number(document.getElementById('set-dp').value) || 30;
    state.settings.overtimePercent = Number(document.getElementById('set-ot').value) || 10;
    state.settings.aiChatLimit = Number(document.getElementById('set-ai-limit').value) || 0;
    state.settings.rekeningInfo = document.getElementById('set-rekening').value.trim();
    state.settings.durasiText = document.getElementById('set-durasi').value.trim();
    state.settings.notifWaAktif = document.getElementById('set-wa-aktif').checked;

    const fonnteToken = document.getElementById('set-fonnte-token').value.trim();
    const newPin = document.getElementById('set-pin').value.trim();
    saveState();
    renderAll();

    if (API.hasLiveBackend()) {
      const res = await API.call('update_settings', {
        ...state.settings,
        fonnteToken: fonnteToken || undefined,
        newAdminPin: newPin || undefined
      }, { pin: ui.adminPin });
      if (res && res.success && newPin) {
        ui.adminPin = newPin;
        sessionStorage.setItem('hiacetrans_admin_pin', newPin);
      }
    }
    showToast('Pengaturan berhasil disimpan!');
  });

  document.getElementById('btn-test-fonnte').addEventListener('click', async () => {
    if (!API.hasLiveBackend()) return showToast('Mode Demo: Tes WA Fonnte aktif setelah terhubung ke GAS', 'info');
    const res = await API.call('test_wa_fonnte', { target: state.settings.adminWa }, { pin: ui.adminPin });
    toastOrErr(res);
  });

  function toastOrErr(res) {
    showToast((res && res.message) || 'Selesai', res && res.success ? 'success' : 'error');
  }

  // ---------- PWA INSTALL & SERVICE WORKER ----------
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = document.getElementById('btn-install-pwa');
    btn.classList.remove('hidden');
    btn.classList.add('flex');
    btn.onclick = async () => {
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      btn.classList.add('hidden');
    };
  });

  // ---------- INIT ----------
  const tStr = todayIso();
  document.getElementById('input-tgl-mulai').min = tStr;
  document.getElementById('input-tgl-selesai').min = tStr;
  document.getElementById('input-tgl-mulai').value = addDaysIso(tStr, 1);
  document.getElementById('input-tgl-selesai').value = addDaysIso(tStr, 1);

  renderAll();
  syncFromServer();

  if (window.location.hash && window.location.hash.startsWith('#/booking/')) {
    const k = decodeURIComponent(window.location.hash.replace('#/booking/', ''));
    if (k) openCustomerTicketModal(k);
  }
})();
