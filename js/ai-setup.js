/**
 * ============================================================================
 * js/ai-setup.js — Komponen UI Pengaturan Multi-Penyedia AI (setup-ai-api)
 * Tanpa library eksternal; mendukung dropdown model dinamis, kunci tersamar,
 * urutan prioritas, uji koneksi, dan fallback Demo Mode.
 * ============================================================================
 */
(function (global) {
  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  async function pasang(container, opts) {
    if (!container) return;
    const api = opts.api;
    const toast = opts.toast || ((m) => alert(m));
    const saatBerubah = opts.saatBerubah || (() => {});

    container.innerHTML = '<div class="text-xs text-slate-400 py-4">Memuat daftar penyedia AI...</div>';

    let daftar = [];
    const res = await api('ai.list');
    if (res && res.success && res.data && Array.isArray(res.data.daftar)) {
      daftar = res.data.daftar;
    } else {
      // Fallback tampilan saat Mode Demo Lokal
      daftar = [
        { id_ai: 'gemini', nama: 'Google Gemini', model: 'gemini-flash-latest', urutan: 1, aktif: 'YA', punya_kunci: false, kunci_samaran: '', catatan: 'Gratis (Google AI Studio)', kunciUrl: 'https://aistudio.google.com/apikey' },
        { id_ai: 'groq', nama: 'Groq', model: 'llama-3.3-70b-versatile', urutan: 2, aktif: 'YA', punya_kunci: false, kunci_samaran: '', catatan: 'Sangat cepat', kunciUrl: 'https://console.groq.com/keys' },
        { id_ai: 'openrouter', nama: 'OpenRouter', model: 'openrouter/free', urutan: 3, aktif: 'YA', punya_kunci: false, kunci_samaran: '', catatan: 'Model :free terbatas', kunciUrl: 'https://openrouter.ai/settings/keys' },
        { id_ai: 'mistral', nama: 'Mistral AI', model: 'mistral-small-latest', urutan: 4, aktif: 'YA', punya_kunci: false, kunci_samaran: '', catatan: 'Tier gratis', kunciUrl: 'https://console.mistral.ai/api-keys' }
      ];
    }

    function render() {
      container.innerHTML = daftar.map((p, idx) => `
        <div class="rounded-xl border border-slate-200 bg-slate-50/70 p-4 mb-3 space-y-3" data-ai-card="${esc(p.id_ai)}">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="w-6 h-6 rounded-lg bg-teal-700 text-white text-xs font-bold flex items-center justify-center">${idx + 1}</span>
              <div>
                <div class="font-bold text-sm text-slate-900">${esc(p.nama)}</div>
                <div class="text-[11px] text-slate-500">${esc(p.catatan)}</div>
              </div>
            </div>
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${p.punya_kunci ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                ${p.punya_kunci ? 'Kunci Tersimpan' : 'Belum Ada Kunci'}
              </span>
              ${p.jeda_kuota ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">Jeda Kuota</span>' : ''}
              <button type="button" data-ai-up="${esc(p.id_ai)}" ${idx === 0 ? 'disabled' : ''} class="px-2 py-1 rounded-lg border bg-white text-xs disabled:opacity-40" title="Naikkan prioritas">↑</button>
              <button type="button" data-ai-down="${esc(p.id_ai)}" ${idx === daftar.length - 1 ? 'disabled' : ''} class="px-2 py-1 rounded-lg border bg-white text-xs disabled:opacity-40" title="Turunkan prioritas">↓</button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[11px] font-semibold text-slate-600 mb-1">Model Aktif</label>
              <div class="flex gap-1.5">
                <select data-ai-model="${esc(p.id_ai)}" class="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                  <option value="${esc(p.model)}">${esc(p.model)}</option>
                </select>
                <button type="button" data-ai-refresh="${esc(p.id_ai)}" class="px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold" title="Muat daftar model terbaru">↻</button>
              </div>
            </div>
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="text-[11px] font-semibold text-slate-600">API Key ${p.kunci_samaran ? `(${esc(p.kunci_samaran)})` : ''}</label>
                ${p.kunciUrl ? `<a href="${esc(p.kunciUrl)}" target="_blank" rel="noopener" class="text-[10px] font-semibold text-teal-700 hover:underline">Ambil Kunci ↗</a>` : ''}
              </div>
              <div class="flex gap-1.5">
                <input type="password" data-ai-key-input="${esc(p.id_ai)}" placeholder="Tempel API Key baru..." class="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs" />
                <button type="button" data-ai-save-key="${esc(p.id_ai)}" class="px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold">Simpan</button>
                <button type="button" data-ai-test="${esc(p.id_ai)}" class="px-2.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold">Uji</button>
              </div>
            </div>
          </div>
        </div>
      `).join('');

      container.querySelectorAll('[data-ai-save-key]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-ai-save-key');
          const inp = container.querySelector(`[data-ai-key-input="${id}"]`);
          const kunci = (inp && inp.value || '').trim();
          if (!kunci) return toast('Masukkan API Key terlebih dahulu', 'error');
          const r = await api('ai.kunci', { id_ai: id, kunci });
          if (r && r.demoMode) return toast('Mode Demo: API Key akan tersimpan saat terhubung ke GAS', 'info');
          if (r && r.success) {
            toast(r.message || 'Kunci disimpan');
            saatBerubah();
            pasang(container, opts);
          } else {
            toast((r && r.message) || 'Gagal menyimpan kunci', 'error');
          }
        });
      });

      container.querySelectorAll('[data-ai-refresh]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-ai-refresh');
          const sel = container.querySelector(`[data-ai-model="${id}"]`);
          const r = await api('ai.model', { id_ai: id, segar: true });
          if (r && r.demoMode) return toast('Mode Demo: Daftar model live aktif setelah terhubung ke GAS', 'info');
          if (r && r.success && r.data) {
            const items = [...(r.data.rekomendasi || []), ...(r.data.semua || [])];
            const uniq = [];
            const seen = new Set();
            items.forEach((m) => { if (!seen.has(m.id)) { seen.add(m.id); uniq.push(m); } });
            if (uniq.length && sel) {
              const cur = sel.value;
              sel.innerHTML = uniq.map((m) => `<option value="${esc(m.id)}" ${m.id === cur ? 'selected' : ''}>${esc(m.nama || m.id)}${m.gratis ? ' (Gratis)' : ''}</option>`).join('');
              toast(`Dimuat ${uniq.length} model untuk ${id}`);
            }
          }
        });
      });

      container.querySelectorAll('[data-ai-model]').forEach((sel) => {
        sel.addEventListener('change', async () => {
          const id = sel.getAttribute('data-ai-model');
          const r = await api('ai.simpan', { id_ai: id, model: sel.value });
          if (r && r.success) {
            toast(`Model ${id} diubah ke ${sel.value}`);
            saatBerubah();
          }
        });
      });

      container.querySelectorAll('[data-ai-test]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-ai-test');
          const sel = container.querySelector(`[data-ai-model="${id}"]`);
          btn.disabled = true;
          const r = await api('ai.uji', { id_ai: id, model: sel ? sel.value : '' });
          btn.disabled = false;
          if (r && r.demoMode) return toast('Mode Demo: Hubungkan ke GAS untuk uji koneksi live', 'info');
          toast((r && r.message) || 'Selesai uji', r && r.success ? 'success' : 'error');
        });
      });

      const swapOrder = async (id, dir) => {
        const idx = daftar.findIndex((x) => x.id_ai === id);
        const target = idx + dir;
        if (idx < 0 || target < 0 || target >= daftar.length) return;
        const a = daftar[idx], b = daftar[target];
        daftar[idx] = b; daftar[target] = a;
        render();
        await api('ai.simpan', { id_ai: a.id_ai, urutan: target + 1 });
        await api('ai.simpan', { id_ai: b.id_ai, urutan: idx + 1 });
      };

      container.querySelectorAll('[data-ai-up]').forEach((b) => b.addEventListener('click', () => swapOrder(b.getAttribute('data-ai-up'), -1)));
      container.querySelectorAll('[data-ai-down]').forEach((b) => b.addEventListener('click', () => swapOrder(b.getAttribute('data-ai-down'), 1)));
    }

    render();
  }

  global.AiSetup = { pasang };
})(window);
