/**
 * ============================================================================
 * api.js — GAS Pure REST API Client + SWR + Deduplikasi + Mode Demo Fallback
 * Mengikuti pola gas-pro-api, gas-scale-turbo, dan gas-instant-ux
 * ============================================================================
 */
(function (global) {
  const CFG = global.HIACETRANS_CONFIG || {};
  const _inflight = {};
  let _writeEpoch = 0;

  function hasLiveBackend() {
    return Boolean(CFG.GAS_URL && CFG.GAS_URL.trim().startsWith('https://'));
  }

  function swrGet(key) {
    try {
      const raw = localStorage.getItem((CFG.SWR_PREFIX || 'ht_swr_') + key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function swrSet(key, val) {
    try {
      localStorage.setItem((CFG.SWR_PREFIX || 'ht_swr_') + key, JSON.stringify({ ts: Date.now(), val }));
    } catch (e) {}
  }

  async function rawCall(action, data, opts = {}) {
    const url = CFG.GAS_URL.trim();
    const isRead = /^(get|list|fetch|read|ping)/i.test(action) && !opts.pin;

    if (isRead && opts.method === 'GET') {
      const qs = new URLSearchParams({ action, ...(data || {}) }).toString();
      const resp = await fetch(`${url}?${qs}`, { method: 'GET' });
      return resp.json();
    }

    // POST tanpa custom header agar bebas CORS preflight di GAS
    const payload = { action, data: data || {} };
    if (opts.pin) payload.pin = opts.pin;

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const json = await resp.json();

    // Drain antrean notifikasi WA di background jika ada (non-blocking)
    if (json && json.data && json.data.nq > 0) {
      setTimeout(() => {
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'drain_notif', data: {} })
        }).catch(() => {});
      }, 250);
    }
    return json;
  }

  async function call(action, data = {}, opts = {}) {
    if (!hasLiveBackend()) {
      return { success: false, demoMode: true, message: 'Mode simulasi lokal aktif' };
    }

    const isRead = /^(get|list|fetch|read|ai\.list|ai\.katalog)/i.test(action);
    if (!isRead) {
      _writeEpoch++;
      return rawCall(action, data, opts);
    }

    const k = `${_writeEpoch}|${action}|${JSON.stringify(data || {})}`;
    if (_inflight[k]) return _inflight[k];

    const p = rawCall(action, data, opts);
    _inflight[k] = p;
    p.then(
      () => delete _inflight[k],
      () => delete _inflight[k]
    );
    return p;
  }

  // Kompresi gambar di browser sebelum upload ke Google Drive
  function compressImageToBase64(file, maxWidth = 1000, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format gambar tidak valid'));
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  global.HiaceAPI = {
    hasLiveBackend,
    call,
    swrGet,
    swrSet,
    compressImageToBase64
  };
})(window);
