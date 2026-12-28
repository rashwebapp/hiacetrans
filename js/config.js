/**
 * Konfigurasi Aplikasi HiaceTrans
 * Kosongkan GAS_URL untuk menjalankan Mode Demo Simulasi Lokal (tanpa server).
 * Isi GAS_URL dengan URL Web App Google Apps Script (/exec) saat sudah di-deploy.
 */
window.HIACETRANS_CONFIG = {
  APP_NAME: 'HiaceTrans',
  GAS_URL: 'https://script.google.com/macros/s/AKfycbxvP-MElzCnLXCxxAAfASyduXOGtzx7luad1CahAQJZ3e245oH4EV8Jd3cUkNVyLFUETg/exec',
  DEFAULT_WA: '6287865505110',
  STORAGE_KEY: 'hiacetrans_v2_state',
  SWR_PREFIX: 'hiacetrans_swr_',
  AI_SESSION_KEY: 'hiacetrans_ai_session_count'
};
