/* ─────────────────────────────────────────────────────────────────────────────
   AMI — Agentic Management Intelligence
   Kodegiri · Agent Operasional Manajemen
───────────────────────────────────────────────────────────────────────────── */

const API = '';
let token = localStorage.getItem('ami_token') || localStorage.getItem('token');
if (token && token.includes('demo_signature')) {
  token = null;
  localStorage.removeItem('ami_token');
  localStorage.removeItem('token');
}
let currentUser = null;
let appConfig = { appName: 'Agentic Management Intelligence', subAgents: [] };
let sseSource = null;
let sessionId = 'sess_' + Math.random().toString(36).slice(2) + Date.now().toString(36);

function saveAuthToken(t) {
  token = t;
  if (t) {
    localStorage.setItem('ami_token', t);
    localStorage.setItem('token', t);
  }
}

function clearAuthToken() {
  token = null;
  localStorage.removeItem('ami_token');
  localStorage.removeItem('token');
  localStorage.removeItem('jwt');
}

/* ── Helpers ─────────────────────────────────────────────────────────────── */
async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (token) opts.headers['Authorization'] = `Bearer ${token}`;
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);

  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new Error(`Respon server bukan JSON: "${text.slice(0, 120)}"`);
  }

  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function esc(str) {
  const d = document.createElement('div');
  d.textContent = str || '';
  return d.innerHTML;
}

function confirmDialog({
  title = 'Konfirmasi Tindakan',
  message = 'Apakah Anda yakin ingin melanjutkan?',
  confirmText = 'Ya, Lanjutkan',
  cancelText = 'Batal',
  type = 'danger'
} = {}) {
  return new Promise((resolve) => {
    const existing = document.querySelector('.confirm-modal-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay confirm-modal-overlay';

    let iconSvg = '';
    if (type === 'danger') {
      iconSvg = `
        <div class="confirm-icon-box danger">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        </div>
      `;
    } else if (type === 'warning') {
      iconSvg = `
        <div class="confirm-icon-box warning">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
        </div>
      `;
    } else {
      iconSvg = `
        <div class="confirm-icon-box info">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="16" x2="12" y2="12"/>
            <line x1="12" y1="8" x2="12.01" y2="8"/>
          </svg>
        </div>
      `;
    }

    overlay.innerHTML = `
      <div class="modal confirm-modal">
        <div class="confirm-modal-header">
          ${iconSvg}
          <div class="confirm-modal-text">
            <h3 class="confirm-modal-title">${esc(title)}</h3>
            <p class="confirm-modal-desc">${esc(message)}</p>
          </div>
          <button class="confirm-close-btn" aria-label="Tutup">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div class="confirm-modal-actions">
          <button class="btn btn-secondary btn-cancel-confirm">${esc(cancelText)}</button>
          <button class="btn ${type === 'danger' ? 'btn-danger' : 'btn-primary'} btn-action-confirm">${esc(confirmText)}</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const cleanup = (res) => {
      overlay.classList.add('fade-out');
      setTimeout(() => overlay.remove(), 140);
      resolve(res);
    };

    overlay.querySelector('.btn-cancel-confirm').onclick = () => cleanup(false);
    overlay.querySelector('.confirm-close-btn').onclick = () => cleanup(false);
    overlay.querySelector('.btn-action-confirm').onclick = () => cleanup(true);

    overlay.onclick = (e) => {
      if (e.target === overlay) cleanup(false);
    };

    const handleKeydown = (e) => {
      if (e.key === 'Escape') {
        window.removeEventListener('keydown', handleKeydown);
        cleanup(false);
      }
    };
    window.addEventListener('keydown', handleKeydown);
  });
}

function formatBotMessage(text) {
  if (!text) return '';

  // Convert literal escaped \n strings to actual newlines
  let raw = text.replace(/\\n/g, '\n');

  // Process code blocks for Chart.js (```chartjs, ```chart, or ```json with type & data)
  raw = raw.replace(/```(?:chartjs|chart|json)?\s*([\s\S]*?)\s*```/gi, (match, blockContent) => {
    try {
      const trimmed = blockContent.trim();
      let parsed = null;
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
          parsed = JSON.parse(trimmed);
        } catch (jsonErr) {
          // Fallback parser for relaxed JSON formatting
          parsed = (new Function('return (' + trimmed + ')'))();
        }
      }
      // Check if it's a valid Chart.js config
      if (parsed && parsed.type && parsed.data) {
        const encoded = encodeURIComponent(JSON.stringify(parsed));
        return `\n\n<div class="ami-chart-container"><canvas class="ami-chart-canvas" data-chart="${encoded}"></canvas></div>\n\n`;
      }
    } catch (e) {
      // Not valid chart JSON, fall back to standard code block
    }
    return match;
  });

  try {
    // Configure marked to handle single line breaks as <br>
    marked.setOptions({
      breaks: true,
      gfm: true
    });
    return marked.parse(raw);
  } catch (err) {
    console.warn('Marked parsing error, falling back:', err);
    return raw.replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  }
}

// Render all uninitialized Chart.js canvases inside a DOM container
function initDynamicCharts(container = document) {
  if (typeof Chart === 'undefined') return;

  const canvases = container.querySelectorAll('.ami-chart-canvas:not([data-initialized="true"])');
  canvases.forEach(canvas => {
    try {
      const rawConfig = decodeURIComponent(canvas.dataset.chart || '{}');
      const config = JSON.parse(rawConfig);

      // Default styling adjustments for modern clean UI
      config.options = config.options || {};
      config.options.responsive = true;
      config.options.maintainAspectRatio = false;

      // Clean font and tooltips
      if (!config.options.font) {
        config.options.font = { family: "'Inter', sans-serif" };
      }

      // Destroy old instance if any
      const existing = Chart.getChart(canvas);
      if (existing) existing.destroy();

      new Chart(canvas, config);
      canvas.dataset.initialized = 'true';
    } catch (err) {
      console.warn('⚠️ Gagal me-render Chart.js:', err.message);
      const errBox = document.createElement('div');
      errBox.className = 'ami-chart-error';
      errBox.textContent = `[Grafik tidak dapat dimuat: ${err.message}]`;
      canvas.replaceWith(errBox);
    }
  });
}


function initials(name) {
  return (name || '?').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

function toast(msg, type = 'info') {
  let box = document.getElementById('toasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    box.className = 'toast-container';
    document.body.appendChild(box);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3100);
}

/* ── Syarat & Ketentuan (S&K) Modal ────────────────────────────────────────── */
function showTermsModal(onAgreed) {
  // Prevent duplicate modals
  document.getElementById('terms-modal-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.id = 'terms-modal-overlay';
  overlay.className = 'terms-modal-overlay';

  overlay.innerHTML = `
    <div class="terms-card" role="dialog" aria-modal="true" aria-labelledby="terms-main-title">
      <div class="terms-header">
        <h2 class="terms-title" id="terms-main-title">Sebelum Anda Mulai Menggunakan AMI-Neo</h2>
        <p class="terms-subtitle">Harap baca dan pahami hal-hal berikut sebelum melanjutkan. Persetujuan Anda akan disimpan sebagai bagian dari catatan akun bisnis Anda.</p>
      </div>
      <div class="terms-divider"></div>
      
      <div class="terms-body">
        <div class="terms-section">
          <h4 class="terms-section-title">1. Penggunaan Data Eksternal</h4>
          <p class="terms-section-text">
            AMI-Neo menggunakan data dari sumber eksternal — termasuk API resmi pemerintah dan data publik yang tersedia secara legal — untuk menghasilkan insight bisnis seperti benchmark industri dan komparasi pasar. Sumber-sumber ini memiliki keterbatasan dalam hal akurasi dan kemutakhiran data yang berada di luar kendali Kodegiri.
          </p>
        </div>

        <div class="terms-section">
          <h4 class="terms-section-title">2. AMI-Neo adalah Decision Support, Bukan Pengambil Keputusan</h4>
          <p class="terms-section-text">
            Seluruh insight dan analisis yang dihasilkan AMI-Neo bersifat informatif dan dirancang untuk mendukung proses pengambilan keputusan Anda. AMI-Neo bukan penasihat keuangan, hukum, sumber daya manusia, atau aspek bisnis lain. Kodegiri tidak bertanggung jawab atas kerugian yang timbul dari keputusan bisnis yang diambil berdasarkan output AMI-Neo.
          </p>
        </div>

        <div class="terms-section">
          <h4 class="terms-section-title">3. Keputusan Bisnis Ada di Tangan Anda</h4>
          <p class="terms-section-text">
            AMI-Neo menyajikan data dan insight; Anda yang memutuskan. Kami menyarankan Anda untuk selalu memverifikasi informasi yang bersifat strategis atau finansial signifikan sebelum menggunakannya sebagai dasar keputusan penting.
          </p>
        </div>

        <div class="terms-section">
          <h4 class="terms-section-title">4. Persetujuan atas Perjanjian Layanan</h4>
          <p class="terms-section-text">
            Dengan melanjutkan, Anda menyatakan telah membaca, memahami, dan menyetujui:
          </p>
          <div class="terms-quote">
            “Anda mempercayakan pengolahan data bisnis Anda kepada AMI untuk dianalisis. AMI berperan sebagai tools yang menghasilkan insight mengenai kondisi bisnis Anda berdasarkan data yang diberikan; insight yang dihasilkan merupakan decision support untuk membantu pertimbangan bisnis, bukan keputusan final. Keputusan bisnis sepenuhnya ada di tangan Anda.”
          </div>
        </div>
      </div>

      <div class="terms-divider"></div>

      <div class="terms-consent-box">
        <label class="terms-checkbox-wrap" for="terms-agree-checkbox">
          <input type="checkbox" id="terms-agree-checkbox" />
          <span class="terms-checkbox-label">Saya Mengerti dan Menyetujui</span>
        </label>
        <button type="button" class="btn btn-primary terms-btn-action" id="terms-continue-btn" disabled>
          <span>Lanjutkan ke AMI</span>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"></line>
            <polyline points="12 5 19 12 12 19"></polyline>
          </svg>
        </button>
      </div>

      <div class="terms-divider"></div>

      <div class="terms-footer-note">
        Persetujuan ini dicatat secara otomatis dengan timestamp dan akun yang digunakan, dan dapat diakses tim Kodegiri untuk keperluan audit.
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const chk = overlay.querySelector('#terms-agree-checkbox');
  const btn = overlay.querySelector('#terms-continue-btn');

  chk.addEventListener('change', () => {
    btn.disabled = !chk.checked;
  });

  btn.addEventListener('click', async () => {
    if (!chk.checked) return;
    btn.disabled = true;
    btn.innerHTML = '<span>Menyimpan Persetujuan...</span>';

    try {
      await api('POST', '/api/auth/consent', { termsVersion: 'AMI-Neo-v1' });
      if (currentUser) {
        currentUser.hasAgreedTerms = true;
      }
    } catch (e) {
      console.warn('⚠️ Gagal mencatat audit log persetujuan S&K ke server:', e.message);
    }

    overlay.remove();
    if (typeof onAgreed === 'function') {
      onAgreed();
    }
  });
}

/* ── Boot ────────────────────────────────────────────────────────────────── */
async function init() {
  try { appConfig = await api('GET', '/api/config'); } catch { }
  document.title = 'AMI — Agentic Management Intelligence';

  // Safely parse token from URL (if redirected from another app) and clean address bar
  const urlParams = new URLSearchParams(window.location.search);
  const urlToken = urlParams.get('token');
  if (urlToken && !urlToken.includes('demo_signature')) {
    saveAuthToken(urlToken);
    window.history.replaceState({}, document.title, window.location.pathname);
  } else {
    token = localStorage.getItem('ami_token') || localStorage.getItem('token');
  }

  // Bersihkan jika token yang tersimpan adalah dummy demo signature dari Dashboard
  if (token && token.includes('demo_signature')) {
    clearAuthToken();
  }

  if (token) {
    try {
      currentUser = await api('GET', '/api/auth/me');
      if (window.location.pathname === '/login') {
        window.history.replaceState({}, document.title, '/');
      }
      if (!currentUser.hasAgreedTerms) {
        showTermsModal(() => renderApp());
      } else {
        renderApp();
      }
    } catch (err) {
      console.warn('Sesi login kedaluwarsa atau tidak valid:', err.message);
      clearAuthToken();
      if (window.location.pathname === '/login') {
        renderLogin();
      } else {
        renderHomePage();
      }
    }
  } else {
    if (
      window.location.pathname === '/login' ||
      urlParams.get('login') === '1' ||
      window.location.hash === '#login'
    ) {
      renderLogin();
    } else {
      renderHomePage();
    }
  }
}

window.addEventListener('popstate', () => {
  if (!token) {
    if (window.location.pathname === '/login') {
      renderLogin(false);
    } else {
      renderHomePage(false);
    }
  }
});

/* ════════════════════════════════════════════════════════════════════════════
   PUBLIC BRAND HOME PAGE (PRE-LOGIN)
════════════════════════════════════════════════════════════════════════════ */
const HOME_SEAT_BRIEFS = {
  ceo: {
    badge: '01 · Executive Board & Strategy',
    title: 'Company-Wide Margin & Competitive Positioning',
    question: 'How do our operating margins and collection speed compare against industry peers this quarter?',
    answer: 'Net Profit Margin stands at 12.0% (+2.0% above the 10.0% sector median) and Gross Margin is at 38.6% (+9.4% vs peers). Receivables collection (DSO) is 52 days (3 days faster than the 55-day benchmark), while labor cost ratio (37.3%) requires overtime rebalancing.',
    source: 'Source: Executive BI & Sector Benchmark · Updated Today',
    statusClass: 'ami-home-source-clean is-ok',
    m1Label: 'Net Profit Margin', m1Val: '12.0% (+2.0% vs Peer)',
    m2Label: 'AR Collection (DSO)', m2Val: '52 Days (Optimal)',
    m3Label: 'Next-Quarter Base Case', m3Val: 'Rp 485,000,000 / mo',
    outcome: 'Align board reviews around verified internal ratios and live industry benchmarks instead of static end-of-month slide decks.'
  },
  cfo: {
    badge: '02 · Finance & Treasury',
    title: 'Receivables Aging, Cashflow & Three-Scenario Outlook',
    question: 'Which customer invoices are past due, and what is our projected cash position for the next 90 days?',
    answer: 'Total open sales invoices over the past 90 days equal Rp 34,020,989 across 3 active enterprise accounts. Two invoices require priority follow-up: PT Sinergi Nusantara (Rp 18.5M, 14 days overdue) and CV Maju Bersama (Rp 15.5M, 7 days overdue).',
    source: 'Source: Accounting & Receivables Ledger · Verified',
    statusClass: 'ami-home-source-clean is-ok',
    m1Label: 'Base Case (50% Weight)', m1Val: 'Rp 485,000,000',
    m2Label: 'Bull Case (25% Weight)', m2Val: 'Rp 560,000,000',
    m3Label: 'Bear Floor (25% Weight)', m3Val: 'Rp 410,000,000',
    outcome: 'Accelerate receivables recovery and stress-test cash commitments against USD/IDR and interest-rate shifts.'
  },
  hr: {
    badge: '03 · People & HR Leadership',
    title: 'Workforce Attendance, Payroll Summary & Policy Grounding',
    question: 'What is our total payroll disbursement this month, and which departments recorded the highest overtime?',
    answer: 'Monthly payroll disbursement totals Rp 98,000,000 across active full-time staff. Engineering and Plant Operations account for 68% of logged overtime hours. Individual compensation figures remain visible exclusively to authorized HR and Finance roles.',
    source: 'Source: Workforce Payroll Ledger & Company SOP · Role-Verified',
    statusClass: 'ami-home-source-clean is-ok',
    m1Label: 'Active Headcount', m1Val: '100% Synced',
    m2Label: 'Monthly Payroll Ledger', m2Val: 'Rp 98,000,000',
    m3Label: 'Confidentiality Level', m3Val: 'HR & Director Only',
    outcome: 'Answer employee policy questions instantaneously while protecting sensitive payroll records by role.'
  },
  sales: {
    badge: '04 · Commercial & Revenue',
    title: 'Enterprise Pipeline, Follow-Up Tasks & Pricing Power',
    question: 'Which enterprise proposals are closing this month, and what is our optimal subscription price point?',
    answer: 'Active enterprise pipeline includes PT Telkom Prima Nusantara (Rp 150M, Proposal stage) and PT Bukalapak Mitra (Rp 75M, Proposal stage). Price elasticity modeling indicates an optimal monthly entry package of Rp 4,500,000 (-10% below competitor average).',
    source: 'Source: Commercial Pipeline & Pricing Benchmark · Live',
    statusClass: 'ami-home-source-clean is-ok',
    m1Label: 'Top Proposal Deal', m1Val: 'Rp 150,000,000',
    m2Label: 'Optimal Entry Package', m2Val: 'Rp 4,500,000 / mo',
    m3Label: 'Pending Sales Follow-Ups', m3Val: 'Prioritized by Stage',
    outcome: 'Keep account executives focused on high-probability deals and data-backed pricing negotiations.'
  },
  ops: {
    badge: '05 · Operations & Supply Chain',
    title: 'Warehouse Inventory, Lead Times & Reorder Points (ROP)',
    question: 'Which raw materials are approaching their safety stock threshold given current supplier lead times?',
    answer: 'Line A microelectronic components require replenishment within 6 days based on a 14-day supplier lead time and an 85th-percentile service-level target, preventing stockout downtime without over-allocating warehouse capital.',
    source: 'Source: Inventory Ledger & Commodity Balance · Verified',
    statusClass: 'ami-home-source-clean is-ok',
    m1Label: 'Supplier Lead Time', m1Val: '14 Days',
    m2Label: 'Service Level Target', m2Val: '85.0% Coverage',
    m3Label: 'Replenishment Window', m3Val: 'Order Within 6 Days',
    outcome: 'Balance stockout risk against holding costs using probability-weighted demand projections.'
  }
};

function renderHomePage(pushHistory = true) {
  if (pushHistory && window.location.pathname === '/login') {
    window.history.pushState({}, document.title, '/');
  }
  let activeSeat = 'ceo';
  let dataState = 'live';

  document.getElementById('app').innerHTML = `
    <div class="ami-home-scroll" id="ami-home-scroll">
      <header class="ami-home-header">
        <div class="ami-home-w ami-home-header-inner">
          <a href="#top" class="ami-home-scroll-link" data-target="top" style="display:inline-flex;align-items:center;gap:10px;text-decoration:none;min-height:44px">
            <img src="/images/logo.png" alt="AMI Neo by Kodegiri" style="height:36px;width:auto" />
          </a>

          <nav class="ami-home-nav" aria-label="Primary navigation">
            <a href="#top" class="ami-home-nav-link active ami-home-scroll-link" data-target="top">Home</a>
            <a href="#perspectives" class="ami-home-nav-link ami-home-scroll-link" data-target="perspectives">Leadership Decisions</a>
            <a href="#benchmark" class="ami-home-nav-link ami-home-scroll-link" data-target="benchmark">Market Benchmark</a>
            <a href="#governance" class="ami-home-nav-link ami-home-scroll-link" data-target="governance">Governance</a>
            <a href="#walkthrough" class="ami-home-nav-link ami-home-scroll-link" data-target="walkthrough">Book Walkthrough</a>
          </nav>

          <div style="display:flex;align-items:center;gap:10px">
            <button type="button" class="ami-home-btn ami-home-btn-pill-primary ami-open-login-btn">Sign In</button>
            <button type="button" class="ami-home-btn ami-home-btn-outline ami-home-mobile-btn" id="ami-home-mobile-toggle" aria-expanded="false" aria-controls="ami-home-mobile-drawer" aria-label="Buka menu navigasi">
              <svg class="ami-hamburger-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="4" y1="6" x2="20" y2="6" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="18" x2="20" y2="18" />
              </svg>
              <svg class="ami-close-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <nav id="ami-home-mobile-drawer" class="ami-home-mobile-drawer" aria-label="Mobile navigation">
          <a href="#top" class="ami-home-nav-link ami-home-scroll-link" data-target="top">Home</a>
          <a href="#perspectives" class="ami-home-nav-link ami-home-scroll-link" data-target="perspectives">Leadership Decisions</a>
          <a href="#benchmark" class="ami-home-nav-link ami-home-scroll-link" data-target="benchmark">Market Benchmark</a>
          <a href="#governance" class="ami-home-nav-link ami-home-scroll-link" data-target="governance">Governance</a>
          <a href="#walkthrough" class="ami-home-nav-link ami-home-scroll-link" data-target="walkthrough">Book Walkthrough</a>
          <div style="display:flex;gap:10px;flex-wrap:wrap;padding-top:8px">
            <button type="button" class="ami-home-btn ami-home-btn-pill-primary ami-open-login-btn" style="flex:1">Sign In</button>
          </div>
        </nav>
      </header>

      <main id="top">
        <!-- HERO SECTION -->
        <section class="ami-home-w ami-home-hero-grid">
          <div class="ami-home-hero-copy">
            <h1 class="ami-home-h1">
              Beyond Raw Data.<br>
              <span style="color:#1D4ED8">Business Intelligence,</span><br>
              within Reach.
            </h1>
            <p style="font-size:16.5px;line-height:1.65;color:#475569;max-width:540px">
              Move beyond disconnected spreadsheets. <strong style="color:#1D4ED8">AMI Neo</strong> is an AI business intelligence partner that connects your internal company data with live market intelligence to deliver relevant, contextual executive insights.
            </p>
            <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:28px;align-items:center">
              <a href="#perspectives" class="ami-home-btn ami-home-btn-pill-primary ami-home-scroll-link" data-target="perspectives">
                <span>Explore AMI</span>
                <span aria-hidden="true">&rarr;</span>
              </a>
              <button type="button" class="ami-home-btn ami-home-btn-pill-outline ami-open-login-btn">Sign In to Workspace</button>
            </div>
          </div>

          <!-- HERO SHOWCASE IMAGE -->
          <div class="ami-home-collage">
            <img
              src="/images/hero-showcase.png?v=1.9.3"
              alt="AMI Neo Chatbot, Executive Summary, 6-Dimension Radar Positioning, and Head-to-Head 8-Parameter Matrix"
              width="1024"
              height="682"
              fetchpriority="high"
              class="ami-home-hero-img"
            />
          </div>
        </section>

        <!-- ABOVE-THE-FOLD ARCHITECTURE BAND -->
        <section aria-label="Core value pillars" class="ami-home-intro-band">
          <div class="ami-home-w">
            <div class="ami-home-intro-content">
              <span class="ami-home-eyebrow">OUR FOUNDATION</span>
              <h2 class="ami-home-h2" style="margin-bottom:10px">Built for Executive Clarity Across Every Department</h2>
              <p style="font-size:16px;color:#1E293B;max-width:640px">
                From financial cashflow and HR workforce analytics to industry peer benchmarking, AMI Neo unifies internal ledgers and external market signals on Web, WhatsApp, Telegram, and LINE.
              </p>
              <div class="ami-home-chip-row">
                <a href="#perspectives" class="ami-home-pill-chip ami-home-scroll-link" data-target="perspectives">Internal &amp; External Data</a>
                <a href="#benchmark" class="ami-home-pill-chip ami-home-scroll-link" data-target="benchmark">Comparative Intelligence</a>
                <a href="#governance" class="ami-home-pill-chip ami-home-scroll-link" data-target="governance">Human-in-the-Loop</a>
                <a href="#governance" class="ami-home-pill-chip ami-home-scroll-link" data-target="governance">Cloud or On-Premise Appliance</a>
              </div>
            </div>
          </div>
        </section>

        <!-- SECTION 1: EDITORIAL LEADERSHIP PERSPECTIVE SWITCHER -->
        <section id="perspectives" style="background:#F8FAFC;padding-top:72px;padding-bottom:72px">
          <div class="ami-home-w">
          <div style="max-width:680px;margin-bottom:36px">
            <span class="ami-home-eyebrow">Tailored to Every Leadership Seat</span>
            <h2 class="ami-home-h2">Stop Waiting Days for Cross-Department Spreadsheets</h2>
            <p style="font-size:17px;color:#334155">
              Select a leadership role below to see the exact business questions AMI Neo answers in seconds, complete with source verification and three-scenario financial projections.
            </p>
          </div>

          <!-- Horizontal Role Tabs -->
          <div class="ami-home-seat-bar" role="tablist" aria-label="Leadership perspectives">
            <button type="button" role="tab" aria-selected="true" class="ami-home-seat-btn active" data-seat="ceo">
              <div>
                <div style="font-size:11px;font-weight:700;color:#1D4ED8">01 / EXECUTIVE BOARD</div>
                <div style="font-size:15px;font-weight:700;margin-top:4px">Chief Executive &amp; Directors</div>
              </div>
              <span style="font-size:12px;font-weight:500;color:#475569">Margin &amp; Peer Position</span>
            </button>

            <button type="button" role="tab" aria-selected="false" class="ami-home-seat-btn" data-seat="cfo">
              <div>
                <div style="font-size:11px;font-weight:700;color:#1D4ED8">02 / FINANCE &amp; TREASURY</div>
                <div style="font-size:15px;font-weight:700;margin-top:4px">CFO &amp; Finance Leaders</div>
              </div>
              <span style="font-size:12px;font-weight:500;color:#475569">Cashflow &amp; Receivables</span>
            </button>

            <button type="button" role="tab" aria-selected="false" class="ami-home-seat-btn" data-seat="hr">
              <div>
                <div style="font-size:11px;font-weight:700;color:#1D4ED8">03 / PEOPLE OPERATIONS</div>
                <div style="font-size:15px;font-weight:700;margin-top:4px">HR &amp; Talent Directors</div>
              </div>
              <span style="font-size:12px;font-weight:500;color:#475569">Workforce &amp; Payroll</span>
            </button>

            <button type="button" role="tab" aria-selected="false" class="ami-home-seat-btn" data-seat="sales">
              <div>
                <div style="font-size:11px;font-weight:700;color:#1D4ED8">04 / COMMERCIAL &amp; REVENUE</div>
                <div style="font-size:15px;font-weight:700;margin-top:4px">VP of Sales &amp; Account Leads</div>
              </div>
              <span style="font-size:12px;font-weight:500;color:#475569">Pipeline &amp; Pricing Power</span>
            </button>

            <button type="button" role="tab" aria-selected="false" class="ami-home-seat-btn" data-seat="ops">
              <div>
                <div style="font-size:11px;font-weight:700;color:#1D4ED8">05 / SUPPLY CHAIN &amp; PLANT</div>
                <div style="font-size:15px;font-weight:700;margin-top:4px">Operations &amp; Inventory Heads</div>
              </div>
              <span style="font-size:12px;font-weight:500;color:#475569">Stock &amp; Reorder Point</span>
            </button>
          </div>

          <!-- Asymmetric 3-Cell Bento Stage -->
          <div class="ami-home-brief-stage ami-home-bento-grid">
            <div class="ami-home-bento-main">
              <div>
                <h3 class="ami-home-h3" id="ami-brief-title" style="margin-top:0;font-size:22px;margin-bottom:16px"></h3>

                <div style="background:#EFF6FF;border-left:3px solid #1D4ED8;border-radius:0 10px 10px 0;padding:14px 16px;margin-bottom:18px">
                  <div style="font-size:11.5px;font-weight:700;color:#1E40AF;text-transform:uppercase;letter-spacing:.04em">Executive Question</div>
                  <div id="ami-brief-question" style="font-size:15.5px;font-weight:600;color:#0F172A;margin-top:4px"></div>
                </div>

                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px">
                  <span style="font-size:12px;font-weight:700;color:#334155;text-transform:uppercase;letter-spacing:.04em">AMI Neo Executive Brief</span>
                  <span id="ami-brief-source"></span>
                </div>
                <p id="ami-brief-answer" style="font-size:15px;color:#0F172A;line-height:1.65"></p>
              </div>

              <div style="padding-top:14px;border-top:1px solid #E2E8F0;font-size:14px;color:#334155;line-height:1.55">
                <strong style="color:#0F172A">Business Impact:</strong> <span id="ami-brief-outcome"></span>
              </div>
            </div>

            <div class="ami-home-bento-side">
              <div class="ami-home-bento-chart">
                <div class="ami-home-mini-chart-head">
                  <span id="ami-seat-chart-title" style="font-size:13px;font-weight:700;color:#0F172A">Margin &amp; Cost vs Industry Median (%)</span>
                  <span id="ami-seat-chart-tag" class="ami-home-chart-subtitle">Live BI Visual</span>
                </div>
                <div id="ami-seat-chart-wrap" class="ami-home-mini-canvas-wrap">
                  <canvas id="ami-home-seat-chart" aria-label="Role executive chart preview"></canvas>
                </div>
              </div>

              <div class="ami-home-bento-kpis">
                <div class="ami-home-kpi-tile">
                  <div id="ami-m1-label" style="font-size:11.5px;color:#475569;font-weight:600"></div>
                  <div id="ami-m1-val" style="font-size:14.5px;line-height:1.35;font-weight:700;color:#0F172A;margin-top:4px"></div>
                </div>
                <div class="ami-home-kpi-tile">
                  <div id="ami-m2-label" style="font-size:11.5px;color:#475569;font-weight:600"></div>
                  <div id="ami-m2-val" style="font-size:14.5px;line-height:1.35;font-weight:700;color:#0F172A;margin-top:4px"></div>
                </div>
                <div class="ami-home-kpi-tile">
                  <div id="ami-m3-label" style="font-size:11.5px;color:#475569;font-weight:600"></div>
                  <div id="ami-m3-val" style="font-size:13.5px;line-height:1.35;font-weight:700;color:#1D4ED8;margin-top:4px"></div>
                </div>
              </div>
            </div>
          </div>
          </div>
        </section>

        <!-- SECTION 2: EDITORIAL COMPARATIVE INTELLIGENCE LEDGER -->
        <section id="benchmark" style="background:#FFFFFF;border-top:1px solid #CBD5E1;border-bottom:1px solid #CBD5E1;padding:80px 0">
          <div class="ami-home-w ami-home-comp-split">
            <div>
              <span class="ami-home-eyebrow">Comparative Market Intelligence</span>
              <h2 class="ami-home-h2">Internal Numbers Only Tell Half the Story</h2>
              <p style="font-size:16px;color:#334155;margin-bottom:18px">
                Knowing your net margin is 12.0% is useful. Knowing your industry peer median is 10.0% while your labor cost ratio runs 9 points above peers tells you exactly where to act next.
              </p>
              <p style="font-size:16px;color:#334155;margin-bottom:24px">
                AMI Neo continuously pairs your accounting, HR, and sales records with macroeconomic indicators (USD/IDR exchange rates, benchmark interest rates, inflation, and commodity supply-demand balance sheets) to produce three-scenario projections: <strong>Base Case (50%)</strong>, <strong>Bull Case (25%)</strong>, and <strong>Bear Case (25%)</strong>.
              </p>
              <a href="#walkthrough" class="ami-home-btn ami-home-btn-outline ami-home-scroll-link" data-target="walkthrough">Request a Custom Industry Benchmark</a>
            </div>

            <div class="ami-home-ledger-wrap">
              <div class="ami-home-dash-head">
                <div>
                  <div style="font-weight:700;font-size:15px">Executive BI Dashboard Preview</div>
                  <div id="ami-dash-sub" style="font-size:12.5px;color:#64748B;margin-top:2px">6-Dimension Competitive Positioning vs Industry Peer Median</div>
                </div>
                <div class="ami-home-dash-tabs" role="tablist" aria-label="Dashboard chart views">
                  <button type="button" role="tab" aria-selected="true" class="ami-home-dash-tab active" data-dash="radar">6-Dim Radar</button>
                  <button type="button" role="tab" aria-selected="false" class="ami-home-dash-tab" data-dash="scenarios">Scenario Forecast</button>
                  <button type="button" role="tab" aria-selected="false" class="ami-home-dash-tab" data-dash="ledger">Benchmark Ledger</button>
                </div>
              </div>

              <div id="ami-dash-chart-panel" class="ami-home-dash-panel">
                <div class="ami-home-dash-canvas-wrap">
                  <canvas id="ami-home-bench-chart" aria-label="Interactive BI dashboard chart preview"></canvas>
                </div>
                <div class="ami-home-dash-caption">
                  <span id="ami-dash-foot-left">Hover any data point to inspect Company Actual vs Industry Peer values.</span>
                  <span class="ami-home-source-clean is-ok">Interactive BI Preview</span>
                </div>
              </div>

              <div id="ami-dash-ledger-panel" style="display:none">
                <table class="ami-home-ledger-table" aria-label="Executive Benchmark Comparison">
                  <thead>
                    <tr>
                      <th>Executive KPI</th>
                      <th>Company Actual</th>
                      <th>Industry Median</th>
                      <th>Executive Signal</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>Net Profit Margin</strong></td>
                      <td>12.0%</td>
                      <td>10.0%</td>
                      <td><span class="ami-home-tag ami-home-tag-ok">+2.0% Outperforming</span></td>
                    </tr>
                    <tr>
                      <td><strong>Gross Profit Margin</strong></td>
                      <td>38.6%</td>
                      <td>29.2%</td>
                      <td><span class="ami-home-tag ami-home-tag-ok">+9.4% Pricing Strength</span></td>
                    </tr>
                    <tr>
                      <td><strong>Receivables Collection (DSO)</strong></td>
                      <td>52 days</td>
                      <td>55 days</td>
                      <td><span class="ami-home-tag ami-home-tag-ok">3 Days Faster Cash Cycle</span></td>
                    </tr>
                    <tr>
                      <td><strong>Labor-to-Revenue Ratio</strong></td>
                      <td>37.3%</td>
                      <td>28.3%</td>
                      <td><span class="ami-home-tag ami-home-tag-crit">Review Overtime Allocation</span></td>
                    </tr>
                    <tr>
                      <td><strong>Next-Quarter Cashflow Outlook</strong></td>
                      <td>Rp 485M (Base)</td>
                      <td>Rp 410M (Bear Floor)</td>
                      <td><span class="ami-home-tag">85% Confidence Band</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        <!-- SECTION 3: GOVERNANCE PHOTO-BACKED SPLIT -->
        <section id="governance" class="ami-home-gov-section">
          <div class="ami-home-w ami-home-gov-split">
            <div>
              <span style="display:block;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#60A5FA;margin-bottom:10px">Enterprise Governance</span>
              <h2 class="ami-home-h2" style="color:#FFFFFF">Built for Boardroom <span style="color:#60A5FA">Accountability</span></h2>
              <p style="font-size:16px;color:#E2E8F0;line-height:1.65">
                Every answer in AMI Neo respects your organizational hierarchy, cites its source record, and keeps sensitive company data within your chosen <strong style="color:#60A5FA;font-weight:600">deployment boundary</strong>.
              </p>
            </div>

            <div class="ami-home-gov-stack">
              <div class="ami-home-gov-row">
                <div class="ami-home-gov-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>
                </div>
                <div>
                  <h3 class="ami-home-h3" style="color:#FFFFFF;font-size:16.5px;margin-bottom:3px">Role-Aligned Confidentiality</h3>
                  <p style="font-size:13.5px;color:#CBD5E1;line-height:1.5;margin:0">Sales leaders see pipelines and pricing; payroll and salary figures stay strictly restricted to HR, Finance, and Directors.</p>
                </div>
              </div>

              <div class="ami-home-gov-row">
                <div class="ami-home-gov-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15l2 2 4-4"/></svg>
                </div>
                <div>
                  <h3 class="ami-home-h3" style="color:#FFFFFF;font-size:16.5px;margin-bottom:3px">Answers Backed by Named Sources</h3>
                  <p style="font-size:13.5px;color:#CBD5E1;line-height:1.5;margin:0">Every figure cites its underlying ledger or official SOP document, and AMI states plainly when a record does not exist.</p>
                </div>
              </div>

              <div class="ami-home-gov-row">
                <div class="ami-home-gov-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                </div>
                <div>
                  <h3 class="ami-home-h3" style="color:#FFFFFF;font-size:16.5px;margin-bottom:3px">Instant Briefings on Web, WhatsApp, Telegram &amp; LINE</h3>
                  <p style="font-size:13.5px;color:#CBD5E1;line-height:1.5;margin:0">Receive financial summaries, overdue alerts, and calendar coordination in everyday chat channels with human approval.</p>
                </div>
              </div>

              <div class="ami-home-gov-row">
                <div class="ami-home-gov-icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg>
                </div>
                <div>
                  <h3 class="ami-home-h3" style="color:#FFFFFF;font-size:16.5px;margin-bottom:3px">Cloud Hosted or On-Premise Office Appliance</h3>
                  <p style="font-size:13.5px;color:#CBD5E1;line-height:1.5;margin:0">Roll out on dedicated cloud infrastructure or run a compact on-premise appliance inside your office LAN 24/7.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- SECTION 4: AMI NEO AGENTIC BI, DECISION & OUTCOME SYSTEM (BENTO GRID) -->
        <section id="outcome-system" style="background:#F8FAFC;border-top:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0;padding:80px 0">
          <div class="ami-home-w">
            <div style="max-width:700px;margin-bottom:28px">
              <span class="ami-home-eyebrow">AMI NEO ARCHITECTURE</span>
              <h2 class="ami-home-h2">From Data Reporting to Measured Business Outcomes</h2>
              <p style="font-size:16.5px;color:#334155">
                AMI Neo evolves beyond conventional reporting tools into an end-to-end system connecting operational data, strategic executive decisions, and verified ROI.
              </p>
            </div>

            <div class="ami-home-stage-list" role="tablist" aria-label="AMI Neo architecture stages">
              <button type="button" role="tab" aria-selected="false" class="ami-home-stage-btn" data-stage="bi">
                <div style="font-size:11px;font-weight:700;color:#1D4ED8;letter-spacing:.05em">01 / BUSINESS INTELLIGENCE</div>
                <div style="font-size:16px;font-weight:700;color:#0F172A">Diagnose Context &amp; Anomalies</div>
                <span style="font-size:12.5px;color:#475569">ERP, CRM &amp; HRIS live insights</span>
              </button>

              <button type="button" role="tab" aria-selected="false" class="ami-home-stage-btn" data-stage="decision">
                <div style="font-size:11px;font-weight:700;color:#1D4ED8;letter-spacing:.05em">02 / DECISION SUPPORT SYSTEM</div>
                <div style="font-size:16px;font-weight:700;color:#0F172A">Prioritize Root Causes &amp; Actions</div>
                <span style="font-size:12.5px;color:#475569">Urgency ranking &amp; playbook</span>
              </button>

              <button type="button" role="tab" aria-selected="true" class="ami-home-stage-btn active" data-stage="outcome">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%">
                  <span style="font-size:11px;font-weight:700;color:#1D4ED8;letter-spacing:.05em">03 / OUTCOME SYSTEM</span>
                  <span class="ami-home-source-clean is-ok" style="font-size:10.5px;padding:2px 8px">Core Differentiator</span>
                </div>
                <div style="font-size:16px;font-weight:700;color:#0F172A">Track Baseline, ROI &amp; Impact</div>
                <span style="font-size:12.5px;color:#475569">Baseline vs 60-day monitoring</span>
              </button>
            </div>

            <div class="ami-home-outcome-split">
              <div class="ami-home-outcome-panel" id="ami-outcome-panel">
                <div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px">
                    <span id="ami-out-eyebrow" style="font-size:12px;font-weight:700;color:#1D4ED8;text-transform:uppercase;letter-spacing:.04em"></span>
                    <span id="ami-out-status" class="ami-home-source-clean is-ok"></span>
                  </div>
                  <h3 class="ami-home-h3" id="ami-out-title" style="font-size:22px;margin-bottom:12px"></h3>
                  <p id="ami-out-desc" style="font-size:15px;color:#334155;line-height:1.65"></p>
                </div>

                <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-left:3px solid #1D4ED8;border-radius:10px;padding:14px 16px;font-size:14px;color:#0F172A;line-height:1.55">
                  <strong style="color:#1D4ED8">Closed-Loop Guarantee:</strong> <span id="ami-out-takeaway"></span>
                </div>
              </div>

              <div class="ami-home-outcome-side">
                <div class="ami-home-outcome-grid" id="ami-out-cards"></div>

                <div class="ami-home-outcome-prog-tile">
                  <div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;font-weight:600;color:#334155">
                    <span id="ami-out-prog-label"></span>
                    <span id="ami-out-prog-val" style="color:#1D4ED8;font-variant-numeric:tabular-nums"></span>
                  </div>
                  <div class="ami-home-outcome-track">
                    <div id="ami-out-prog-bar" class="ami-home-outcome-fill" style="width:66%"></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- SECTION 5: EXECUTIVE WALKTHROUGH -->
        <section id="walkthrough" class="ami-home-w" style="padding-top:80px;padding-bottom:80px">
          <div class="ami-home-walkthrough-box">
            <div>
              <span class="ami-home-eyebrow">Executive Walkthrough</span>
              <h2 class="ami-home-h2">See AMI Neo Working with Your Business Scenarios</h2>
              <p style="font-size:16px;color:#334155;margin-bottom:24px">
                Book a 30-minute session with the Kodegiri team. We will walk through live executive Q&amp;A, industry benchmarking tailored to your sector, and the deployment option that fits your organization.
              </p>

              <div style="border-top:1px solid #E2E8F0;padding-top:20px;margin-top:20px">
                <div style="font-size:12px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#475569;margin-bottom:12px">Session Agenda</div>
                <ul style="margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:10px;font-size:14.5px;color:#334155">
                  <li>Live Q&amp;A across financial, HR, commercial, and inventory metrics</li>
                  <li>Industry peer benchmarking tailored to your company sector</li>
                  <li>Role-based governance and Cloud or On-Premise deployment fit</li>
                </ul>
              </div>
            </div>

            <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:16px;padding:28px">
              <h3 class="ami-home-h3" style="margin-bottom:6px">Book a Live Walkthrough</h3>
              <p style="font-size:14px;color:#334155;margin-bottom:20px">Tell us about your team and primary focus area.</p>

              <form id="ami-walkthrough-form" novalidate>
                <div class="ami-home-field">
                  <label class="ami-home-label" for="ami-demo-name">Full Name</label>
                  <input id="ami-demo-name" class="ami-home-input" type="text" placeholder="Your Name" required />
                </div>

                <div class="ami-home-field">
                  <label class="ami-home-label" for="ami-demo-email">Work Email</label>
                  <input id="ami-demo-email" class="ami-home-input" type="email" placeholder="name@company.com" required />
                </div>

                <div class="ami-home-field">
                  <label class="ami-home-label" for="ami-demo-company">Company Name</label>
                  <input id="ami-demo-company" class="ami-home-input" type="text" placeholder="Your Organization" required />
                </div>

                <div class="ami-home-field">
                  <label class="ami-home-label" for="ami-demo-industry">Industry Sector</label>
                  <select id="ami-demo-industry" class="ami-home-input">
                    <option value="Manufacturing & Industrial">Manufacturing &amp; Industrial</option>
                    <option value="Retail, FMCG & Distribution">Retail, FMCG &amp; Distribution</option>
                    <option value="Financial Services & Banking">Financial Services &amp; Banking</option>
                    <option value="Healthcare & Pharmaceuticals">Healthcare &amp; Pharmaceuticals</option>
                    <option value="Energy, Mining & Infrastructure">Energy, Mining &amp; Infrastructure</option>
                    <option value="Technology, SaaS & Telecommunications">Technology, SaaS &amp; Telecommunications</option>
                    <option value="Logistics & Supply Chain">Logistics &amp; Supply Chain</option>
                    <option value="Government & Public Sector">Government &amp; Public Sector</option>
                    <option value="Hospitality, Property & Services">Hospitality, Property &amp; Services</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div class="ami-home-field">
                  <label class="ami-home-label" for="ami-demo-focus">Primary Priority</label>
                  <select id="ami-demo-focus" class="ami-home-input">
                    <option value="Executive BI & Financial Cashflow">Executive BI &amp; Financial Cashflow</option>
                    <option value="HRIS, Workforce & Payroll Analytics">HRIS, Workforce &amp; Payroll Analytics</option>
                    <option value="Sales Pipeline & Pricing Strategy">Sales Pipeline &amp; Pricing Strategy</option>
                    <option value="On-Premise Appliance Deployment">On-Premise Office Appliance Deployment</option>
                  </select>
                </div>

                <div class="ami-home-field">
                  <label class="ami-home-label" for="ami-demo-message">Message</label>
                  <textarea id="ami-demo-message" class="ami-home-input" rows="3" placeholder="Share your use case, team size, or preferred walkthrough schedule..."></textarea>
                </div>

                <div id="ami-demo-feedback" style="display:none" role="status" aria-live="polite"></div>

                <div style="margin-top:16px">
                  <button type="submit" class="ami-home-btn ami-home-btn-primary" id="ami-demo-submit-btn" style="width:100%">
                    Book Walkthrough
                  </button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      <footer style="border-top:1px solid #CBD5E1;background:#FFFFFF">
        <div class="ami-home-w" style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;padding-top:24px;padding-bottom:24px;font-size:14px;color:#334155">
          <div>
            <strong>AMI Neo by Kodegiri</strong> · Agentic Management &amp; Business Intelligence
          </div>
          <div style="display:flex;gap:20px;flex-wrap:wrap;align-items:center">
            <a href="#perspectives" class="ami-home-scroll-link ami-home-footer-link" data-target="perspectives">Leadership Decisions</a>
            <a href="#benchmark" class="ami-home-scroll-link ami-home-footer-link" data-target="benchmark">Market Benchmark</a>
            <a href="#governance" class="ami-home-scroll-link ami-home-footer-link" data-target="governance">Governance</a>
            <span>&copy; 2026 Kodegiri</span>
          </div>
        </div>
      </footer>
    </div>
  `;

  let seatChartInstance = null;
  let benchChartInstance = null;
  let activeDashTab = 'radar';

  const SEAT_CHART_SPECS = {
    ceo: {
      title: 'Margin & Labor Ratio vs Industry Median (%)',
      tag: 'Benchmark Bar Chart',
      config: {
        type: 'bar',
        data: {
          labels: ['Net Profit Margin', 'Gross Margin', 'Labor-to-Revenue'],
          datasets: [
            { label: 'Company Actual (%)', data: [12.0, 38.6, 37.3], backgroundColor: '#1D4ED8', borderRadius: 6, barPercentage: 0.65 },
            { label: 'Industry Peer Median (%)', data: [10.0, 29.2, 28.3], backgroundColor: '#CBD5E1', borderRadius: 6, barPercentage: 0.65 }
          ]
        },
        options: {
          animation: { duration: 480, easing: 'easeInOutCubic' },
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11, family: 'Inter' }, color: '#334155' } }
          },
          scales: {
            y: { beginAtZero: true, max: 45, grid: { color: '#F1F5F9' }, ticks: { color: '#64748B', font: { size: 11 } } },
            x: { grid: { display: false }, ticks: { color: '#0F172A', font: { size: 11, weight: '600' } } }
          }
        }
      }
    },
    cfo: {
      title: '90-Day Cashflow Scenario Projection (Rp Million)',
      tag: '3-Scenario Trajectory',
      config: {
        type: 'line',
        data: {
          labels: ['Current', 'Month 1', 'Month 2', 'Month 3'],
          datasets: [
            { label: 'Bull Case (25%)', data: [420, 465, 515, 560], borderColor: '#059669', backgroundColor: 'rgba(5,150,105,0.08)', borderDash: [4, 4], tension: 0.3, pointRadius: 3 },
            { label: 'Base Case (50%)', data: [420, 442, 465, 485], borderColor: '#1D4ED8', backgroundColor: 'rgba(29,78,216,0.10)', fill: true, tension: 0.3, pointRadius: 4 },
            { label: 'Bear Floor (25%)', data: [420, 418, 414, 410], borderColor: '#D97706', borderDash: [2, 3], tension: 0.3, pointRadius: 3 }
          ]
        },
        options: {
          animation: { duration: 480, easing: 'easeInOutCubic' },
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11, family: 'Inter' }, color: '#334155' } }
          },
          scales: {
            y: { min: 380, max: 580, grid: { color: '#F1F5F9' }, ticks: { color: '#64748B', font: { size: 11 } } },
            x: { grid: { display: false }, ticks: { color: '#0F172A', font: { size: 11, weight: '600' } } }
          }
        }
      }
    },
    hr: {
      title: 'Overtime Hour Concentration by Division (%)',
      tag: 'Workforce Allocation',
      config: {
        type: 'bar',
        data: {
          labels: ['Plant Operations', 'Engineering', 'Logistics', 'Commercial', 'Finance & Admin'],
          datasets: [
            { label: 'Share of Overtime (%)', data: [40, 28, 14, 10, 8], backgroundColor: ['#1D4ED8', '#2563EB', '#94A3B8', '#CBD5E1', '#E2E8F0'], borderRadius: 6, barPercentage: 0.6 }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { beginAtZero: true, max: 45, grid: { color: '#F1F5F9' }, ticks: { color: '#64748B', font: { size: 11 } } },
            y: { grid: { display: false }, ticks: { color: '#0F172A', font: { size: 11, weight: '600' } } }
          }
        }
      }
    },
    sales: {
      title: 'Monthly Entry Subscription Pricing vs Market (Rp M)',
      tag: 'Price Elasticity Model',
      config: {
        type: 'bar',
        data: {
          labels: ['Low Tier Floor', 'AMI Recommended', 'Peer Average', 'Enterprise Avg'],
          datasets: [
            { label: 'Monthly Price (Rp M)', data: [4.2, 4.5, 5.0, 6.4], backgroundColor: ['#CBD5E1', '#1D4ED8', '#94A3B8', '#64748B'], borderRadius: 6, barPercentage: 0.55 }
          ]
        },
        options: {
          animation: { duration: 480, easing: 'easeInOutCubic' },
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, max: 7.5, grid: { color: '#F1F5F9' }, ticks: { color: '#64748B', font: { size: 11 } } },
            x: { grid: { display: false }, ticks: { color: '#0F172A', font: { size: 11, weight: '600' } } }
          }
        }
      }
    },
    ops: {
      title: 'Component Stock Runway vs Reorder Threshold (Days)',
      tag: 'Safety Stock ROP Alert',
      config: {
        type: 'line',
        data: {
          labels: ['Today', 'Day 3', 'Day 6 (ROP)', 'Day 9', 'Day 12', 'Day 14'],
          datasets: [
            { label: 'Projected Stock Level (%)', data: [64, 52, 40, 28, 18, 9], borderColor: '#1D4ED8', backgroundColor: 'rgba(29,78,216,0.10)', fill: true, tension: 0.25, pointRadius: 4 },
            { label: 'Safety Threshold (40%)', data: [40, 40, 40, 40, 40, 40], borderColor: '#DC2626', borderDash: [5, 4], pointRadius: 0 }
          ]
        },
        options: {
          animation: { duration: 480, easing: 'easeInOutCubic' },
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11, family: 'Inter' }, color: '#334155' } }
          },
          scales: {
            y: { beginAtZero: true, max: 80, grid: { color: '#F1F5F9' }, ticks: { color: '#64748B', font: { size: 11 } } },
            x: { grid: { display: false }, ticks: { color: '#0F172A', font: { size: 11, weight: '600' } } }
          }
        }
      }
    }
  };

  function buildSvgFallbackForSeat(seatKey) {
    if (seatKey === 'cfo') {
      return `
        <svg viewBox="0 0 420 150" width="100%" height="150" role="img" aria-label="90-Day Cashflow Scenario Projection">
          <line x1="42" y1="20" x2="396" y2="20" stroke="#F1F5F9" />
          <line x1="42" y1="68" x2="396" y2="68" stroke="#F1F5F9" />
          <line x1="42" y1="114" x2="396" y2="114" stroke="#E2E8F0" />
          <text x="36" y="24" text-anchor="end" font-size="10" fill="#64748B">560M</text>
          <text x="36" y="72" text-anchor="end" font-size="10" fill="#64748B">485M</text>
          <text x="36" y="118" text-anchor="end" font-size="10" fill="#64748B">410M</text>
          <polyline points="62,102 172,78 284,48 392,20" fill="none" stroke="#059669" stroke-width="2" stroke-dasharray="4 3" />
          <polyline points="62,102 172,90 284,78 392,68" fill="none" stroke="#1D4ED8" stroke-width="2.5" />
          <polyline points="62,102 172,106 284,110 392,114" fill="none" stroke="#D97706" stroke-width="2" stroke-dasharray="2 3" />
          <circle cx="392" cy="20" r="3.5" fill="#059669" />
          <circle cx="392" cy="68" r="4" fill="#1D4ED8" />
          <circle cx="392" cy="114" r="3.5" fill="#D97706" />
          <text x="62" y="138" text-anchor="middle" font-size="10" fill="#0F172A">Current</text>
          <text x="172" y="138" text-anchor="middle" font-size="10" fill="#0F172A">Month 1</text>
          <text x="284" y="138" text-anchor="middle" font-size="10" fill="#0F172A">Month 2</text>
          <text x="392" y="138" text-anchor="end" font-size="10" fill="#0F172A">Month 3</text>
        </svg>`;
    }
    if (seatKey === 'hr') {
      return `
        <svg viewBox="0 0 420 150" width="100%" height="150" role="img" aria-label="Overtime Share by Division">
          <text x="8" y="24" font-size="10.5" font-weight="600" fill="#0F172A">Plant Ops</text>
          <rect x="98" y="12" width="248" height="16" rx="4" fill="#1D4ED8" /><text x="354" y="24" font-size="10.5" font-weight="600" fill="#1D4ED8">40%</text>
          <text x="8" y="52" font-size="10.5" font-weight="600" fill="#0F172A">Engineering</text>
          <rect x="98" y="40" width="174" height="16" rx="4" fill="#2563EB" /><text x="280" y="52" font-size="10.5" font-weight="600" fill="#2563EB">28%</text>
          <text x="8" y="80" font-size="10.5" font-weight="600" fill="#0F172A">Logistics</text>
          <rect x="98" y="68" width="87" height="16" rx="4" fill="#94A3B8" /><text x="193" y="80" font-size="10.5" fill="#475569">14%</text>
          <text x="8" y="108" font-size="10.5" font-weight="600" fill="#0F172A">Commercial</text>
          <rect x="98" y="96" width="62" height="16" rx="4" fill="#CBD5E1" /><text x="168" y="108" font-size="10.5" fill="#475569">10%</text>
          <text x="8" y="136" font-size="10.5" font-weight="600" fill="#0F172A">Admin</text>
          <rect x="98" y="124" width="50" height="16" rx="4" fill="#E2E8F0" /><text x="156" y="136" font-size="10.5" fill="#475569">8%</text>
        </svg>`;
    }
    if (seatKey === 'sales') {
      return `
        <svg viewBox="0 0 420 150" width="100%" height="150" role="img" aria-label="Entry Subscription Pricing vs Market">
          <line x1="36" y1="118" x2="400" y2="118" stroke="#CBD5E1" />
          <rect x="54" y="54" width="44" height="64" rx="5" fill="#CBD5E1" /><text x="76" y="47" text-anchor="middle" font-size="10" fill="#475569">4.2M</text><text x="76" y="136" text-anchor="middle" font-size="10" fill="#0F172A">Floor</text>
          <rect x="142" y="48" width="44" height="70" rx="5" fill="#1D4ED8" /><text x="164" y="41" text-anchor="middle" font-size="10" font-weight="700" fill="#1D4ED8">4.5M</text><text x="164" y="136" text-anchor="middle" font-size="10" font-weight="700" fill="#1D4ED8">AMI Ideal</text>
          <rect x="230" y="40" width="44" height="78" rx="5" fill="#94A3B8" /><text x="252" y="33" text-anchor="middle" font-size="10" fill="#475569">5.0M</text><text x="252" y="136" text-anchor="middle" font-size="10" fill="#0F172A">Peer Avg</text>
          <rect x="318" y="20" width="44" height="98" rx="5" fill="#64748B" /><text x="340" y="14" text-anchor="middle" font-size="10" fill="#475569">6.4M</text><text x="340" y="136" text-anchor="middle" font-size="10" fill="#0F172A">Enterprise</text>
        </svg>`;
    }
    if (seatKey === 'ops') {
      return `
        <svg viewBox="0 0 420 150" width="100%" height="150" role="img" aria-label="Stock Runway vs Safety Threshold">
          <line x1="40" y1="68" x2="396" y2="68" stroke="#DC2626" stroke-width="1.5" stroke-dasharray="5 4" />
          <text x="396" y="62" text-anchor="end" font-size="9.5" font-weight="600" fill="#DC2626">Safety Threshold (40%)</text>
          <line x1="40" y1="118" x2="396" y2="118" stroke="#CBD5E1" />
          <polyline points="56,28 124,46 192,68 260,88 328,102 392,112" fill="none" stroke="#1D4ED8" stroke-width="2.5" />
          <circle cx="192" cy="68" r="4" fill="#DC2626" />
          <text x="56" y="136" text-anchor="middle" font-size="10" fill="#0F172A">Today</text>
          <text x="192" y="136" text-anchor="middle" font-size="10" font-weight="700" fill="#DC2626">Day 6 (ROP)</text>
          <text x="392" y="136" text-anchor="end" font-size="10" fill="#0F172A">Day 14</text>
        </svg>`;
    }
    return `
      <svg viewBox="0 0 420 150" width="100%" height="150" role="img" aria-label="Margin and Labor Ratio vs Industry Median">
        <line x1="36" y1="112" x2="396" y2="112" stroke="#CBD5E1" />
        <rect x="64" y="84" width="26" height="28" rx="4" fill="#1D4ED8" /><rect x="94" y="89" width="26" height="23" rx="4" fill="#CBD5E1" />
        <text x="92" y="78" text-anchor="middle" font-size="10" font-weight="700" fill="#1D4ED8">12% vs 10%</text>
        <text x="92" y="128" text-anchor="middle" font-size="10" font-weight="600" fill="#0F172A">Net Margin</text>
        <rect x="184" y="24" width="26" height="88" rx="4" fill="#1D4ED8" /><rect x="214" y="46" width="26" height="66" rx="4" fill="#CBD5E1" />
        <text x="212" y="18" text-anchor="middle" font-size="10" font-weight="700" fill="#1D4ED8">38.6% vs 29.2%</text>
        <text x="212" y="128" text-anchor="middle" font-size="10" font-weight="600" fill="#0F172A">Gross Margin</text>
        <rect x="304" y="28" width="26" height="84" rx="4" fill="#1D4ED8" /><rect x="334" y="48" width="26" height="64" rx="4" fill="#CBD5E1" />
        <text x="332" y="22" text-anchor="middle" font-size="10" font-weight="700" fill="#1D4ED8">37.3% vs 28.3%</text>
        <text x="332" y="128" text-anchor="middle" font-size="10" font-weight="600" fill="#0F172A">Labor Ratio</text>
      </svg>`;
  }

  function buildSvgFallbackForBench(tabKey) {
    if (tabKey === 'scenarios') {
      return `
        <svg viewBox="0 0 460 270" width="100%" height="270" role="img" aria-label="Three-Scenario Cashflow Projection">
          <line x1="48" y1="36" x2="430" y2="36" stroke="#F1F5F9" />
          <line x1="48" y1="95" x2="430" y2="95" stroke="#F1F5F9" />
          <line x1="48" y1="154" x2="430" y2="154" stroke="#F1F5F9" />
          <line x1="48" y1="210" x2="430" y2="210" stroke="#CBD5E1" />
          <text x="40" y="40" text-anchor="end" font-size="11" fill="#64748B">560M</text>
          <text x="40" y="99" text-anchor="end" font-size="11" fill="#64748B">485M</text>
          <text x="40" y="158" text-anchor="end" font-size="11" fill="#64748B">440M</text>
          <text x="40" y="214" text-anchor="end" font-size="11" fill="#64748B">410M</text>
          <polyline points="68,168 186,178 304,192 420,204" fill="none" stroke="#D97706" stroke-width="2" stroke-dasharray="5 4" />
          <polyline points="68,168 186,142 304,118 420,95" fill="none" stroke="#1D4ED8" stroke-width="3" />
          <polyline points="68,168 186,115 304,74 420,36" fill="none" stroke="#059669" stroke-width="2" />
          <circle cx="420" cy="36" r="4.5" fill="#059669" />
          <circle cx="420" cy="95" r="5" fill="#1D4ED8" />
          <circle cx="420" cy="204" r="4.5" fill="#D97706" />
          <text x="68" y="238" text-anchor="middle" font-size="11" fill="#0F172A">Q1 Actual</text>
          <text x="186" y="238" text-anchor="middle" font-size="11" fill="#0F172A">Q2 Projected</text>
          <text x="304" y="238" text-anchor="middle" font-size="11" fill="#0F172A">Q3 Projected</text>
          <text x="420" y="238" text-anchor="end" font-size="11" fill="#0F172A">Q4 Projected</text>
        </svg>`;
    }
    return `
      <svg viewBox="0 0 460 280" width="100%" height="280" role="img" aria-label="6-Dimension Radar Positioning Chart">
        <g transform="translate(230,140)">
          <polygon points="0,-100 87,-50 87,50 0,100 -87,50 -87,-50" fill="none" stroke="#CBD5E1" stroke-width="1" />
          <polygon points="0,-72 62,-36 62,36 0,72 -62,36 -62,-36" fill="none" stroke="#E2E8F0" stroke-width="1" />
          <polygon points="0,-44 38,-22 38,22 0,44 -38,22 -38,-22" fill="none" stroke="#E2E8F0" stroke-width="1" />
          <line x1="0" y1="-100" x2="0" y2="100" stroke="#E2E8F0" stroke-width="1" />
          <line x1="-87" y1="-50" x2="87" y2="50" stroke="#E2E8F0" stroke-width="1" />
          <line x1="-87" y1="50" x2="87" y2="-50" stroke="#E2E8F0" stroke-width="1" />
          <polygon points="0,-68 61,-35 62,36 0,74 -59,34 -69,-40" fill="rgba(148,163,184,0.16)" stroke="#94A3B8" stroke-width="1.5" stroke-dasharray="4 3" />
          <polygon points="0,-84 80,-46 68,39 0,86 -69,40 -55,-32" fill="rgba(29,78,216,0.18)" stroke="#1D4ED8" stroke-width="2.5" />
          <text x="0" y="-110" text-anchor="middle" font-size="11" font-weight="600" fill="#0F172A">Net Margin (84)</text>
          <text x="96" y="-52" text-anchor="start" font-size="11" font-weight="600" fill="#0F172A">Gross Margin (92)</text>
          <text x="96" y="56" text-anchor="start" font-size="11" font-weight="600" fill="#0F172A">Cash Velocity (78)</text>
          <text x="0" y="118" text-anchor="middle" font-size="11" font-weight="600" fill="#0F172A">Pricing Power (86)</text>
          <text x="-96" y="56" text-anchor="end" font-size="11" font-weight="600" fill="#0F172A">Pipeline Health (80)</text>
          <text x="-96" y="-52" text-anchor="end" font-size="11" font-weight="600" fill="#0F172A">Labor Efficiency (64)</text>
        </g>
      </svg>`;
  }

  function renderSeatChart(seatKey) {
    const spec = SEAT_CHART_SPECS[seatKey] || SEAT_CHART_SPECS.ceo;
    const titleEl = document.getElementById('ami-seat-chart-title');
    const tagEl = document.getElementById('ami-seat-chart-tag');
    const wrapEl = document.getElementById('ami-seat-chart-wrap');

    if (titleEl) titleEl.textContent = spec.title;
    if (tagEl) tagEl.textContent = spec.tag;
    if (wrapEl) wrapEl.style.display = 'block';

    if (seatChartInstance) {
      seatChartInstance.destroy();
      seatChartInstance = null;
    }

    if (wrapEl && typeof Chart !== 'undefined') {
      try {
        wrapEl.innerHTML = '<canvas id="ami-home-seat-chart" aria-label="Role executive chart preview"></canvas>';
        const canvas = document.getElementById('ami-home-seat-chart');
        seatChartInstance = new Chart(canvas.getContext('2d'), spec.config);
        return;
      } catch (e) {
        console.warn('Chart.js seat fallback triggered:', e.message);
      }
    }
    if (wrapEl) {
      wrapEl.innerHTML = buildSvgFallbackForSeat(seatKey);
    }
  }

  function renderBenchmarkDashboard(tabKey) {
    activeDashTab = tabKey || 'radar';
    const subEl = document.getElementById('ami-dash-sub');
    const footEl = document.getElementById('ami-dash-foot-left');
    const chartPanel = document.getElementById('ami-dash-chart-panel');
    const ledgerPanel = document.getElementById('ami-dash-ledger-panel');
    const canvasWrap = chartPanel ? chartPanel.querySelector('.ami-home-dash-canvas-wrap') : null;

    if (activeDashTab === 'ledger') {
      if (subEl) subEl.textContent = 'Head-to-Head KPI Comparison vs Industry Peer Median';
      if (chartPanel) chartPanel.style.display = 'none';
      if (ledgerPanel) ledgerPanel.style.display = 'block';
      return;
    }

    if (ledgerPanel) ledgerPanel.style.display = 'none';
    if (chartPanel) chartPanel.style.display = 'block';

    if (benchChartInstance) {
      benchChartInstance.destroy();
      benchChartInstance = null;
    }

    if (activeDashTab === 'radar') {
      if (subEl) subEl.textContent = '6-Dimension Competitive Positioning vs Industry Peer Median';
      if (footEl) footEl.textContent = 'Hover any radar vertex to inspect Company Index vs Industry Peer Median (0-100 scale).';
      if (canvasWrap && typeof Chart !== 'undefined') {
        try {
          canvasWrap.innerHTML = '<canvas id="ami-home-bench-chart" aria-label="Interactive BI dashboard chart preview"></canvas>';
          const canvas = document.getElementById('ami-home-bench-chart');
          benchChartInstance = new Chart(canvas.getContext('2d'), {
            type: 'radar',
            data: {
              labels: ['Net Margin', 'Gross Margin', 'Cash Velocity (DSO)', 'Pricing Power', 'Pipeline Health', 'Labor Efficiency'],
              datasets: [
                {
                  label: 'Company Actual',
                  data: [84, 92, 78, 86, 80, 64],
                  borderColor: '#1D4ED8',
                  backgroundColor: 'rgba(29, 78, 216, 0.16)',
                  pointBackgroundColor: '#1D4ED8',
                  borderWidth: 2
                },
                {
                  label: 'Industry Peer Median',
                  data: [68, 70, 72, 74, 68, 80],
                  borderColor: '#94A3B8',
                  backgroundColor: 'rgba(148, 163, 184, 0.12)',
                  pointBackgroundColor: '#64748B',
                  borderDash: [4, 4],
                  borderWidth: 1.5
                }
              ]
            },
            options: {
              animation: { duration: 480, easing: 'easeInOutCubic' },
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 12, family: 'Inter' }, color: '#334155' } }
              },
              scales: {
                r: {
                  min: 40,
                  max: 100,
                  ticks: { stepSize: 20, backdropColor: 'transparent', color: '#64748B', font: { size: 10 } },
                  pointLabels: { color: '#0F172A', font: { size: 11.5, weight: '600', family: 'Inter' } },
                  grid: { color: '#E2E8F0' },
                  angleLines: { color: '#CBD5E1' }
                }
              }
            }
          });
          return;
        } catch (e) {
          console.warn('Chart.js radar fallback triggered:', e.message);
        }
      }
      if (canvasWrap) canvasWrap.innerHTML = buildSvgFallbackForBench('radar');
    } else if (activeDashTab === 'scenarios') {
      if (subEl) subEl.textContent = 'Three-Scenario Financial Outlook: Base (50%), Bull (25%), Bear (25%)';
      if (footEl) footEl.textContent = 'Projected quarterly operating cashflow with macro interest-rate & USD/IDR sensitivity (Rp Million).';
      if (canvasWrap && typeof Chart !== 'undefined') {
        try {
          canvasWrap.innerHTML = '<canvas id="ami-home-bench-chart" aria-label="Interactive BI dashboard chart preview"></canvas>';
          const canvas = document.getElementById('ami-home-bench-chart');
          benchChartInstance = new Chart(canvas.getContext('2d'), {
            type: 'line',
            data: {
              labels: ['Q1 Actual', 'Q2 Projected', 'Q3 Projected', 'Q4 Projected'],
              datasets: [
                { label: 'Bull Case (25% Prob)', data: [425, 478, 522, 560], borderColor: '#059669', backgroundColor: 'rgba(5,150,105,0.08)', fill: '+1', tension: 0.35, pointRadius: 4 },
                { label: 'Base Case (50% Prob)', data: [425, 448, 468, 485], borderColor: '#1D4ED8', backgroundColor: 'rgba(29,78,216,0.12)', fill: '+1', tension: 0.35, pointRadius: 5, borderWidth: 2.5 },
                { label: 'Bear Floor (25% Prob)', data: [425, 420, 415, 410], borderColor: '#D97706', backgroundColor: 'rgba(217,119,6,0.06)', borderDash: [5, 4], tension: 0.35, pointRadius: 4 }
              ]
            },
            options: {
              animation: { duration: 480, easing: 'easeInOutCubic' },
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 12, family: 'Inter' }, color: '#334155' } }
              },
              scales: {
                y: { min: 380, max: 580, grid: { color: '#F1F5F9' }, ticks: { color: '#64748B', font: { size: 11 } } },
                x: { grid: { display: false }, ticks: { color: '#0F172A', font: { size: 11.5, weight: '600' } } }
              }
            }
          });
          return;
        } catch (e) {
          console.warn('Chart.js scenarios fallback triggered:', e.message);
        }
      }
      if (canvasWrap) canvasWrap.innerHTML = buildSvgFallbackForBench('scenarios');
    }
  }

  function updateBriefView() {
    const base = HOME_SEAT_BRIEFS[activeSeat] || HOME_SEAT_BRIEFS.ceo;
    const briefStage = document.querySelector('.ami-home-brief-stage');
    const srcEl = document.getElementById('ami-brief-source');
    const answerEl = document.getElementById('ami-brief-answer');
    const m1LabelEl = document.getElementById('ami-m1-label');
    const m1ValEl = document.getElementById('ami-m1-val');
    const m2LabelEl = document.getElementById('ami-m2-label');
    const m2ValEl = document.getElementById('ami-m2-val');
    const m3LabelEl = document.getElementById('ami-m3-label');
    const m3ValEl = document.getElementById('ami-m3-val');
    const outcomeEl = document.getElementById('ami-brief-outcome');

    document.getElementById('ami-brief-title').textContent = base.title;
    document.getElementById('ami-brief-question').textContent = `"${base.question}"`;
    srcEl.className = base.statusClass;
    srcEl.textContent = base.source;
    answerEl.textContent = base.answer;
    m1LabelEl.textContent = base.m1Label;
    m1ValEl.textContent = base.m1Val;
    m2LabelEl.textContent = base.m2Label;
    m2ValEl.textContent = base.m2Val;
    m3LabelEl.textContent = base.m3Label;
    m3ValEl.textContent = base.m3Val;
    outcomeEl.textContent = base.outcome;

    if (briefStage) {
      briefStage.classList.remove('ami-home-brief-animate');
      void briefStage.offsetWidth;
      briefStage.classList.add('ami-home-brief-animate');
    }

    renderSeatChart(activeSeat);
  }

  updateBriefView();
  renderBenchmarkDashboard(activeDashTab);

  // Benchmark dashboard view switcher tabs
  document.querySelectorAll('.ami-home-dash-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      const tabKey = btn.dataset.dash || 'radar';
      document.querySelectorAll('.ami-home-dash-tab').forEach(b => {
        const isSel = b === btn;
        b.classList.toggle('active', isSel);
        b.setAttribute('aria-selected', isSel ? 'true' : 'false');
      });
      renderBenchmarkDashboard(tabKey);
    });
  });

  // Seat tab buttons
  document.querySelectorAll('.ami-home-seat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeSeat = btn.dataset.seat || 'ceo';
      document.querySelectorAll('.ami-home-seat-btn').forEach(b => {
        const isSel = b === btn;
        b.classList.toggle('active', isSel);
        b.setAttribute('aria-selected', isSel ? 'true' : 'false');
      });
      updateBriefView();
    });
  });

  // AMI NEO Outcome System 3-Stage Walkthrough (Bento Grid Layout)
  const OUTCOME_STAGES = {
    bi: {
      eyebrow: 'STAGE 01 OF 03 · CROSS-SYSTEM CONTEXT DIAGNOSIS',
      status: 'ERP, CRM, HRIS & Accounting Linked',
      title: 'Multi-System Diagnostic & Anomaly Detection',
      desc: 'Instead of reading isolated historical spreadsheets, AMI Neo understands business context across your operational systems to pinpoint anomalies before margins erode.',
      takeaway: 'Eliminate manual cross-sheet reconciliation by catching margin leaks automatically as operations happen.',
      progLabel: 'Loop Stage 1: Data & Context Synthesized',
      progVal: '33% Closed-Loop Flow',
      progWidth: '33%',
      cards: [
        { k: 'Signal Flagged', v: '+24% Overtime Spike', s: 'Plant Operations QoQ variance', accent: '#B45309' },
        { k: 'Labor-to-Revenue', v: '37.3% vs 28.3%', s: '9.0 pts above industry median', accent: '#0F172A' },
        { k: 'Root Anomaly', v: 'Line A Shift Overlap', s: 'Detected across HRIS & ERP logs', accent: '#0F172A' },
        { k: 'Diagnostic Confidence', v: 'Source Verified', s: 'Audited against payroll & invoices', accent: '#15803D' }
      ]
    },
    decision: {
      eyebrow: 'STAGE 02 OF 03 · ROOT-CAUSE RANKING & ACTION PLAN',
      status: 'Ranked by Margin & Cash Impact',
      title: 'Strategic Prioritization & Recommended Action',
      desc: 'Management from CEO to department heads receives ranked root causes, clear urgency ordering, and scenario-tested recommendations tailored to company constraints.',
      takeaway: 'Focus executive meetings on top-ranked actions backed by quantified margin simulations rather than guesswork.',
      progLabel: 'Loop Stage 2: Executive Decision Prioritized',
      progVal: '67% Closed-Loop Flow',
      progWidth: '67%',
      cards: [
        { k: 'Priority #1 Action', v: 'Rebalance Line A Shifts', s: 'Eliminate non-peak overlap hours', accent: '#1D4ED8' },
        { k: 'Priority #2 Action', v: 'Defer Extra Hiring', s: 'Redirect existing capacity first', accent: '#0F172A' },
        { k: 'Priority #3 Action', v: 'Align Supplier Batches', s: 'Sync delivery to peak shifts', accent: '#0F172A' },
        { k: 'Simulated Impact', v: '+2.4% Net Margin', s: 'Projected within 2 quarters', accent: '#15803D' }
      ]
    },
    outcome: {
      eyebrow: 'STAGE 03 OF 03 · CLOSED-LOOP OUTCOME SCORECARD',
      status: 'Active Monitoring · Week 4',
      title: 'Measurable Margin & Workforce Impact Tracking',
      desc: 'Most AI initiatives stall right after deployment. AMI Neo measures every recommended intervention from initial operational baseline to verified financial savings.',
      takeaway: 'Prove business value after go-live with audited baseline vs target metrics instead of stopping at static AI insights.',
      progLabel: 'Outcome Trajectory Progress',
      progVal: '66% Verified Impact',
      progWidth: '66%',
      cards: [
        { k: 'Initial Baseline', v: '37.3% Ratio', s: 'Labor-to-Revenue pre-action', accent: '#0F172A' },
        { k: '60-Day Target', v: '30.5% Goal', s: '-6.8 pts margin recovery', accent: '#0F172A' },
        { k: 'Estimated Financial ROI', v: '+Rp 42M / mo', s: 'Recurring operating savings', accent: '#1D4ED8' },
        { k: 'Outcome Monitoring', v: '32.8% (Week 4)', s: '66% progress toward target', accent: '#15803D' }
      ]
    }
  };

  function renderOutcomeStage(stageKey) {
    const spec = OUTCOME_STAGES[stageKey] || OUTCOME_STAGES.outcome;
    const panel = document.getElementById('ami-outcome-panel');
    const ey = document.getElementById('ami-out-eyebrow');
    const st = document.getElementById('ami-out-status');
    const ti = document.getElementById('ami-out-title');
    const ds = document.getElementById('ami-out-desc');
    const tk = document.getElementById('ami-out-takeaway');
    const cardsEl = document.getElementById('ami-out-cards');
    const pl = document.getElementById('ami-out-prog-label');
    const pv = document.getElementById('ami-out-prog-val');
    const pb = document.getElementById('ami-out-prog-bar');

    if (ey) ey.textContent = spec.eyebrow;
    if (st) st.textContent = spec.status;
    if (ti) ti.textContent = spec.title;
    if (ds) ds.textContent = spec.desc;
    if (tk) tk.textContent = spec.takeaway;
    if (pl) pl.textContent = spec.progLabel;
    if (pv) pv.textContent = spec.progVal;
    if (pb) pb.style.width = spec.progWidth;

    if (cardsEl) {
      cardsEl.innerHTML = spec.cards.map(c => `
        <div class="ami-home-outcome-card">
          <div style="font-size:11.5px;color:#64748B;font-weight:600">${c.k}</div>
          <div style="font-size:20px;font-weight:700;color:${c.accent};margin-top:4px;font-variant-numeric:tabular-nums">${c.v}</div>
          <div style="font-size:12px;color:#475569;margin-top:2px">${c.s}</div>
        </div>
      `).join('');
    }

    if (panel) {
      panel.classList.remove('ami-home-brief-animate');
      void panel.offsetWidth;
      panel.classList.add('ami-home-brief-animate');
    }
  }

  renderOutcomeStage('outcome');
  document.querySelectorAll('.ami-home-stage-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const sk = btn.dataset.stage || 'outcome';
      document.querySelectorAll('.ami-home-stage-btn').forEach(b => {
        const isSel = b === btn;
        b.classList.toggle('active', isSel);
        b.setAttribute('aria-selected', isSel ? 'true' : 'false');
      });
      renderOutcomeStage(sk);
    });
  });

  // Mobile menu toggle
  const mobileToggle = document.getElementById('ami-home-mobile-toggle');
  const mobileDrawer = document.getElementById('ami-home-mobile-drawer');
  if (mobileToggle && mobileDrawer) {
    mobileToggle.addEventListener('click', () => {
      const isOpen = mobileDrawer.classList.toggle('open');
      mobileToggle.classList.toggle('is-open', isOpen);
      mobileToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      mobileToggle.setAttribute('aria-label', isOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi');
    });
  }

  // Smooth anchor scrolling, Scroll-Spy & Scroll-Linked Scrubbing inside .ami-home-scroll
  const scrollContainer = document.getElementById('ami-home-scroll');
  const navLinks = Array.from(document.querySelectorAll('.ami-home-nav .ami-home-nav-link'));
  const trackedSections = ['top', 'perspectives', 'benchmark', 'governance', 'walkthrough']
    .map(id => document.getElementById(id))
    .filter(Boolean);

  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const heroStageEl = document.querySelector('#top > .ami-home-hero-grid');
  const scrubTargets = [
    document.querySelector('.ami-home-intro-band .ami-home-intro-content'),
    document.querySelector('#perspectives .ami-home-w'),
    document.querySelector('#benchmark .ami-home-comp-split'),
    document.querySelector('#governance .ami-home-gov-split'),
    document.querySelector('#outcome-system .ami-home-w'),
    document.querySelector('#walkthrough .ami-home-walkthrough-box')
  ].filter(Boolean);

  scrubTargets.forEach(el => el.classList.add('ami-home-scrub'));

  function easeInOutQuad(t) {
    return t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  }

  function updateScrollScrub() {
    if (!scrollContainer) return;
    const scrollTop = scrollContainer.scrollTop;
    const vh = scrollContainer.clientHeight || window.innerHeight || 800;

    if (!prefersReducedMotion) {
      if (heroStageEl) {
        if (scrollTop <= 4) {
          heroStageEl.style.opacity = '';
          heroStageEl.style.transform = '';
        } else {
          const heroOut = Math.min(1, Math.max(0, (scrollTop - 4) / 360));
          const easedHero = easeInOutQuad(heroOut);
          heroStageEl.style.opacity = (1 - 0.78 * easedHero).toFixed(3);
          heroStageEl.style.transform = `translate3d(0, ${(-20 * easedHero).toFixed(1)}px, 0)`;
        }
      }

      scrubTargets.forEach(el => {
        const rect = el.getBoundingClientRect();
        const enterRaw = (vh * 0.98 - rect.top) / (vh * 0.36);
        const exitRaw = (rect.bottom + 80) / (vh * 0.28 + 80);
        const enterEase = easeInOutQuad(enterRaw);
        const exitEase = easeInOutQuad(exitRaw);
        const vis = Math.min(enterEase, exitEase);

        if (vis >= 0.995) {
          el.style.opacity = '1';
          el.style.transform = 'translate3d(0, 0px, 0)';
        } else {
          const opacity = 0.16 + 0.84 * vis;
          const offsetY = rect.top > vh * 0.62 ? (1 - enterEase) * 26 : -(1 - exitEase) * 14;
          el.style.opacity = opacity.toFixed(3);
          el.style.transform = `translate3d(0, ${offsetY.toFixed(1)}px, 0)`;
        }
      });
    }
  }

  function setActiveNavTarget(targetId) {
    navLinks.forEach(a => {
      a.classList.toggle('active', a.dataset.target === targetId);
    });
  }

  if (scrollContainer && trackedSections.length) {
    let scrollTicking = false;
    const onScrollFrame = () => {
      const scrollTop = scrollContainer.scrollTop;
      let currentId = 'top';
      for (const sec of trackedSections) {
        if (sec.offsetTop - 160 <= scrollTop) {
          currentId = sec.id;
        }
      }
      setActiveNavTarget(currentId);
      updateScrollScrub();
      scrollTicking = false;
    };

    scrollContainer.addEventListener('scroll', () => {
      if (scrollTicking) return;
      scrollTicking = true;
      window.requestAnimationFrame(onScrollFrame);
    }, { passive: true });

    window.addEventListener('resize', () => {
      window.requestAnimationFrame(updateScrollScrub);
    }, { passive: true });

    window.requestAnimationFrame(updateScrollScrub);
  }

  document.querySelectorAll('.ami-home-scroll-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = link.dataset.target;
      const targetEl = document.getElementById(targetId);
      if (targetEl && scrollContainer) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setActiveNavTarget(targetId);
      }
      if (mobileDrawer && mobileDrawer.classList.contains('open')) {
        mobileDrawer.classList.remove('open');
        if (mobileToggle) {
          mobileToggle.classList.remove('is-open');
          mobileToggle.setAttribute('aria-expanded', 'false');
          mobileToggle.setAttribute('aria-label', 'Buka menu navigasi');
        }
      }
    });
  });

  // Sign In triggers
  document.querySelectorAll('.ami-open-login-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      renderLogin();
    });
  });

  // Walkthrough form submission (sends via Brevo-backed /api/walkthrough endpoint)
  const demoForm = document.getElementById('ami-walkthrough-form');
  if (demoForm) {
    demoForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const nameVal = document.getElementById('ami-demo-name').value.trim();
      const emailVal = document.getElementById('ami-demo-email').value.trim();
      const compVal = document.getElementById('ami-demo-company').value.trim();
      const industryVal = (document.getElementById('ami-demo-industry')?.value || 'Manufacturing & Industrial').trim();
      const focusVal = document.getElementById('ami-demo-focus').value;
      const msgVal = (document.getElementById('ami-demo-message')?.value || '').trim();
      const fb = document.getElementById('ami-demo-feedback');
      const submitBtn = document.getElementById('ami-demo-submit-btn');

      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal);
      if (nameVal.length < 2 || !emailOk || compVal.length < 2) {
        fb.style.cssText = 'display:block;padding:12px 14px;border-radius:10px;background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5;font-size:14px;margin-top:8px';
        fb.innerHTML = '<strong>Please complete all fields:</strong> Enter your full name, a valid work email address, and your company name.';
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending Request...';
      }
      fb.style.display = 'none';

      try {
        const res = await fetch('/api/walkthrough', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: nameVal,
            email: emailVal,
            company: compVal,
            industry: industryVal,
            priority: focusVal,
            message: msgVal
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Failed to send walkthrough request.');
        }

        fb.style.cssText = 'display:block;padding:12px 14px;border-radius:10px;background:#DCFCE7;color:#166534;border:1px solid #86EFAC;font-size:14px;margin-top:8px';
        fb.innerHTML = `<strong>Walkthrough request sent:</strong> Thank you, ${esc(nameVal)}. We have delivered your inquiry for ${esc(compVal)} (${esc(industryVal)} · ${esc(focusVal)}) and sent a confirmation to ${esc(emailVal)}.`;
        demoForm.reset();
      } catch (err) {
        fb.style.cssText = 'display:block;padding:12px 14px;border-radius:10px;background:#FEE2E2;color:#991B1B;border:1px solid #FCA5A5;font-size:14px;margin-top:8px';
        fb.innerHTML = `<strong>Request could not be sent:</strong> ${esc(err.message)}`;
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Book Walkthrough';
        }
      }
    });
  }
}

/* ════════════════════════════════════════════════════════════════════════════
   LOGIN
════════════════════════════════════════════════════════════════════════════ */
function renderLogin(pushHistory = true) {
  if (pushHistory && window.location.pathname !== '/login') {
    window.history.pushState({}, document.title, '/login');
  }
  document.getElementById('app').innerHTML = `
    <div class="login-page">
      <div class="login-card">
        <div style="display:flex;justify-content:flex-start;margin-bottom:12px">
          <button type="button" class="btn btn-ghost btn-sm" id="back-to-home-btn">&larr; Back to Home</button>
        </div>

        <div class="login-logo">
          <img src="/images/logo.png" alt="AMI" class="login-brand-full" />
        </div>
        <div class="login-brand-name">Agentic Management Intelligence</div>
        <div class="login-brand-sub">by Kodegiri &middot; Agent Operasional Manajemen</div>
        <div class="login-divider"></div>

        <div id="login-error" class="login-error"></div>

        <form class="login-form" id="login-form" novalidate>
          <div class="form-group">
            <label class="form-label" for="login-email">Alamat Email</label>
            <input class="form-input" id="login-email" type="email"
              placeholder="nama@organisasi.com" autocomplete="email" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="login-pass">Kata Sandi</label>
            <input class="form-input" id="login-pass" type="password"
              placeholder="&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;" autocomplete="current-password" required />
          </div>
          <button class="btn btn-primary login-btn" type="submit" id="login-btn">
            Masuk ke Sistem
          </button>
        </form>

      </div>
    </div>
  `;

  const backHomeBtn = document.getElementById('back-to-home-btn');
  if (backHomeBtn) {
    backHomeBtn.addEventListener('click', () => renderHomePage());
  }

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('login-btn');
    const errEl = document.getElementById('login-error');
    const emailVal = document.getElementById('login-email').value.trim();
    const passVal = document.getElementById('login-pass').value.trim();

    if (!emailVal && !passVal) {
      errEl.textContent = 'Alamat email & kata sandi wajib diisi';
      errEl.classList.add('show');
      return;
    }
    if (!emailVal) {
      errEl.textContent = 'Alamat email wajib diisi';
      errEl.classList.add('show');
      return;
    }
    if (!passVal) {
      errEl.textContent = 'Kata sandi wajib diisi';
      errEl.classList.add('show');
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Mengautentikasi...';
    errEl.classList.remove('show');
    try {
      const res = await api('POST', '/api/auth/login', {
        email: emailVal,
        password: document.getElementById('login-pass').value
      });
      saveAuthToken(res.token);
      currentUser = res.user;
      if (window.location.pathname === '/login') {
        window.history.replaceState({}, document.title, '/');
      }
      if (!currentUser.hasAgreedTerms) {
        showTermsModal(() => renderApp());
      } else {
        renderApp();
      }
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.add('show');
      btn.disabled = false;
      btn.textContent = 'Masuk ke Sistem';
    }
  });
}

/* ════════════════════════════════════════════════════════════════════════════
   APP SHELL
════════════════════════════════════════════════════════════════════════════ */
function renderApp() {
  const isAdmin = currentUser.role === 'superadmin';

  const tabs = isAdmin
    ? `<div class="nav-tab active" data-page="chatbot">Chatbot</div>
       <div class="nav-tab" data-page="companies">Manajemen Company</div>
       <div class="nav-tab" data-page="users">Manajemen User</div>
       <div class="nav-tab" data-page="roles">Manajemen Role</div>
       <div class="nav-tab" data-page="agents">Sub-Agents & Prompts</div>
       <div class="nav-tab" data-page="knowledge">Knowledge Base</div>
       <div class="nav-tab" data-page="logs">Log Sistem</div>`
    : `<div class="nav-tab active" data-page="chatbot">Chatbot</div>`;

  const companyBadgeHtml = currentUser.companyName
    ? `<span class="company-badge" title="Perusahaan">${esc(currentUser.companyName)}</span>`
    : (isAdmin ? `<span class="company-badge platform-badge" title="Platform SuperAdmin">SuperAdmin</span>` : '');

  const baseDashUrl = (appConfig && appConfig.dashboardPublicUrl) ? appConfig.dashboardPublicUrl : '/dashboard';
  const buildDashUrl = (t) => t ? `${baseDashUrl}${baseDashUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(t)}` : baseDashUrl;
  const dashUrl = buildDashUrl(token);

  document.getElementById('app').innerHTML = `
    <div class="app-shell">

      <header class="topbar">
        <div class="topbar-left">
          <button class="sidebar-toggle-btn" id="sidebar-toggle-btn" title="Buka/Tutup Sidebar" style="display: none;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
              <line x1="9" y1="3" x2="9" y2="21"/>
            </svg>
          </button>
          
          <!-- Persistent Brand & New Session Compose Saat Sidebar Hidden -->
          <div class="topbar-collapsed-brand" id="topbar-collapsed-brand" style="display:none; align-items:center; gap:8px;">
            <button type="button" class="btn-topbar-brand" id="btn-topbar-brand-home" title="Kembali ke Beranda" style="display:flex;align-items:center;gap:6px;background:none;border:none;cursor:pointer;padding:0;">
              <img src="/images/logo.png" alt="AMI" class="topbar-brand-full" />
            </button>
            <button type="button" class="btn-topbar-compose" id="btn-topbar-compose" title="Sesi Baru (⌘N)" style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:6px;border:1px solid #E2E8F0;background:#F8FAFC;color:#64748B;cursor:pointer;transition:all 0.15s ease;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            </button>
            <span style="height:16px;width:1px;background:#E2E8F0;margin:0 2px;"></span>
          </div>

          <img src="/images/logo.png" alt="AMI" class="topbar-brand-full" id="topbar-brand-full" />
        </div>
        <div class="topbar-right">
          <!-- 1. Compact Search Trigger (⌘K) -->
          <button type="button" class="btn-topbar-search" id="btn-topbar-search" title="Cari dalam percakapan (⌘K)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <span class="search-txt">Cari...</span>
            <kbd class="search-kbd">⌘K</kbd>
          </button>

          <!-- 2. Dashboard Navigation Button (Existing AMI Dashboard) -->
          <a href="${dashUrl}" class="btn-dash-topbar" id="btn-dash-topbar" title="Buka AMI Dashboard BI">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
            <span>Dashboard</span>
          </a>

          <!-- 3. Notification Bell Icon Button with Actual Count Badge -->
          <button class="btn btn-ghost btn-sm btn-notif-topbar" id="btn-notif-topbar" title="Pusat Notifikasi & Alert">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
            </svg>
            <span class="notif-badge-count" id="notif-topbar-count" style="display:none;">0</span>
          </button>

          <!-- 4. Profile Dropdown Menu with Channels & Integrations -->
          <div class="topbar-user-dropdown-wrap" style="position:relative;">
            <button type="button" class="topbar-user-btn" id="topbar-user-btn" title="Menu Pengguna">
              <div class="user-avatar">${initials(currentUser.name)}</div>
              <span class="user-name">${esc(currentUser.name)}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
            </button>

            <div class="profile-dropdown-menu" id="profile-dropdown-menu" style="display:none;">
              <div class="pdm-header">
                <div class="pdm-user-name">${esc(currentUser.name)}</div>
                <div class="pdm-user-sub">${esc(currentUser.email || currentUser.username || '')} &middot; ${esc(currentUser.companyName || 'Workspace')}</div>
              </div>
              <div class="pdm-body">
                <button type="button" class="pdm-item" id="pdm-channels-btn">
                  <span class="pdm-item-left">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    <span>Channels &amp; Integrations</span>
                  </span>
                  <span class="channels-count-badge" id="dropdown-channels-badge">1/5</span>
                </button>
                <button type="button" class="pdm-item" id="pdm-rules-btn">
                  <span class="pdm-item-left">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                    <span>Aturan Alert &amp; Web Push</span>
                  </span>
                </button>
              </div>
              <div class="pdm-footer">
                <button type="button" class="pdm-logout" id="logout-btn">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <!-- Full-Width Inline Filter Bar (Slides down on ⌘K / Cari click — Single Unified Search) -->
      <div class="inline-filter-topbar" id="inline-filter-topbar" style="display:none;">
        <div class="inline-filter-inner">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="text" id="inline-filter-input" placeholder="Filter kata kunci dalam sesi atau dokumen..." autocomplete="off" />
          <span class="chat-search-counter" id="chat-search-counter"></span>
          <div class="chat-search-nav-btns" id="chat-search-nav-btns" style="display:flex;align-items:center;gap:2px;">
            <button type="button" class="btn-search-nav" id="btn-search-prev" title="Sebelumnya (Shift+Enter)" disabled>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>
            </button>
            <button type="button" class="btn-search-nav" id="btn-search-next" title="Berikutnya (Enter)" disabled>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
          </div>
          <button type="button" class="btn-esc-filter" id="btn-esc-filter">ESC</button>
        </div>
      </div>

      <nav class="nav-tabs" id="nav-tabs" style="${isAdmin ? '' : 'display:none;'}">${tabs}</nav>

      <div class="app-content">
        <div class="page active" id="page-chatbot"></div>
        ${isAdmin ? `
          <div class="page" id="page-companies"></div>
          <div class="page" id="page-users"></div>
          <div class="page" id="page-roles"></div>
          <div class="page" id="page-agents"></div>
          <div class="page" id="page-knowledge"></div>
          <div class="page" id="page-logs"></div>
        ` : ''}
      </div>

    </div>
  `;

  const toggleBtn = document.getElementById('sidebar-toggle-btn');
  if (toggleBtn) {
    toggleBtn.style.display = 'flex';
    toggleBtn.onclick = () => {
      const chatPage = document.querySelector('.chat-page');
      if (!chatPage) return;
      if (window.innerWidth <= 1024) {
        chatPage.classList.remove('sidebar-collapsed');
        chatPage.classList.toggle('sidebar-open');
      } else {
        chatPage.classList.remove('sidebar-open');
        const isCollapsed = chatPage.classList.toggle('sidebar-collapsed');
        syncTopbarCollapsedBrand(isCollapsed);
      }
    };
  }

  function syncTopbarCollapsedBrand(isCollapsed) {
    const brandGroup = document.getElementById('topbar-collapsed-brand');
    const brandFull = document.getElementById('topbar-brand-full');
    if (!brandGroup) return;
    if (isCollapsed && window.innerWidth > 1024) {
      brandGroup.style.display = 'flex';
      if (brandFull) brandFull.style.display = 'none';
    } else {
      brandGroup.style.display = 'none';
      if (brandFull) brandFull.style.display = 'block';
    }
  }

  if (window._amiSidebarResizeHandler) {
    window.removeEventListener('resize', window._amiSidebarResizeHandler);
  }
  window._amiSidebarResizeHandler = () => {
    const chatPage = document.querySelector('.chat-page');
    if (!chatPage) return;
    if (window.innerWidth > 1024) {
      chatPage.classList.remove('sidebar-open');
      syncTopbarCollapsedBrand(chatPage.classList.contains('sidebar-collapsed'));
    } else {
      chatPage.classList.remove('sidebar-collapsed');
      syncTopbarCollapsedBrand(false);
    }
  };
  window.addEventListener('resize', window._amiSidebarResizeHandler);

  // Bind new session button on topbar
  document.getElementById('btn-topbar-compose')?.addEventListener('click', () => {
    document.getElementById('btn-new-room')?.click();
  });

  document.getElementById('btn-topbar-brand-home')?.addEventListener('click', () => {
    document.getElementById('btn-new-room')?.click();
  });

  // Profile dropdown toggle
  const userBtn = document.getElementById('topbar-user-btn');
  const profMenu = document.getElementById('profile-dropdown-menu');
  if (userBtn && profMenu) {
    userBtn.onclick = (e) => {
      e.stopPropagation();
      const isShow = profMenu.style.display === 'block';
      profMenu.style.display = isShow ? 'none' : 'block';
    };
    document.addEventListener('click', (e) => {
      if (!profMenu.contains(e.target) && e.target !== userBtn) {
        profMenu.style.display = 'none';
      }
    });
  }

  document.getElementById('pdm-channels-btn')?.addEventListener('click', () => {
    if (profMenu) profMenu.style.display = 'none';
    openChannelsHubModal('msg');
  });

  document.getElementById('pdm-rules-btn')?.addEventListener('click', () => {
    if (profMenu) profMenu.style.display = 'none';
    openNotificationModal('rules');
  });

  // Inline filter bar toggle (⌘K)
  const btnTopSearch = document.getElementById('btn-topbar-search');
  const inlineFilterBar = document.getElementById('inline-filter-topbar');
  const inlineFilterInp = document.getElementById('inline-filter-input');
  const btnEscFilter = document.getElementById('btn-esc-filter');

  function openInlineFilter() {
    if (inlineFilterBar) {
      inlineFilterBar.style.display = 'block';
      inlineFilterInp?.focus();
      inlineFilterInp?.select();
    }
  }

  function closeInlineFilter() {
    if (inlineFilterBar) {
      inlineFilterBar.style.display = 'none';
      inlineFilterBar.classList.remove('has-val');
      if (inlineFilterInp) {
        inlineFilterInp.value = '';
        inlineFilterInp.dispatchEvent(new Event('input'));
      }
    }
  }

  if (btnTopSearch) btnTopSearch.onclick = openInlineFilter;
  if (btnEscFilter) btnEscFilter.onclick = closeInlineFilter;

  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openInlineFilter();
    } else if (e.key === 'Escape') {
      closeInlineFilter();
      if (profMenu) profMenu.style.display = 'none';
    }
  });

  // Dashboard topbar SSO link handler (always ensure fresh token is attached)
  const btnDash = document.getElementById('btn-dash-topbar');
  if (btnDash) {
    btnDash.onclick = () => {
      if (token) {
        btnDash.href = buildDashUrl(token);
      }
    };
  }

  // Channels status sync (moved to profile dropdown)
  const legacyChannelsBtn = document.getElementById('btn-channels-topbar');
  if (legacyChannelsBtn) legacyChannelsBtn.onclick = () => openChannelsHubModal('msg');
  refreshChannelsStatus();

  // Notification button handler, FCM Client Init & actual alert badge sync
  const notifTopbarBtn = document.getElementById('btn-notif-topbar');
  if (notifTopbarBtn) notifTopbarBtn.onclick = () => openNotificationModal('alerts');
  initFCMClient();
  refreshActualNotificationBadge();

  document.getElementById('nav-tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('.nav-tab');
    if (!tab) return;
    const pg = tab.dataset.page;
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`page-${pg}`).classList.add('active');

    // Toggle menu button visibility depending on the chatbot page
    if (toggleBtn) {
      toggleBtn.style.display = pg === 'chatbot' ? 'flex' : 'none';
    }

    if (pg === 'companies') renderCompaniesPage();
    if (pg === 'users') renderUsersPage();
    if (pg === 'roles') renderRolesPage();
    if (pg === 'agents') renderAgentsPage();
    if (pg === 'knowledge') renderKnowledgePage();
    if (pg === 'logs') renderSystemLogsPage();
  });

  document.getElementById('logout-btn').addEventListener('click', () => {
    clearAuthToken();
    currentUser = null;
    activeRoomId = null;
    sessionStorage.removeItem('ami_terms_accepted');
    if (sseSource) { sseSource.close(); sseSource = null; }
    if (window.location.search) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    renderLogin();
  });

  renderChatPage();
}

/* ── Channels Hub & Omnichannel Modal Helpers ────────────────────────────── */
let currentChannelsStatus = {
  telegram: { linked: false, configured: false },
  whatsapp: { linked: false, configured: false },
  line: { linked: false, configured: false },
  imessage: { linked: false, configured: false },
  google: { connected: false }
};

async function refreshChannelsStatus() {
  try {
    const [tg, wa, line, im, gg] = await Promise.all([
      api('GET', '/api/telegram/status').catch(() => ({ linked: false, configured: false })),
      api('GET', '/api/whatsapp/status').catch(() => ({ linked: false, configured: false })),
      api('GET', '/api/line/status').catch(() => ({ linked: false, configured: false })),
      api('GET', '/api/imessage/status').catch(() => ({ linked: false, configured: false })),
      api('GET', '/api/google/status').catch(() => ({ connected: false }))
    ]);

    currentChannelsStatus = { telegram: tg, whatsapp: wa, line, imessage: im, google: gg };

    let activeCount = 0;
    if (tg?.linked) activeCount++;
    if (wa?.linked) activeCount++;
    if (line?.linked) activeCount++;
    if (im?.linked) activeCount++;
    if (gg?.connected) activeCount++;

    const countEl = document.getElementById('channels-topbar-count');
    const btn = document.getElementById('btn-channels-topbar');
    const dropdownBadge = document.getElementById('dropdown-channels-badge');
    if (countEl) {
      countEl.textContent = activeCount;
      countEl.classList.toggle('has-active', activeCount > 0);
    }
    if (dropdownBadge) {
      dropdownBadge.textContent = `${activeCount}/5`;
      dropdownBadge.classList.toggle('has-active', activeCount > 0);
    }
    if (btn) {
      btn.classList.toggle('linked', activeCount > 0);
    }

    return currentChannelsStatus;
  } catch (e) {
    return currentChannelsStatus;
  }
}

// Backward compatibility helper
async function refreshTelegramStatus() {
  const status = await refreshChannelsStatus();
  return status.telegram;
}

function updateTelegramTopbarStatus(linked, username) {
  refreshChannelsStatus();
}

/* ── Official Channel Brand SVG Logos ───────────────────────────────────── */
function getChannelIcon(channel, size = 20) {
  switch (channel) {
    case 'telegram':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="${size}" height="${size}" style="vertical-align:middle;flex-shrink:0;display:inline-block;">
        <circle cx="120" cy="120" r="120" fill="#2AABEE"/>
        <path d="M54 116.5l111.5-46.3c5.1-2.1 9.6 1 8 7.3l-19 89.5c-1.4 6.3-5.2 7.8-10.4 4.9l-28.9-21.3-13.9 13.4c-1.5 1.5-2.8 2.8-5.7 2.8l2.1-29.3 53.3-48.2c2.3-2.1-0.5-3.2-3.6-1.2l-65.9 41.5-28.4-8.9c-6.2-1.9-6.3-6.2 1.3-9.2z" fill="#FFF"/>
      </svg>`;

    case 'whatsapp':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 308 308" width="${size}" height="${size}" style="vertical-align:middle;flex-shrink:0;display:inline-block;">
        <path fill="#25D366" d="M154 0C69 0 0 69 0 154c0 30 9 58 24 83L8 300l66-17c24 14 51 21 80 21 85 0 154-69 154-154S239 0 154 0z"/>
        <path fill="#FFF" d="M154 26c71 0 128 57 128 128 0 71-57 128-128 128-26 0-51-8-72-22l-5-3-42 11 11-41-3-5c-15-22-23-48-23-74C20 83 77 26 154 26z"/>
        <path fill="#25D366" d="M154 36c-65 0-118 53-118 118 0 25 8 49 22 69l3 5-7 27 28-7 5 3c20 13 43 20 67 20 65 0 118-53 118-118S219 36 154 36z"/>
        <path fill="#FFF" d="M116 88c-3-6-6-6-9-6h-8c-3 0-7 1-10 5-4 4-14 14-14 34s14 40 16 43c2 3 28 43 68 60 33 14 40 11 47 10 7-1 23-9 26-19 3-9 3-17 2-19-1-2-4-3-8-5s-23-11-27-12c-4-2-6-2-9 2-3 4-10 12-12 15-2 2-5 3-9 1-4-2-17-6-33-20-12-11-20-25-23-29-2-4 0-6 2-8 2-2 4-5 6-7 2-3 3-4 4-7 1-2 1-5 0-7s-9-21-12-28z"/>
      </svg>`;

    case 'line':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" style="vertical-align:middle;flex-shrink:0;display:inline-block;">
        <path fill="#06C755" d="M24 10.304c0-5.369-5.383-9.738-12-9.738-6.616 0-12 4.369-12 9.738 0 4.814 4.269 8.846 10.019 9.587.39.085.922.26 1.057.595.122.302.08.774.039 1.08l-.164 1.026c-.05.308-.242 1.205 1.056.657 1.297-.549 7.004-4.125 9.556-7.062 1.644-1.77 2.437-3.57 2.437-5.882z"/>
        <path fill="#FFF" d="M9.82 12.82H6.965a.53.53 0 0 1-.53-.53V7.756a.53.53 0 0 1 .53-.53h.795a.53.53 0 0 1 .53.53v3.998h1.53a.53.53 0 0 1 .53.53v.536a.53.53 0 0 1-.53.53zm2.597 0h-.795a.53.53 0 0 1-.53-.53V7.756a.53.53 0 0 1 .53-.53h.795a.53.53 0 0 1 .53.53v4.534a.53.53 0 0 1-.53.53zm5.795 0h-2.12a.53.53 0 0 1-.53-.53V7.756a.53.53 0 0 1 .53-.53h2.12a.53.53 0 0 1 .53.53v.536a.53.53 0 0 1-.53.53h-1.325v.932h1.325a.53.53 0 0 1 .53.53v.536a.53.53 0 0 1-.53.53h-1.325v.932h1.325a.53.53 0 0 1 .53.53v.536a.53.53 0 0 1-.53.53zm-3.486 0h-.795a.53.53 0 0 1-.53-.53V9.664l-1.32 2.973a.53.53 0 0 1-.486.313h-.037a.53.53 0 0 1-.485-.333l-1.28-2.912v2.585a.53.53 0 0 1-.53.53h-.795a.53.53 0 0 1-.53-.53V7.756a.53.53 0 0 1 .53-.53h1.06a.53.53 0 0 1 .485.313l1.552 3.523 1.552-3.523a.53.53 0 0 1 .485-.313h1.06a.53.53 0 0 1 .53.53v4.534a.53.53 0 0 1-.53.53z"/>
      </svg>`;

    case 'imessage':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="${size}" height="${size}" style="vertical-align:middle;flex-shrink:0;display:inline-block;">
        <rect width="256" height="256" rx="56" fill="#34C759"/>
        <path fill="#FFF" d="M128 48c-48.6 0-88 34.6-88 77.3 0 25.1 13.8 47.4 35.3 61.9-2.6 13.2-11.4 30.7-11.9 31.7-.8 1.6-.3 3.6 1.1 4.7 1 0.7 2.1 1.1 3.3 1.1 0.6 0 1.3-0.1 1.9-0.4 18.2-8.3 35.8-19.1 40.5-22.4 5.7 1.3 11.7 2 17.8 2 48.6 0 88-34.6 88-77.3S176.6 48 128 48z"/>
      </svg>`;

    case 'google':
      return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" style="vertical-align:middle;flex-shrink:0;display:inline-block;">
        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335"/>
      </svg>`;

    default:
      return '';
  }
}

/* ── Firebase Cloud Messaging (FCM) Client Hub ──────────────────────────── */
let fcmClientConfig = null;
let currentFCMToken = localStorage.getItem('ami_fcm_token') || null;
let fcmStatus = { configured: false, hasActiveDevice: false, deviceCount: 0 };

async function initFCMClient() {
  try {
    fcmClientConfig = await api('GET', '/api/notifications/config');
    await refreshNotificationStatus();

    // Register Service Worker jika didukung
    if ('serviceWorker' in navigator) {
      try {
        await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      } catch (swErr) {
        console.warn('[FCM] SW registration warning:', swErr);
      }
    }

    // Inisialisasi Firebase Web SDK jika configured
    if (fcmClientConfig && fcmClientConfig.configured && typeof firebase !== 'undefined') {
      if (!firebase.apps.length && fcmClientConfig.projectId) {
        firebase.initializeApp({
          apiKey: fcmClientConfig.apiKey,
          authDomain: fcmClientConfig.authDomain,
          projectId: fcmClientConfig.projectId,
          storageBucket: fcmClientConfig.storageBucket,
          messagingSenderId: fcmClientConfig.messagingSenderId,
          appId: fcmClientConfig.appId
        });
      }

      if (firebase.messaging && firebase.messaging.isSupported()) {
        const messaging = firebase.messaging();
        // Listener saat browser/tab aktif di depan
        messaging.onMessage((payload) => {
          const title = payload.notification?.title || payload.data?.title || 'AMI AI Assistant';
          const body = payload.notification?.body || payload.data?.body || 'Pesan baru diterima.';
          toast(`🔔 ${title}: ${body}`, 'info');
        });
      }
    }
  } catch (err) {
    console.warn('[FCM] Init client warning:', err.message);
  }
}

async function refreshNotificationStatus() {
  try {
    fcmStatus = await api('GET', '/api/notifications/status');
    const btn = document.getElementById('btn-notif-topbar');
    if (btn) {
      if (fcmStatus.hasActiveDevice) {
        btn.classList.add('has-active-device');
      } else {
        btn.classList.remove('has-active-device');
      }
    }
    return fcmStatus;
  } catch (err) {
    return { configured: false, hasActiveDevice: false, deviceCount: 0 };
  }
}

async function enableFCMNotificationOnThisDevice() {
  if (!('Notification' in window)) {
    toast('Browser Anda tidak mendukung Web Push Notifications.', 'error');
    return false;
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    toast('Izin notifikasi ditolak oleh browser. Buka setelan browser untuk mengizinkan.', 'error');
    return false;
  }

  if (!fcmClientConfig || !fcmClientConfig.configured) {
    toast('Firebase Cloud Messaging belum dikonfigurasi di file .env server.', 'error');
    return false;
  }

  try {
    const swReg = await navigator.serviceWorker.ready;
    const messaging = firebase.messaging();
    const token = await messaging.getToken({
      vapidKey: fcmClientConfig.vapidKey || undefined,
      serviceWorkerRegistration: swReg
    });

    if (!token) {
      toast('Gagal mendapatkan FCM Token dari Firebase.', 'error');
      return false;
    }

    currentFCMToken = token;
    localStorage.setItem('ami_fcm_token', token);

    await api('POST', '/api/notifications/fcm-token', {
      token,
      deviceInfo: `${navigator.platform || 'Device'} - ${navigator.userAgent.slice(0, 45)}`
    });

    await refreshNotificationStatus();
    toast('🎉 Notifikasi FCM berhasil diaktifkan untuk perangkat ini!', 'success');
    return true;
  } catch (err) {
    toast('Gagal mendaftarkan token: ' + err.message, 'error');
    return false;
  }
}

async function disableFCMNotificationOnThisDevice() {
  const token = localStorage.getItem('ami_fcm_token');
  if (token) {
    try {
      await api('DELETE', '/api/notifications/fcm-token', { token });
      localStorage.removeItem('ami_fcm_token');
      currentFCMToken = null;
    } catch (e) { }
  }
  await refreshNotificationStatus();
  toast('Notifikasi untuk perangkat ini telah dinonaktifkan.', 'info');
}

async function testFCMNotification() {
  try {
    const res = await api('POST', '/api/notifications/test');
    toast(res.message || 'Notifikasi tes berhasil dikirim!', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function cleanAlertText(text) {
  if (!text) return '';
  return String(text)
    .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/gu, '')
    .trim();
}

function checkAlertIsNew(alertKey, currentTriggered, currentMsg) {
  try {
    const raw = localStorage.getItem('ami_alert_history');
    const history = raw ? JSON.parse(raw) : {};
    const prev = history[alertKey];
    if (!currentTriggered) return false;
    if (!prev || !prev.isTriggered || prev.message !== currentMsg) {
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}

function buildCleanAlertCard(item, alertPrefs, hasAccess, toggleClass) {
  const isTriggered = Boolean(item.evalData?.isTriggered);
  const isEnabled = alertPrefs[item.key] !== false;
  const rawMsg = item.evalData?.message || '';
  const isNew = checkAlertIsNew(item.key, isTriggered, rawMsg);

  const statusTag = isTriggered
    ? `<span class="status-tag status-danger">Perlu Tindakan</span>`
    : `<span class="status-tag status-normal">Normal</span>`;
  const newTag = isNew
    ? `<span class="status-tag status-new">Baru</span>`
    : '';

  const cleanTitle = cleanAlertText(item.title);
  const cleanDesc = cleanAlertText(item.desc);
  const cleanMsg = cleanAlertText(rawMsg);
  const cleanMeta = cleanAlertText(item.formula);

  return `
    <div class="alert-item-card ${isTriggered ? 'is-triggered' : ''}">
      <div style="flex: 1;">
        <div class="alert-item-header">
          <span class="alert-title-text">${esc(cleanTitle)}</span>
          <div style="display: flex; align-items: center; gap: 6px;">
            ${newTag}
            ${statusTag}
          </div>
        </div>
        <div class="alert-item-desc">${esc(cleanDesc)}</div>
        ${cleanMsg ? `
          <div class="alert-item-message ${isTriggered ? 'is-danger' : 'is-normal'}">
            ${esc(cleanMsg)}
          </div>
        ` : ''}
        ${cleanMeta ? `<div class="alert-item-meta">${esc(cleanMeta)}</div>` : ''}
      </div>
      <div>
        ${hasAccess ? `
          <label class="switch-toggle" title="Aktifkan atau nonaktifkan notifikasi ini">
            <input type="checkbox" class="${toggleClass}" data-alert-key="${item.key}" ${isEnabled ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        ` : `
          <span class="status-tag status-locked">Terkunci</span>
        `}
      </div>
    </div>
  `;
}

function refreshActualNotificationBadge() {
  Promise.all([
    api('GET', '/api/finance-alerts/status').catch(() => null),
    api('GET', '/api/hris-alerts/status').catch(() => null),
    api('GET', '/api/crm-alerts/status').catch(() => null),
    api('GET', '/api/pm-alerts/status').catch(() => null),
    api('GET', '/api/market-intel/status').catch(() => null)
  ]).then(results => {
    let triggeredCount = 0;
    results.forEach(res => {
      const alertsObj = res?.alerts || res?.evaluation || res?.status || null;
      if (alertsObj && typeof alertsObj === 'object') {
        Object.values(alertsObj).forEach(entry => {
          if (entry && entry.isTriggered) triggeredCount++;
        });
      }
    });
    const topbarBadge = document.getElementById('notif-topbar-count');
    if (topbarBadge) {
      if (triggeredCount > 0) {
        topbarBadge.textContent = String(triggeredCount);
        topbarBadge.style.display = 'flex';
      } else {
        topbarBadge.textContent = '0';
        topbarBadge.style.display = 'none';
      }
    }
  }).catch(() => {});
}

function syncAlertSnapshots(allEvaluatedItems) {
  try {
    const raw = localStorage.getItem('ami_alert_history');
    const history = raw ? JSON.parse(raw) : {};
    let totalTriggered = 0;

    allEvaluatedItems.forEach(it => {
      const isTrig = Boolean(it.evalData?.isTriggered);
      if (isTrig) totalTriggered++;
      history[it.key] = {
        isTriggered: isTrig,
        message: it.evalData?.message || '',
        updatedAt: Date.now()
      };
    });

    localStorage.setItem('ami_alert_history', JSON.stringify(history));

    const topbarBadge = document.getElementById('notif-topbar-count');
    if (topbarBadge) {
      if (totalTriggered > 0) {
        topbarBadge.innerText = String(totalTriggered);
        topbarBadge.style.display = 'flex';
      } else {
        topbarBadge.style.display = 'none';
      }
    }
  } catch (e) { }
}

async function openNotificationModal(initialMainTab = 'alerts') {
  document.querySelector('.modal-overlay')?.remove();

  const isSupported = 'Notification' in window;
  const currentPerm = isSupported ? Notification.permission : 'unsupported';
  const isServerConfigured = fcmClientConfig && fcmClientConfig.configured;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" style="max-width: 680px; width: 95%;">
      <div class="modal-header">
        <div>
          <div class="modal-title" style="display:flex;align-items:center;gap:8px;">
            <span>Pusat Notifikasi &amp; Alert</span>
            <span class="channels-count-badge" style="background:#fef2f2;color:#dc2626;border-color:#fecaca;">20 AKTIF</span>
          </div>
          <div style="font-size: 12px; color: var(--t3); margin-top: 2px;">
            Tindak lanjuti peringatan sub-agent atau atur konfigurasi monitoring operasional.
          </div>
        </div>
        <button class="btn btn-ghost btn-icon" id="modal-notif-close">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>

      <!-- 2 Main Separated Tabs -->
      <div class="notif-main-tabs" style="display:flex; gap:20px; border-bottom:1px solid var(--border); padding:0 20px; background:var(--surface-2);">
        <button type="button" class="notif-main-tab-btn active" id="btn-main-notif-alerts" style="padding:10px 0; border:none; background:none; font-size:12px; font-weight:600; color:var(--accent); border-bottom:2px solid var(--accent); cursor:pointer;">
          Alert Aktif (20)
        </button>
        <button type="button" class="notif-main-tab-btn" id="btn-main-notif-rules" style="padding:10px 0; border:none; background:none; font-size:12px; font-weight:500; color:var(--t3); border-bottom:2px solid transparent; cursor:pointer;">
          Aturan Monitoring &amp; Web Push
        </button>
      </div>

      <div class="modal-body" style="padding-top: 14px; max-height: 78vh; overflow-y: auto;">
        
        <!-- MAIN TAB 1: ALERT AKTIF (Cards with Actionable CTA) -->
        <div id="panel-main-notif-alerts" style="display:block;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; flex-wrap: wrap; gap: 8px;">
            <div style="display: flex; gap: 4px; background: var(--surface-2); padding: 3px; border-radius: var(--r8); border: 1px solid var(--border); overflow-x: auto; max-width: 100%;">
              <button type="button" class="btn-notif-suite active" id="tab-notif-finance">
                Finance <span class="tab-badge" id="tab-badge-fin">5</span>
              </button>
              <button type="button" class="btn-notif-suite" id="tab-notif-hris">
                HRIS <span class="tab-badge" id="tab-badge-hr">6</span>
              </button>
              <button type="button" class="btn-notif-suite" id="tab-notif-crm">
                CRM <span class="tab-badge" id="tab-badge-crm">4</span>
              </button>
              <button type="button" class="btn-notif-suite" id="tab-notif-pm">
                Project Manager <span class="tab-badge" id="tab-badge-pm">5</span>
              </button>
              <button type="button" class="btn-notif-suite" id="tab-notif-market">
                Market Intel <span class="tab-badge" id="tab-badge-market">9</span>
              </button>
            </div>
            <div>
              <button class="btn btn-secondary btn-sm" id="btn-run-finance-check" style="font-size: 11px; padding: 5px 12px;">
                Periksa Status
              </button>
              <button class="btn btn-secondary btn-sm" id="btn-run-hris-check" style="font-size: 11px; padding: 5px 12px; display: none;">
                Periksa Status
              </button>
              <button class="btn btn-secondary btn-sm" id="btn-run-crm-check" style="font-size: 11px; padding: 5px 12px; display: none;">
                Periksa Status
              </button>
              <button class="btn btn-secondary btn-sm" id="btn-run-pm-check" style="font-size: 11px; padding: 5px 12px; display: none;">
                Periksa Status
              </button>
              <button class="btn btn-secondary btn-sm" id="btn-run-market-check" style="font-size: 11px; padding: 5px 12px; display: none;">
                Periksa Status
              </button>
            </div>
          </div>

          <!-- Section Finance Alerts -->
          <div id="section-alerts-finance">
            <div style="font-size: 11px; color: var(--t3); margin-bottom: 8px;">
              Pemantauan arus kas, piutang, hutang jatuh tempo, anomali pengeluaran, dan realisasi anggaran.
            </div>
            <div id="finance-alerts-container" style="display: flex; flex-direction: column; gap: 8px;">
              <div style="text-align: center; color: var(--t3); font-size: 12px; padding: 16px 0;">
                Memuat status indikator keuangan...
              </div>
            </div>
          </div>

          <!-- Section HRIS Alerts -->
          <div id="section-alerts-hris" style="display: none;">
            <div style="font-size: 11px; color: var(--t3); margin-bottom: 8px;">
              Pemantauan rekap presensi, anomali keterlambatan, pengajuan cuti, masa kontrak PKWT, dan evaluasi karyawan.
            </div>
            <div id="hris-alerts-container" style="display: flex; flex-direction: column; gap: 8px;">
              <div style="text-align: center; color: var(--t3); font-size: 12px; padding: 16px 0;">
                Memuat status indikator HRIS...
              </div>
            </div>
          </div>

          <!-- Section CRM Alerts -->
          <div id="section-alerts-crm" style="display: none;">
            <div style="font-size: 11px; color: var(--t3); margin-bottom: 8px;">
              Pemantauan pelanggan tidak aktif, laporan pipeline mingguan, faktur tertunggak, dan tren penjualan.
            </div>
            <div id="crm-alerts-container" style="display: flex; flex-direction: column; gap: 8px;">
              <div style="text-align: center; color: var(--t3); font-size: 12px; padding: 16px 0;">
                Memuat status indikator CRM & penjualan...
              </div>
            </div>
          </div>

          <!-- Section Project Manager Alerts -->
          <div id="section-alerts-pm" style="display: none;">
            <div style="font-size: 11px; color: var(--t3); margin-bottom: 8px;">
              Pemantauan status proyek berjalan, progress board, pembagian beban kerja, proyek stagnan, dan batas waktu deadline.
            </div>
            <div id="pm-alerts-container" style="display: flex; flex-direction: column; gap: 8px;">
              <div style="text-align: center; color: var(--t3); font-size: 12px; padding: 16px 0;">
                Memuat status indikator Project Management...
              </div>
            </div>
          </div>

          <!-- Section Market Intelligence Alerts -->
          <div id="section-alerts-market" style="display: none;">
            <div style="font-size: 11px; color: var(--t3); margin-bottom: 8px;">
              Pemantauan komparatif emiten teknologi IDX, indikator makroekonomi (kurs & inflasi), peluang tender LPSE, harga kompetitor, kepatuhan UMK, dan standar gaji industri.
            </div>
            <div id="market-alerts-container" style="display: flex; flex-direction: column; gap: 8px;">
              <div style="text-align: center; color: var(--t3); font-size: 12px; padding: 16px 0;">
                Memuat status indikator Market Intelligence...
              </div>
            </div>
          </div>
        </div>

        <!-- MAIN TAB 2: ATURAN MONITORING & WEB PUSH -->
        <div id="panel-main-notif-rules" style="display:none; flex-direction:column; gap:14px;">
          <!-- Status Koneksi Notifikasi Browser -->
          <div style="background: var(--surface-1); border: 1px solid var(--border); border-radius: var(--r8); padding: 12px 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <span style="font-size: 12.5px; color: var(--t2);">Koneksi Push Server</span>
              <span class="status-tag ${isServerConfigured ? 'status-normal' : 'status-locked'}">
                ${isServerConfigured ? 'Terkoneksi' : 'Belum Dikonfigurasi'}
              </span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <span style="font-size: 12.5px; color: var(--t2);">Izin Browser</span>
              <span class="status-tag ${currentPerm === 'granted' ? 'status-normal' : (currentPerm === 'denied' ? 'status-danger' : 'status-locked')}">
                ${currentPerm === 'granted' ? 'Diizinkan' : (currentPerm === 'denied' ? 'Ditolak' : 'Belum Ditentukan')}
              </span>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
              <span style="font-size: 12.5px; color: var(--t2);">Perangkat Terhubung</span>
              <span style="font-size: 12.5px; font-weight: 600; color: var(--t1);">${fcmStatus.deviceCount || 0} perangkat aktif</span>
            </div>

            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button class="btn btn-primary btn-sm" id="btn-activate-notif" style="flex: 1;">
                Aktifkan Notifikasi Web
              </button>
              <button class="btn btn-secondary btn-sm" id="btn-test-notif" ${!fcmStatus.hasActiveDevice ? 'disabled' : ''}>
                Tes Koneksi
              </button>
              <button class="btn btn-ghost btn-sm text-danger" id="btn-disable-notif" ${!fcmStatus.hasActiveDevice ? 'disabled' : ''}>
                Putus
              </button>
            </div>
          </div>

          <div style="font-size:12px; font-weight:600; color:var(--t1); margin-top:4px;">
            Aturan Pemantauan Otomatis (Threshold Rules)
          </div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            <div style="padding:10px 12px; border:1px solid var(--border); border-radius:6px; background:var(--surface); display:flex; justify-content:space-between; align-items:center;">
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--t1);">Anomali Keterlambatan Karyawan (HRIS)</div>
                <div style="font-size:11px; color:var(--t3);">Picu alert otomatis jika keterlambatan &gt;3x dalam 1 bulan kerja.</div>
              </div>
              <input type="checkbox" checked onchange="toast('Aturan batas HRIS diperbarui', 'info')" style="accent-color:var(--accent);" />
            </div>
            <div style="padding:10px 12px; border:1px solid var(--border); border-radius:6px; background:var(--surface); display:flex; justify-content:space-between; align-items:center;">
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--t1);">Ambang Batas Minimum Kas (Finance)</div>
                <div style="font-size:11px; color:var(--t3);">Peringatkan jika saldo kas berada di bawah total beban bulanan.</div>
              </div>
              <input type="checkbox" checked onchange="toast('Aturan batas Finance diperbarui', 'info')" style="accent-color:var(--accent);" />
            </div>
            <div style="padding:10px 12px; border:1px solid var(--border); border-radius:6px; background:var(--surface); display:flex; justify-content:space-between; align-items:center;">
              <div>
                <div style="font-size:12px; font-weight:600; color:var(--t1);">Stagnasi Pipeline Deals (CRM)</div>
                <div style="font-size:11px; color:var(--t3);">Picu alert untuk prospek enterprise tanpa progres selama &gt;7 hari.</div>
              </div>
              <input type="checkbox" checked onchange="toast('Aturan batas CRM diperbarui', 'info')" style="accent-color:var(--accent);" />
            </div>
          </div>
        </div>

      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector('#modal-notif-close').onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  // Main 2 Tabs switching logic
  const btnMainAlerts = overlay.querySelector('#btn-main-notif-alerts');
  const btnMainRules = overlay.querySelector('#btn-main-notif-rules');
  const panelMainAlerts = overlay.querySelector('#panel-main-notif-alerts');
  const panelMainRules = overlay.querySelector('#panel-main-notif-rules');

  const setMainTab = (tab) => {
    if (tab === 'rules') {
      btnMainRules.style.color = 'var(--accent)';
      btnMainRules.style.borderBottomColor = 'var(--accent)';
      btnMainRules.style.fontWeight = '600';
      btnMainAlerts.style.color = 'var(--t3)';
      btnMainAlerts.style.borderBottomColor = 'transparent';
      btnMainAlerts.style.fontWeight = '500';
      panelMainAlerts.style.display = 'none';
      panelMainRules.style.display = 'flex';
    } else {
      btnMainAlerts.style.color = 'var(--accent)';
      btnMainAlerts.style.borderBottomColor = 'var(--accent)';
      btnMainAlerts.style.fontWeight = '600';
      btnMainRules.style.color = 'var(--t3)';
      btnMainRules.style.borderBottomColor = 'transparent';
      btnMainRules.style.fontWeight = '500';
      panelMainAlerts.style.display = 'block';
      panelMainRules.style.display = 'none';
    }
  };

  btnMainAlerts.onclick = () => setMainTab('alerts');
  btnMainRules.onclick = () => setMainTab('rules');
  setMainTab(initialMainTab);

  // Tab switcher
  const tabFin = overlay.querySelector('#tab-notif-finance');
  const tabHr = overlay.querySelector('#tab-notif-hris');
  const tabCrm = overlay.querySelector('#tab-notif-crm');
  const tabPm = overlay.querySelector('#tab-notif-pm');
  const tabMarket = overlay.querySelector('#tab-notif-market');
  const secFin = overlay.querySelector('#section-alerts-finance');
  const secHr = overlay.querySelector('#section-alerts-hris');
  const secCrm = overlay.querySelector('#section-alerts-crm');
  const secPm = overlay.querySelector('#section-alerts-pm');
  const secMarket = overlay.querySelector('#section-alerts-market');
  const btnFinCheck = overlay.querySelector('#btn-run-finance-check');
  const btnHrCheck = overlay.querySelector('#btn-run-hris-check');
  const btnCrmCheck = overlay.querySelector('#btn-run-crm-check');
  const btnPmCheck = overlay.querySelector('#btn-run-pm-check');
  const btnMarketCheck = overlay.querySelector('#btn-run-market-check');

  function setSuiteTab(activeTab) {
    [tabFin, tabHr, tabCrm, tabPm, tabMarket].forEach(t => t.classList.remove('active'));
    [secFin, secHr, secCrm, secPm, secMarket].forEach(s => s.style.display = 'none');
    [btnFinCheck, btnHrCheck, btnCrmCheck, btnPmCheck, btnMarketCheck].forEach(b => b.style.display = 'none');

    if (activeTab === 'fin') {
      tabFin.classList.add('active');
      secFin.style.display = 'block';
      btnFinCheck.style.display = 'inline-flex';
    } else if (activeTab === 'hr') {
      tabHr.classList.add('active');
      secHr.style.display = 'block';
      btnHrCheck.style.display = 'inline-flex';
    } else if (activeTab === 'crm') {
      tabCrm.classList.add('active');
      secCrm.style.display = 'block';
      btnCrmCheck.style.display = 'inline-flex';
    } else if (activeTab === 'pm') {
      tabPm.classList.add('active');
      secPm.style.display = 'block';
      btnPmCheck.style.display = 'inline-flex';
    } else if (activeTab === 'market') {
      tabMarket.classList.add('active');
      secMarket.style.display = 'block';
      btnMarketCheck.style.display = 'inline-flex';
    }
  }

  tabFin.onclick = () => setSuiteTab('fin');
  tabHr.onclick = () => setSuiteTab('hr');
  tabCrm.onclick = () => setSuiteTab('crm');
  tabPm.onclick = () => setSuiteTab('pm');
  tabMarket.onclick = () => setSuiteTab('market');

  overlay.querySelector('#btn-activate-notif').onclick = async () => {
    const ok = await enableFCMNotificationOnThisDevice();
    if (ok) openNotificationModal();
  };

  overlay.querySelector('#btn-test-notif').onclick = async () => {
    await testFCMNotification();
  };

  overlay.querySelector('#btn-disable-notif').onclick = async () => {
    await disableFCMNotificationOnThisDevice();
    openNotificationModal();
  };

  const allItemsCollected = [];

  // 1. Load Status Alert Finance
  const finContainer = overlay.querySelector('#finance-alerts-container');
  try {
    const [statusData, prefData] = await Promise.all([
      api('GET', '/api/finance-alerts/status'),
      api('GET', '/api/finance-alerts/preferences')
    ]);

    const { alerts } = statusData;
    const userPrefs = prefData.preferences || {};
    const alertPrefs = userPrefs.alerts || {};
    const hasAccess = prefData.hasAccess;

    const alertItems = [
      {
        key: 'cashflow_alert',
        title: 'Arus Kas (Cash Flow Threshold)',
        desc: 'Notifikasi otomatis saat Saldo Kas berada di bawah batas kas minimum operasional.',
        evalData: alerts.cashflow_alert,
        formula: 'Batas Minimum: Total Pengeluaran Bulanan'
      },
      {
        key: 'ar_overdue',
        title: 'Piutang (AR) Jatuh Tempo',
        desc: 'Pemberitahuan batas akhir pembayaran piutang penjualan yang mendekati atau telah melewati jatuh tempo.',
        evalData: alerts.ar_overdue,
        formula: 'Cakupan: Faktur Penjualan Belum Lunas'
      },
      {
        key: 'spending_anomaly',
        title: 'Pengeluaran Anomali / Tidak Biasa',
        desc: 'Peringatan lonjakan transaksi pengeluaran yang melampaui pola normal.',
        evalData: alerts.spending_anomaly,
        formula: 'Batas Ambang: Pengeluaran > 2x Rata-rata Normal'
      },
      {
        key: 'ap_overdue',
        title: 'Hutang (AP) Jatuh Tempo',
        desc: 'Rekapitulasi tagihan pembelian dari vendor yang mendekati batas waktu pembayaran.',
        evalData: alerts.ap_overdue,
        formula: 'Cakupan: Faktur Pembelian (Hutang Usaha)'
      },
      {
        key: 'budget_variance',
        title: 'Realisasi Anggaran vs Aktual',
        desc: 'Perbandingan antara alokasi anggaran dengan realisasi pengeluaran riil.',
        evalData: alerts.budget_variance,
        formula: 'Batas Ambang: Penyerapan Anggaran ≥ 90%'
      }
    ];

    allItemsCollected.push(...alertItems);
    const triggeredFin = alertItems.filter(i => i.evalData?.isTriggered).length;
    const tabBadgeFin = overlay.querySelector('#tab-badge-fin');
    if (tabBadgeFin) {
      if (triggeredFin > 0) {
        tabBadgeFin.className = 'tab-badge has-alerts';
        tabBadgeFin.innerText = `${triggeredFin} alert`;
      } else {
        tabBadgeFin.className = 'tab-badge';
        tabBadgeFin.innerText = '5';
      }
    }

    finContainer.innerHTML = alertItems.map(item =>
      buildCleanAlertCard(item, alertPrefs, hasAccess, 'toggle-alert-pref')
    ).join('');

    finContainer.querySelectorAll('.toggle-alert-pref').forEach(toggle => {
      toggle.onchange = async (e) => {
        const key = e.target.dataset.alertKey;
        const checked = e.target.checked;
        alertPrefs[key] = checked;
        userPrefs.alerts = alertPrefs;

        try {
          await api('PUT', '/api/finance-alerts/preferences', { preferences: userPrefs });
          toast(`Preferensi Finance untuk ${key} berhasil diperbarui.`, 'success');
        } catch (err) {
          toast(err.message, 'error');
          e.target.checked = !checked;
        }
      };
    });

  } catch (err) {
    finContainer.innerHTML = `<div style="color:var(--danger);font-size:12px;padding:12px 0;">Gagal memuat status keuangan: ${esc(err.message)}</div>`;
  }

  // 2. Load Status 6 Alert HRIS & Preferences dari Backend
  const hrContainer = overlay.querySelector('#hris-alerts-container');
  try {
    const [hrStatusData, hrPrefData] = await Promise.all([
      api('GET', '/api/hris-alerts/status'),
      api('GET', '/api/hris-alerts/preferences')
    ]);

    const hrAlerts = hrStatusData.alerts || {};
    const hrUserPrefs = hrPrefData.preferences || {};
    const hrAlertPrefs = hrUserPrefs.alerts || {};
    const hasHrAccess = hrPrefData.hasAccess;

    const hrItems = [
      {
        key: 'leave_balance',
        title: 'Rekapitulasi Sisa Cuti Karyawan',
        desc: 'Pemantauan sisa hak cuti tahunan yang dimiliki setiap karyawan secara real-time.',
        evalData: hrAlerts.leave_balance,
        formula: 'Cakupan: Hak Cuti Tahunan 12 Hari - Penggunaan Cuti'
      },
      {
        key: 'payroll_reminder',
        title: 'Pengingat Jadwal Payroll',
        desc: 'Pemberitahuan bertahap untuk jadwal pemrosesan dan pembayaran gaji karyawan.',
        evalData: hrAlerts.payroll_reminder,
        formula: 'Jadwal: Cut-Off & Penggajian Karyawan'
      },
      {
        key: 'contract_expiry',
        title: 'Masa Kontrak Karyawan Mendekati Habis',
        desc: 'Pemantauan masa berlaku masa kerja atau kontrak karyawan yang akan segera berakhir.',
        evalData: hrAlerts.contract_expiry,
        formula: 'Batas Ambang: Jatuh Tempo Kontrak ≤ 30 Hari'
      },
      {
        key: 'turnover_summary',
        title: 'Turnover Karyawan (Masuk vs Keluar)',
        desc: 'Laporan komparasi jumlah karyawan baru (onboarding) dan karyawan keluar (offboarding).',
        evalData: hrAlerts.turnover_summary,
        formula: 'Metrik: Onboarding vs Offboarding (30 Hari Terakhir)'
      },
      {
        key: 'labor_cost_ratio',
        title: 'Rasio Beban Gaji terhadap Pendapatan',
        desc: 'Persentase total pengeluaran beban gaji dibandingkan dengan total pendapatan perusahaan.',
        evalData: hrAlerts.labor_cost_ratio,
        formula: 'Batas Ambang: Beban Gaji > 35% Pendapatan'
      },
      {
        key: 'attendance_status',
        title: 'Verifikasi Kehadiran Karyawan',
        desc: 'Pemantauan status kehadiran harian, ketidakhadiran, keterlambatan, atau perizinan.',
        evalData: hrAlerts.attendance_status,
        formula: 'Batas Ambang: Ketidakhadiran Harian > 10%'
      }
    ];

    allItemsCollected.push(...hrItems);
    const triggeredHr = hrItems.filter(i => i.evalData?.isTriggered).length;
    const tabBadgeHr = overlay.querySelector('#tab-badge-hr');
    if (tabBadgeHr) {
      if (triggeredHr > 0) {
        tabBadgeHr.className = 'tab-badge has-alerts';
        tabBadgeHr.innerText = `${triggeredHr} alert`;
      } else {
        tabBadgeHr.className = 'tab-badge';
        tabBadgeHr.innerText = '6';
      }
    }

    hrContainer.innerHTML = hrItems.map(item =>
      buildCleanAlertCard(item, hrAlertPrefs, hasHrAccess, 'toggle-hr-alert-pref')
    ).join('');

    hrContainer.querySelectorAll('.toggle-hr-alert-pref').forEach(toggle => {
      toggle.onchange = async (e) => {
        const key = e.target.dataset.alertKey;
        const checked = e.target.checked;
        hrAlertPrefs[key] = checked;
        hrUserPrefs.alerts = hrAlertPrefs;

        try {
          await api('PUT', '/api/hris-alerts/preferences', { preferences: hrUserPrefs });
          toast(`Preferensi HRIS untuk ${key} berhasil diperbarui.`, 'success');
        } catch (err) {
          toast(err.message, 'error');
          e.target.checked = !checked;
        }
      };
    });

  } catch (err) {
    hrContainer.innerHTML = `<div style="color:var(--danger);font-size:12px;padding:12px 0;">Gagal memuat alert HRIS: ${esc(err.message)}</div>`;
  }

  // 3. Load Status 4 Alert CRM & Preferences dari Backend
  const crmContainer = overlay.querySelector('#crm-alerts-container');
  try {
    const [crmStatusData, crmPrefData] = await Promise.all([
      api('GET', '/api/crm-alerts/status'),
      api('GET', '/api/crm-alerts/preferences')
    ]);

    const crmAlerts = crmStatusData.alerts || {};
    const crmUserPrefs = crmPrefData.preferences || {};
    const crmAlertPrefs = crmUserPrefs.alerts || {};
    const hasCrmAccess = crmPrefData.hasAccess;

    const crmItems = [
      {
        key: 'dormant_customer',
        title: 'Pelanggan Tidak Aktif (Dormant Customer)',
        desc: 'Deteksi pelanggan tanpa riwayat transaksi pembelian dalam jangka waktu tertentu.',
        evalData: crmAlerts.dormant_customer,
        formula: 'Batas Ambang: Tanpa Transaksi > 60 Hari'
      },
      {
        key: 'pipeline_status',
        title: 'Status Pipeline Penjualan',
        desc: 'Ringkasan berkala prospek aktif, pipeline penawaran, dan estimasi nilai transaksi.',
        evalData: crmAlerts.pipeline_status,
        formula: 'Jadwal: Rutin Mingguan & Monitoring Deals'
      },
      {
        key: 'invoice_overdue',
        title: 'Faktur Penjualan Mendekati / Lewat Jatuh Tempo',
        desc: 'Pemantauan status faktur penjualan yang mendekati batas waktu atau telah menunggak.',
        evalData: crmAlerts.invoice_overdue,
        formula: 'Cakupan: Tagihan Faktur Belum Lunas'
      },
      {
        key: 'sales_decline',
        title: 'Penurunan Penjualan Signifikan',
        desc: 'Peringatan penurunan drastis pada volume atau nilai penjualan produk/layanan.',
        evalData: crmAlerts.sales_decline,
        formula: 'Batas Ambang: Penurunan Nilai Penjualan > 30% MoM'
      }
    ];

    allItemsCollected.push(...crmItems);
    const triggeredCrm = crmItems.filter(i => i.evalData?.isTriggered).length;
    const tabBadgeCrm = overlay.querySelector('#tab-badge-crm');
    if (tabBadgeCrm) {
      if (triggeredCrm > 0) {
        tabBadgeCrm.className = 'tab-badge has-alerts';
        tabBadgeCrm.innerText = `${triggeredCrm} alert`;
      } else {
        tabBadgeCrm.className = 'tab-badge';
        tabBadgeCrm.innerText = '4';
      }
    }

    crmContainer.innerHTML = crmItems.map(item =>
      buildCleanAlertCard(item, crmAlertPrefs, hasCrmAccess, 'toggle-crm-alert-pref')
    ).join('');

    crmContainer.querySelectorAll('.toggle-crm-alert-pref').forEach(toggle => {
      toggle.onchange = async (e) => {
        const key = e.target.dataset.alertKey;
        const checked = e.target.checked;
        crmAlertPrefs[key] = checked;
        crmUserPrefs.alerts = crmAlertPrefs;

        try {
          await api('PUT', '/api/crm-alerts/preferences', { preferences: crmUserPrefs });
          toast(`Preferensi CRM untuk ${key} berhasil diperbarui.`, 'success');
        } catch (err) {
          toast(err.message, 'error');
          e.target.checked = !checked;
        }
      };
    });

  } catch (err) {
    crmContainer.innerHTML = `<div style="color:var(--danger);font-size:12px;padding:12px 0;">Gagal memuat alert CRM: ${esc(err.message)}</div>`;
  }

  // 4. Load Status 5 Alert Project Manager & Preferences dari Backend
  const pmContainer = overlay.querySelector('#pm-alerts-container');
  try {
    const [pmStatusData, pmPrefData] = await Promise.all([
      api('GET', '/api/pm-alerts/status'),
      api('GET', '/api/pm-alerts/preferences')
    ]);

    const pmAlerts = pmStatusData.alerts || {};
    const pmUserPrefs = pmPrefData.preferences || {};
    const pmAlertPrefs = pmUserPrefs.alerts || {};
    const hasPmAccess = pmPrefData.hasAccess;

    const pmItems = [
      {
        key: 'active_project_status',
        title: 'Status Proyek Aktif',
        desc: 'Pemantauan kesehatan dan status kemajuan seluruh proyek berjalan.',
        evalData: pmAlerts.active_project_status,
        formula: 'Cakupan: On Track, At Risk, atau Overdue'
      },
      {
        key: 'progress_board',
        title: 'Papan Kemajuan Task Proyek',
        desc: 'Ringkasan pengerjaan task dan tingkat penyelesaian pada setiap proyek aktif.',
        evalData: pmAlerts.progress_board,
        formula: 'Metrik: Task Selesai vs Tertunda & Persentase Selesai'
      },
      {
        key: 'workload_distribution',
        title: 'Distribusi Beban Kerja Tim',
        desc: 'Pemeriksaan distribusi alokasi pekerjaan untuk mendeteksi beban berlebih (overloaded).',
        evalData: pmAlerts.workload_distribution,
        formula: 'Batas Ambang: Anggota Tim dengan > 5 Task Aktif'
      },
      {
        key: 'stagnant_project',
        title: 'Proyek Tanpa Aktivitas (Stagnan)',
        desc: 'Notifikasi jika tidak ada pembaruan task atau aktivitas dalam rentang waktu tertentu.',
        evalData: pmAlerts.stagnant_project,
        formula: 'Batas Ambang: Tanpa Aktivitas Task > 7 Hari'
      },
      {
        key: 'deadline_alert',
        title: 'Tenggat Waktu Proyek (Deadline)',
        desc: 'Pemberitahuan bertahap sebelum tanggal target rilis proyek berakhir.',
        evalData: pmAlerts.deadline_alert,
        formula: 'Jadwal: H-7, H-3, dan H-1 Tanggal Rilis'
      }
    ];

    allItemsCollected.push(...pmItems);
    const triggeredPm = pmItems.filter(i => i.evalData?.isTriggered).length;
    const tabBadgePm = overlay.querySelector('#tab-badge-pm');
    if (tabBadgePm) {
      if (triggeredPm > 0) {
        tabBadgePm.className = 'tab-badge has-alerts';
        tabBadgePm.innerText = `${triggeredPm} alert`;
      } else {
        tabBadgePm.className = 'tab-badge';
        tabBadgePm.innerText = '5';
      }
    }

    pmContainer.innerHTML = pmItems.map(item =>
      buildCleanAlertCard(item, pmAlertPrefs, hasPmAccess, 'toggle-pm-alert-pref')
    ).join('');

    pmContainer.querySelectorAll('.toggle-pm-alert-pref').forEach(toggle => {
      toggle.onchange = async (e) => {
        const key = e.target.dataset.alertKey;
        const checked = e.target.checked;
        pmAlertPrefs[key] = checked;
        pmUserPrefs.alerts = pmAlertPrefs;

        try {
          await api('PUT', '/api/pm-alerts/preferences', { preferences: pmUserPrefs });
          toast(`Preferensi PM untuk ${key} berhasil diperbarui.`, 'success');
        } catch (err) {
          toast(err.message, 'error');
          e.target.checked = !checked;
        }
      };
    });

  } catch (err) {
    pmContainer.innerHTML = `<div style="color:var(--danger);font-size:12px;padding:12px 0;">Gagal memuat alert PM: ${esc(err.message)}</div>`;
  }

  // 5. Load Status 9 Alert Market Intelligence & Preferences dari Backend
  const marketContainer = overlay.querySelector('#market-alerts-container');
  try {
    const [marketStatusData, marketPrefData] = await Promise.all([
      api('GET', '/api/market-intel/status'),
      api('GET', '/api/market-intel/preferences')
    ]);

    const marketAlerts = marketStatusData.alerts || {};
    const marketUserPrefs = marketPrefData.preferences || {};
    const marketAlertPrefs = marketUserPrefs.alerts || {};
    const hasMarketAccess = marketPrefData.hasAccess;

    const marketItems = [
      {
        key: 'peer_margin_gap',
        title: 'Disparitas Profit Margin vs Emiten IDX',
        desc: 'Komparasi Net Profit Margin internal terhadap rata-rata median emiten teknologi terbuka di IDX.',
        evalData: marketAlerts.peer_margin_gap,
        formula: 'Batas Ambang: Margin Internal < (Median IDX - 4.0%)'
      },
      {
        key: 'peer_labor_cost_gap',
        title: 'Rasio Beban Gaji vs Standar Industri IDX',
        desc: 'Evaluasi proporsi pengeluaran payroll terhadap omzet dibandingkan dengan emiten sejenis di bursa.',
        evalData: marketAlerts.peer_labor_cost_gap,
        formula: 'Batas Ambang: Labor Cost Ratio Internal > (Median IDX + 7.0%)'
      },
      {
        key: 'peer_dso_gap',
        title: 'Siklus Piutang (DSO) vs Benchmark IDX',
        desc: 'Pemantauan rata-rata kecepatan penagihan dan pencairan piutang penjualan dibanding emiten teknologi.',
        evalData: marketAlerts.peer_dso_gap,
        formula: 'Batas Ambang: DSO Internal > (Median IDX + 20 Hari)'
      },
      {
        key: 'fx_exposure',
        title: 'Risiko Fluktuasi Kurs Valas terhadap Biaya Cloud',
        desc: 'Simulasi dampak kenaikan nilai tukar USD/IDR JISDOR terhadap beban tagihan server cloud & lisensi SaaS.',
        evalData: marketAlerts.fx_exposure,
        formula: 'Batas Ambang: Kenaikan Kurs JISDOR > 3.0% vs Anggaran'
      },
      {
        key: 'macro_inflation',
        title: 'Tekanan Inflasi & Suku Bunga Acuan (BPS & BI)',
        desc: 'Pemantauan laju inflasi tahunan BPS dan suku bunga kredit BI-Rate untuk memitigasi risiko biaya pengadaan.',
        evalData: marketAlerts.macro_inflation,
        formula: 'Batas Ambang: Inflasi YoY > 4.0% atau BI-Rate ≥ 6.5%'
      },
      {
        key: 'tender_opportunity',
        title: 'Peluang Tender Pengadaan Pemerintah (LPSE)',
        desc: 'Pendeteksian otomatis lelang paket proyek IT aktif di LPSE/INAPROC yang cocok dengan kapabilitas & klien CRM.',
        evalData: marketAlerts.tender_opportunity,
        formula: 'Cakupan: Tender Terbuka Sektor Software & Konsultansi IT'
      },
      {
        key: 'competitor_pricing',
        title: 'Disparitas Harga Produk vs Kompetitor Pasar',
        desc: 'Pemantauan perbedaan harga paket layanan internal terhadap katalog harga penawaran kompetitor pasar B2B.',
        evalData: marketAlerts.competitor_pricing,
        formula: 'Batas Ambang: Selisih Harga Internal vs Kompetitor > 20%'
      },
      {
        key: 'umk_compliance',
        title: 'Kepatuhan Regulasi Upah Minimum (UMK Kemenaker)',
        desc: 'Pemeriksaan kepatuhan hukum penggajian karyawan terhadap ketentuan UMK resmi SK Gubernur wilayah penempatan.',
        evalData: marketAlerts.umk_compliance,
        formula: 'Kepatuhan: Gaji Pokok Karyawan ≥ UMK Wilayah Terkait'
      },
      {
        key: 'salary_retention_risk',
        title: 'Risiko Retensi Talenta vs Standar Gaji Industri',
        desc: 'Identifikasi karyawan berposisi kunci yang kompensasinya berada di bawah persentil 25 (P25) pasar.',
        evalData: marketAlerts.salary_retention_risk,
        formula: 'Batas Bawah: Kompensasi Peran Inti < Standar P25 Pasar'
      }
    ];

    allItemsCollected.push(...marketItems);
    const triggeredMarket = marketItems.filter(i => i.evalData?.isTriggered).length;
    const tabBadgeMarket = overlay.querySelector('#tab-badge-market');
    if (tabBadgeMarket) {
      if (triggeredMarket > 0) {
        tabBadgeMarket.className = 'tab-badge has-alerts';
        tabBadgeMarket.innerText = `${triggeredMarket} alert`;
      } else {
        tabBadgeMarket.className = 'tab-badge';
        tabBadgeMarket.innerText = '9';
      }
    }

    marketContainer.innerHTML = marketItems.map(item =>
      buildCleanAlertCard(item, marketAlertPrefs, hasMarketAccess, 'toggle-market-alert-pref')
    ).join('');

    marketContainer.querySelectorAll('.toggle-market-alert-pref').forEach(toggle => {
      toggle.onchange = async (e) => {
        const key = e.target.dataset.alertKey;
        const checked = e.target.checked;
        marketAlertPrefs[key] = checked;
        marketUserPrefs.alerts = marketAlertPrefs;

        try {
          await api('PUT', '/api/market-intel/preferences', { preferences: marketUserPrefs });
          toast(`Preferensi Market Intel untuk ${key} berhasil diperbarui.`, 'success');
        } catch (err) {
          toast(err.message, 'error');
          e.target.checked = !checked;
        }
      };
    });

  } catch (err) {
    marketContainer.innerHTML = `<div style="color:var(--danger);font-size:12px;padding:12px 0;">Gagal memuat alert Market Intelligence: ${esc(err.message)}</div>`;
  }

  // Sinkronisasi snapshot alert ke history & perbarui badge topbar
  syncAlertSnapshots(allItemsCollected);

  // Helper fungsi untuk tombol evaluasi manual tanpa icon/emoji
  const bindManualCheck = (btn, url, defaultText, successMsg) => {
    if (!btn) return;
    btn.onclick = async () => {
      btn.disabled = true;
      btn.innerText = 'Mengevaluasi...';
      try {
        const res = await api('POST', url);
        toast(res.message || successMsg, 'success');
        openNotificationModal();
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.innerText = defaultText;
      }
    };
  };

  bindManualCheck(btnFinCheck, '/api/finance-alerts/check', 'Periksa Status', 'Evaluasi alert finansial selesai!');
  bindManualCheck(btnHrCheck, '/api/hris-alerts/check', 'Periksa Status', 'Evaluasi alert HRIS selesai!');
  bindManualCheck(btnCrmCheck, '/api/crm-alerts/check', 'Periksa Status', 'Evaluasi alert CRM selesai!');
  bindManualCheck(btnPmCheck, '/api/pm-alerts/check', 'Periksa Status', 'Evaluasi alert PM selesai!');
  bindManualCheck(btnMarketCheck, '/api/market-intel/check', 'Periksa Status', 'Evaluasi alert Market Intelligence selesai!');
}

/* ── Channels & Integrations Hub Modal (Separated into 2 Tabs) ─────────────── */
async function openChannelsHubModal(initialTab = 'msg') {
  document.querySelector('.modal-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" style="max-width: 720px; width: 95%;">
      <div class="modal-header">
        <div>
          <div class="modal-title" style="display:flex;align-items:center;gap:8px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            Channels &amp; Integrations
          </div>
          <div style="font-size:12px;color:var(--t3);margin-top:2px;">
            Pisahkan saluran pesan omnichannel dengan konektivitas aplikasi &amp; Google Workspace.
          </div>
        </div>
        <button class="btn btn-ghost btn-icon" id="modal-channels-close">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>

      <!-- 2 Separated Tabs Header -->
      <div class="channels-tab-bar" style="display:flex; gap:20px; border-bottom:1px solid var(--border); padding:0 20px; background:var(--surface-2);">
        <button type="button" class="channels-tab-btn active" id="tab-btn-msg" style="padding:10px 0; border:none; background:none; font-size:12px; font-weight:600; color:var(--accent); border-bottom:2px solid var(--accent); cursor:pointer;">
          Channels (Messaging)
        </button>
        <button type="button" class="channels-tab-btn" id="tab-btn-apps" style="padding:10px 0; border:none; background:none; font-size:12px; font-weight:500; color:var(--t3); border-bottom:2px solid transparent; cursor:pointer; display:flex; align-items:center; gap:6px;">
          <span>Integrations &amp; Apps</span>
          <span class="channels-count-badge" id="tab-badge-apps" style="font-size:10px;">Google</span>
        </button>
      </div>

      <div class="modal-body" id="channels-modal-body" style="padding-top: 16px;">
        <div style="text-align:center;color:var(--t3);font-size:13px;padding:32px 0;">Memuat status saluran...</div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('#modal-channels-close').onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  const bodyEl = overlay.querySelector('#channels-modal-body');
  const status = await refreshChannelsStatus();
  const { telegram: tg, whatsapp: wa, line, imessage: im, google: gg } = status;

  bodyEl.innerHTML = `
    <!-- Tab 1: Messaging Channels -->
    <div id="panel-tab-msg" class="channels-hub-grid">
      <!-- 1. Telegram Card -->
      <div class="channel-card ${tg.linked ? 'is-linked' : ''}">
        <div class="channel-card-head">
          <div class="channel-card-brand">
            <div class="channel-card-icon tg">${getChannelIcon('telegram', 34)}</div>
            <div>
              <div class="channel-card-title">Telegram</div>
              <div class="channel-card-sub">@${esc(tg.botUsername || 'amineo_test_bot')}</div>
            </div>
          </div>
          <span class="channel-badge ${tg.linked ? 'linked' : (tg.configured ? 'unlinked' : 'not-configured')}">
            ${tg.linked ? '🟢 Terhubung' : (tg.configured ? 'Belum Terhubung' : 'Nonaktif')}
          </span>
        </div>
        <div class="channel-card-body">
          Hubungkan akun Telegram Anda dengan 1-Klik Deep Link untuk bertanya langsung ke AI.
          ${tg.linked ? `<div class="channel-card-account">👤 Username: <strong>${esc(tg.telegramUsername || '-')}</strong></div>` : ''}
        </div>
        <div class="channel-card-foot">
          ${tg.linked
            ? `<button class="btn btn-danger btn-sm" id="btn-tg-unlink" style="width:100%">Putus Sambungan</button>`
            : `<button class="btn btn-primary btn-sm" id="btn-tg-connect" style="width:100%">Hubungkan Telegram</button>`
          }
        </div>
      </div>

      <!-- 2. WhatsApp Card -->
      <div class="channel-card ${wa.linked ? 'is-linked' : ''}">
        <div class="channel-card-head">
          <div class="channel-card-brand">
            <div class="channel-card-icon wa">${getChannelIcon('whatsapp', 34)}</div>
            <div>
              <div class="channel-card-title">WhatsApp</div>
              <div class="channel-card-sub">${esc(wa.botPhone || 'WhatsApp Cloud API')}</div>
            </div>
          </div>
          <span class="channel-badge ${wa.linked ? 'linked' : (wa.configured ? 'unlinked' : 'not-configured')}">
            ${wa.linked ? '🟢 Terhubung' : (wa.configured ? 'Belum Terhubung' : 'Nonaktif')}
          </span>
        </div>
        <div class="channel-card-body">
          Gunakan kode pairing cepat untuk menghubungkan nomor WhatsApp Anda dengan asisten AMI.
          ${wa.linked ? `<div class="channel-card-account">📱 Nomor: <strong>+${esc(wa.whatsappPhone || '-')}</strong></div>` : ''}
        </div>
        <div class="channel-card-foot">
          ${wa.linked
            ? `<button class="btn btn-danger btn-sm" id="btn-wa-unlink" style="width:100%">Putus Sambungan</button>`
            : `<button class="btn btn-primary btn-sm" id="btn-wa-connect" style="width:100%">Hubungkan WhatsApp</button>`
          }
        </div>
      </div>

      <!-- 3. LINE Card -->
      <div class="channel-card ${line.linked ? 'is-linked' : ''}">
        <div class="channel-card-head">
          <div class="channel-card-brand">
            <div class="channel-card-icon line">${getChannelIcon('line', 34)}</div>
            <div>
              <div class="channel-card-title">LINE</div>
              <div class="channel-card-sub">@${esc(line.botBasicId || 'LINE Official')}</div>
            </div>
          </div>
          <span class="channel-badge ${line.linked ? 'linked' : (line.configured ? 'unlinked' : 'not-configured')}">
            ${line.linked ? '🟢 Terhubung' : (line.configured ? 'Belum Terhubung' : 'Nonaktif')}
          </span>
        </div>
        <div class="channel-card-body">
          Tambahkan Official Account LINE dan kirim kode pairing untuk mengaktifkan sinkronisasi obrolan.
          ${line.linked ? `<div class="channel-card-account">🟢 LINE User ID: <strong>${esc(line.lineUserId?.slice(0, 16) || '-')}...</strong></div>` : ''}
        </div>
        <div class="channel-card-foot">
          ${line.linked
            ? `<button class="btn btn-danger btn-sm" id="btn-line-unlink" style="width:100%">Putus Sambungan</button>`
            : `<button class="btn btn-primary btn-sm" id="btn-line-connect" style="width:100%">Hubungkan LINE</button>`
          }
        </div>
      </div>

      <!-- 4. iMessage Card -->
      <div class="channel-card ${im.linked ? 'is-linked' : ''}">
        <div class="channel-card-head">
          <div class="channel-card-brand">
            <div class="channel-card-icon im">${getChannelIcon('imessage', 34)}</div>
            <div>
              <div class="channel-card-title">iMessage</div>
              <div class="channel-card-sub">${esc(im.handleDisplay || 'BlueBubbles / Sendblue')}</div>
            </div>
          </div>
          <span class="channel-badge ${im.linked ? 'linked' : (im.configured ? 'unlinked' : 'not-configured')}">
            ${im.linked ? '🟢 Terhubung' : (im.configured ? 'Belum Terhubung' : 'Nonaktif')}
          </span>
        </div>
        <div class="channel-card-body">
          Terhubung dengan perangkat Apple via iMessage gateway untuk konsultasi AI dari ekosistem iOS/macOS.
          ${im.linked ? `<div class="channel-card-account">🍏 Handle: <strong>${esc(im.imessageHandle || '-')}</strong></div>` : ''}
        </div>
        <div class="channel-card-foot">
          ${im.linked
            ? `<button class="btn btn-danger btn-sm" id="btn-im-unlink" style="width:100%">Putus Sambungan</button>`
            : `<button class="btn btn-primary btn-sm" id="btn-im-connect" style="width:100%">Hubungkan iMessage</button>`
          }
        </div>
      </div>
    </div>

    <!-- Tab 2: Integrations & Apps (Google Workspace + Ecosystem) -->
    <div id="panel-tab-apps" style="display:none; flex-direction:column; gap:14px;">
      <!-- Google Workspace Card -->
      <div class="channel-card ${gg.connected ? 'is-linked' : ''}" style="width:100%;">
        <div class="channel-card-head">
          <div class="channel-card-brand">
            <div class="channel-card-icon gg" style="background:#fff;padding:6px;border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
              ${getChannelIcon('google', 32)}
            </div>
            <div>
              <div class="channel-card-title">Google Workspace</div>
              <div class="channel-card-sub">Docs, Sheets, Slides, Drive, Gmail, Calendar/Meet &amp; Looker Studio</div>
            </div>
          </div>
          <span class="channel-badge ${gg.connected ? 'linked' : 'unlinked'}">
            ${gg.connected ? '🟢 Terhubung' : 'Belum Terhubung'}
          </span>
        </div>
        <div class="channel-card-body">
          Menghubungkan asisten AMI ke seluruh suite Google Workspace secara langsung:
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:8px; font-size:11.5px; color:var(--t2);">
            <div style="padding:6px 8px; border:1px solid var(--border); border-radius:6px; background:var(--surface);">✓ Google Docs, Sheets &amp; Slides Export</div>
            <div style="padding:6px 8px; border:1px solid var(--border); border-radius:6px; background:var(--surface);">✓ Google Drive Context &amp; Folder /AMI Reports</div>
            <div style="padding:6px 8px; border:1px solid var(--border); border-radius:6px; background:var(--surface);">✓ Google Calendar &amp; Meet Auto-Link</div>
            <div style="padding:6px 8px; border:1px solid var(--border); border-radius:6px; background:var(--surface);">✓ Gmail Draft &amp; Looker Studio Connector</div>
          </div>
          ${gg.connected ? `<div class="channel-card-account" style="margin-top:10px;">📧 Akun Terhubung: <strong>${esc(gg.email || '-')}</strong></div>` : ''}
        </div>
        <div class="channel-card-foot">
          ${gg.connected
            ? `<button class="btn btn-danger btn-sm" id="btn-google-unlink" style="width:100%">Putus Sambungan Google Workspace</button>`
            : `<button class="btn btn-primary btn-sm" id="btn-google-connect" style="width:100%">Hubungkan Google Workspace</button>`
          }
        </div>
      </div>

      <!-- Additional Ecosystem Slots (Notion & Slack) -->
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
        <div style="padding:12px; border:1px solid var(--border); border-radius:var(--r8); background:var(--surface); display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:12px; font-weight:600; color:var(--t1);">Notion Workspace</div>
            <div style="font-size:11px; color:var(--t3);">Database SOP &amp; Wiki Internal</div>
          </div>
          <button class="btn btn-secondary btn-sm" style="font-size:11px;" onclick="toast('Konektor Notion segera hadir', 'info')">Segera Hadir</button>
        </div>
        <div style="padding:12px; border:1px solid var(--border); border-radius:var(--r8); background:var(--surface); display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:12px; font-weight:600; color:var(--t1);">Slack</div>
            <div style="font-size:11px; color:var(--t3);">Notifikasi Channel Tim</div>
          </div>
          <button class="btn btn-secondary btn-sm" style="font-size:11px;" onclick="toast('Konektor Slack segera hadir', 'info')">Segera Hadir</button>
        </div>
      </div>
    </div>
  `;

  // Tab switching logic
  const tabBtnMsg = overlay.querySelector('#tab-btn-msg');
  const tabBtnApps = overlay.querySelector('#tab-btn-apps');
  const panelMsg = overlay.querySelector('#panel-tab-msg');
  const panelApps = overlay.querySelector('#panel-tab-apps');

  const setTab = (tab) => {
    if (tab === 'apps') {
      tabBtnApps.style.color = 'var(--accent)';
      tabBtnApps.style.borderBottomColor = 'var(--accent)';
      tabBtnApps.style.fontWeight = '600';
      tabBtnMsg.style.color = 'var(--t3)';
      tabBtnMsg.style.borderBottomColor = 'transparent';
      tabBtnMsg.style.fontWeight = '500';
      panelMsg.style.display = 'none';
      panelApps.style.display = 'flex';
    } else {
      tabBtnMsg.style.color = 'var(--accent)';
      tabBtnMsg.style.borderBottomColor = 'var(--accent)';
      tabBtnMsg.style.fontWeight = '600';
      tabBtnApps.style.color = 'var(--t3)';
      tabBtnApps.style.borderBottomColor = 'transparent';
      tabBtnApps.style.fontWeight = '500';
      panelMsg.style.display = 'grid';
      panelApps.style.display = 'none';
    }
  };

  tabBtnMsg.onclick = () => setTab('msg');
  tabBtnApps.onclick = () => setTab('apps');
  setTab(initialTab);

  // Attach event handlers
  bodyEl.querySelector('#btn-tg-connect')?.addEventListener('click', () => { overlay.remove(); openTelegramModal(); });
  bodyEl.querySelector('#btn-wa-connect')?.addEventListener('click', () => { overlay.remove(); openWhatsAppModal(); });
  bodyEl.querySelector('#btn-line-connect')?.addEventListener('click', () => { overlay.remove(); openLineModal(); });
  bodyEl.querySelector('#btn-im-connect')?.addEventListener('click', () => { overlay.remove(); openIMessageModal(); });

  bodyEl.querySelector('#btn-google-connect')?.addEventListener('click', async () => {
    try {
      const res = await api('GET', '/api/google/connect');
      if (res.url) {
        window.location.href = res.url;
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  bodyEl.querySelector('#btn-google-unlink')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Putuskan Akun Google Workspace?',
      message: 'Personal Assistant AI tidak akan dapat mengakses Google Calendar atau membuat Google Meet lagi.',
      confirmText: 'Putuskan',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      await api('POST', '/api/google/disconnect');
      toast('Koneksi Google Workspace berhasil diputus.', 'success');
      overlay.remove();
      refreshChannelsStatus();
    } catch (err) { toast(err.message, 'error'); }
  });

  bodyEl.querySelector('#btn-tg-unlink')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Putuskan Sambungan Telegram?',
      message: 'Akun Telegram Anda tidak akan lagi tersinkronisasi dengan asisten AI di sistem AMI.',
      confirmText: 'Putuskan',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      await api('DELETE', `/api/telegram/unlink/${currentUser.id}`);
      toast('Sambungan Telegram berhasil diputus.', 'success');
      overlay.remove();
      refreshChannelsStatus();
    } catch (err) { toast(err.message, 'error'); }
  });

  bodyEl.querySelector('#btn-wa-unlink')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Putuskan Sambungan WhatsApp?',
      message: 'Nomor WhatsApp Anda tidak akan lagi tersinkronisasi dengan asisten AI.',
      confirmText: 'Putuskan',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      await api('DELETE', `/api/whatsapp/unlink/${currentUser.id}`);
      toast('Sambungan WhatsApp berhasil diputus.', 'success');
      overlay.remove();
      refreshChannelsStatus();
    } catch (err) { toast(err.message, 'error'); }
  });

  bodyEl.querySelector('#btn-line-unlink')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Putuskan Sambungan LINE?',
      message: 'Akun LINE Anda tidak akan lagi tersinkronisasi dengan asisten AI.',
      confirmText: 'Putuskan',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      await api('DELETE', `/api/line/unlink/${currentUser.id}`);
      toast('Sambungan LINE berhasil diputus.', 'success');
      overlay.remove();
      refreshChannelsStatus();
    } catch (err) { toast(err.message, 'error'); }
  });

  bodyEl.querySelector('#btn-im-unlink')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Putuskan Sambungan iMessage?',
      message: 'Handle iMessage Anda tidak akan lagi tersinkronisasi dengan asisten AI.',
      confirmText: 'Putuskan',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      await api('DELETE', `/api/imessage/unlink/${currentUser.id}`);
      toast('Sambungan iMessage berhasil diputus.', 'success');
      overlay.remove();
      refreshChannelsStatus();
    } catch (err) { toast(err.message, 'error'); }
  });
}

/* ── Telegram Modal ─────────────────────────────────────────────────────── */
async function openTelegramModal() {
  document.querySelector('.modal-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" style="max-width: 480px;">
      <div class="modal-header">
        <div class="modal-title" style="display:flex;align-items:center;gap:8px;">
          ${getChannelIcon('telegram', 22)}
          Integrasi Telegram Bot
        </div>
        <button class="btn btn-ghost btn-icon" id="modal-tg-close">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body" id="tg-modal-body" style="padding-top: 8px;">
        <div style="text-align:center;color:var(--t3);font-size:13px;padding:24px 0;">Memeriksa status...</div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('#modal-tg-close').onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  const bodyEl = overlay.querySelector('#tg-modal-body');
  let pairingData = null;
  try {
    pairingData = await api('POST', '/api/telegram/pairing-link');
  } catch (err) {
    bodyEl.innerHTML = `<div style="color:var(--red);font-size:13px;padding:12px 0;">Gagal membuat link aktivasi: ${esc(err.message)}</div>`;
    return;
  }

  bodyEl.innerHTML = `
    <div class="tg-modal-content">
      <p style="font-size:13px;color:var(--t2);line-height:1.5;margin-bottom:14px;">
        Hubungkan akun Telegram Anda dengan <strong>1-Klik Deep Link</strong> untuk berinteraksi dengan AI langsung dari ponsel Anda.
      </p>
      
      <div class="tg-link-box">
        <input type="text" readonly class="form-input" value="${esc(pairingData.pairingLink)}" id="tg-link-val" style="font-family:monospace;font-size:12px;background:var(--surface-2);" />
        <button class="btn btn-ghost btn-sm" id="btn-copy-modal-link">
          Salin
        </button>
      </div>

      <div style="display:flex;gap:8px;margin-top:14px;">
        <a href="${esc(pairingData.pairingLink)}" target="_blank" class="btn btn-primary" style="flex:1;text-align:center;text-decoration:none;">
          Buka di Telegram & Klik START
        </a>
      </div>

      <div class="tg-expiry-note" style="margin-top:14px;font-size:12px;color:var(--t3);">
        Tautan berlaku selama 30 menit. Setelah bot terbuka di Telegram, cukup tekan tombol <strong>START</strong> untuk menyelesaikan pengaitan.
      </div>
    </div>
  `;

  bodyEl.querySelector('#btn-copy-modal-link').onclick = async () => {
    await navigator.clipboard.writeText(pairingData.pairingLink);
    toast('Tautan Telegram berhasil disalin ke clipboard!', 'success');
  };
}

/* ── WhatsApp Modal ─────────────────────────────────────────────────────── */
async function openWhatsAppModal() {
  document.querySelector('.modal-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" style="max-width: 480px;">
      <div class="modal-header">
        <div class="modal-title" style="display:flex;align-items:center;gap:8px;">
          ${getChannelIcon('whatsapp', 22)}
          Hubungkan WhatsApp Business
        </div>
        <button class="btn btn-ghost btn-icon" id="modal-wa-close">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body" id="wa-modal-body" style="padding-top: 8px;">
        <div style="text-align:center;color:var(--t3);font-size:13px;padding:24px 0;">Membuat kode aktivasi...</div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('#modal-wa-close').onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  const bodyEl = overlay.querySelector('#wa-modal-body');
  let pairingData = null;
  try {
    pairingData = await api('POST', '/api/whatsapp/pairing-link');
  } catch (err) {
    bodyEl.innerHTML = `<div style="color:var(--red);font-size:13px;padding:12px 0;">Gagal membuat kode: ${esc(err.message)}</div>`;
    return;
  }

  bodyEl.innerHTML = `
    <div class="tg-modal-content">
      <p style="font-size:13px;color:var(--t2);line-height:1.5;margin-bottom:12px;">
        Kirimkan kode verifikasi berikut ke bot WhatsApp AMI untuk menautkan akun Anda:
      </p>

      <div style="display:flex;align-items:center;justify-content:center;gap:12px;padding:16px;background:var(--surface-2);border-radius:var(--r8);border:1px dashed #bbf7d0;margin-bottom:14px;">
        <span style="font-family:monospace;font-size:20px;font-weight:700;letter-spacing:1px;color:#15803d;" id="wa-code-val">
          ${esc(pairingData.pairingCode)}
        </span>
        <button class="btn btn-ghost btn-sm" id="btn-copy-wa-code" title="Salin Kode">
          Salin
        </button>
      </div>

      ${pairingData.whatsappUrl ? `
        <a href="${esc(pairingData.whatsappUrl)}" target="_blank" class="btn btn-primary" style="display:flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;background:#25D366;border-color:#22c55e;">
          Buka WhatsApp & Kirim Kode
        </a>
      ` : `
        <div style="font-size:12px;color:var(--t2);background:var(--surface-2);padding:10px;border-radius:var(--r6);">
          Kirim pesan berisi kode <code>${esc(pairingData.pairingCode)}</code> ke nomor bot WhatsApp resmi AMI.
        </div>
      `}

      <div class="tg-expiry-note" style="margin-top:14px;font-size:12px;color:var(--t3);">
        Kode berlaku selama 30 menit. Setelah bot menerima pesan ini, akun Anda akan otomatis aktif.
      </div>
    </div>
  `;

  bodyEl.querySelector('#btn-copy-wa-code').onclick = async () => {
    await navigator.clipboard.writeText(pairingData.pairingCode);
    toast('Kode pairing WhatsApp disalin ke clipboard!', 'success');
  };
}

/* ── LINE Modal ─────────────────────────────────────────────────────────── */
async function openLineModal() {
  document.querySelector('.modal-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" style="max-width: 480px;">
      <div class="modal-header">
        <div class="modal-title" style="display:flex;align-items:center;gap:8px;">
          ${getChannelIcon('line', 22)}
          Hubungkan LINE Messaging API
        </div>
        <button class="btn btn-ghost btn-icon" id="modal-line-close">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body" id="line-modal-body" style="padding-top: 8px;">
        <div style="text-align:center;color:var(--t3);font-size:13px;padding:24px 0;">Membuat kode aktivasi LINE...</div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('#modal-line-close').onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  const bodyEl = overlay.querySelector('#line-modal-body');
  let pairingData = null;
  try {
    pairingData = await api('POST', '/api/line/pairing-link');
  } catch (err) {
    bodyEl.innerHTML = `<div style="color:var(--red);font-size:13px;padding:12px 0;">Gagal membuat kode: ${esc(err.message)}</div>`;
    return;
  }

  bodyEl.innerHTML = `
    <div class="tg-modal-content">
      <p style="font-size:13px;color:var(--t2);line-height:1.5;margin-bottom:12px;">
        1. Tambahkan bot AMI di LINE sebagai teman.<br>
        2. Kirimkan kode pairing di bawah ini ke chat bot LINE:
      </p>

      <div style="display:flex;align-items:center;justify-content:center;gap:12px;padding:16px;background:var(--surface-2);border-radius:var(--r8);border:1px dashed #86efac;margin-bottom:14px;">
        <span style="font-family:monospace;font-size:20px;font-weight:700;letter-spacing:1px;color:#166534;" id="line-code-val">
          ${esc(pairingData.pairingCode)}
        </span>
        <button class="btn btn-ghost btn-sm" id="btn-copy-line-code" title="Salin Kode">
          Salin
        </button>
      </div>

      ${pairingData.lineAddUrl ? `
        <a href="${esc(pairingData.lineAddUrl)}" target="_blank" class="btn btn-primary" style="display:flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;background:#06C755;border-color:#059669;">
          Tambah Teman di LINE & Chat
        </a>
      ` : ''}

      <div class="tg-expiry-note" style="margin-top:14px;font-size:12px;color:var(--t3);">
        Kode berlaku selama 30 menit. Setelah bot menerima kode, akun LINE Anda akan langsung terhubung.
      </div>
    </div>
  `;

  bodyEl.querySelector('#btn-copy-line-code').onclick = async () => {
    await navigator.clipboard.writeText(pairingData.pairingCode);
    toast('Kode pairing LINE disalin ke clipboard!', 'success');
  };
}

/* ── iMessage Modal ─────────────────────────────────────────────────────── */
async function openIMessageModal() {
  document.querySelector('.modal-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal" style="max-width: 480px;">
      <div class="modal-header">
        <div class="modal-title" style="display:flex;align-items:center;gap:8px;">
          ${getChannelIcon('imessage', 22)}
          Hubungkan Apple iMessage
        </div>
        <button class="btn btn-ghost btn-icon" id="modal-im-close">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body" id="im-modal-body" style="padding-top: 8px;">
        <div style="text-align:center;color:var(--t3);font-size:13px;padding:24px 0;">Membuat kode aktivasi iMessage...</div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('#modal-im-close').onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };

  const bodyEl = overlay.querySelector('#im-modal-body');
  let pairingData = null;
  try {
    pairingData = await api('POST', '/api/imessage/pairing-link');
  } catch (err) {
    bodyEl.innerHTML = `<div style="color:var(--red);font-size:13px;padding:12px 0;">Gagal membuat kode: ${esc(err.message)}</div>`;
    return;
  }

  bodyEl.innerHTML = `
    <div class="tg-modal-content">
      <p style="font-size:13px;color:var(--t2);line-height:1.5;margin-bottom:12px;">
        Kirimkan kode pairing berikut melalui iMessage ke gateway AMI untuk menautkan akun Apple Anda:
      </p>

      <div style="display:flex;align-items:center;justify-content:center;gap:12px;padding:16px;background:var(--surface-2);border-radius:var(--r8);border:1px dashed #a7f3d0;margin-bottom:14px;">
        <span style="font-family:monospace;font-size:20px;font-weight:700;letter-spacing:1px;color:#065f46;" id="im-code-val">
          ${esc(pairingData.pairingCode)}
        </span>
        <button class="btn btn-ghost btn-sm" id="btn-copy-im-code" title="Salin Kode">
          Salin
        </button>
      </div>

      ${pairingData.imessageUrl ? `
        <a href="${esc(pairingData.imessageUrl)}" class="btn btn-primary" style="display:flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;background:#059669;border-color:#047857;">
          Buka Pesan di iPhone / Mac & Kirim
        </a>
      ` : `
        <div style="font-size:12px;color:var(--t2);background:var(--surface-2);padding:10px;border-radius:var(--r6);">
          Kirim pesan berisi kode <code>${esc(pairingData.pairingCode)}</code> ke alamat iMessage resmi AMI.
        </div>
      `}

      <div class="tg-expiry-note" style="margin-top:14px;font-size:12px;color:var(--t3);">
        Kode berlaku selama 30 menit. Setelah gateway mendeteksi pesan, akun iMessage Anda akan aktif.
      </div>
    </div>
  `;

  bodyEl.querySelector('#btn-copy-im-code').onclick = async () => {
    await navigator.clipboard.writeText(pairingData.pairingCode);
    toast('Kode pairing iMessage disalin ke clipboard!', 'success');
  };
}


/* ── Chat Storage ────────────────────────────────────────────────────────── */
function getRoomsKey() {
  return `ami_rooms_${currentUser.id}`;
}

function loadRooms() {
  try {
    const raw = localStorage.getItem(getRoomsKey());
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveRooms(rooms) {
  localStorage.setItem(getRoomsKey(), JSON.stringify(rooms));
}

let activeRoomId = null;

async function renderChatPage() {
  const container = document.getElementById('page-chatbot');
  const roles = await api('GET', '/api/roles').catch(() => []);
  const userRoles = (currentUser.assignedRoles || [])
    .map(rid => roles.find(r => r.id === rid)).filter(Boolean);

  // Load rooms from localStorage + sync cross-device conversations from PostgreSQL
  let rooms = loadRooms();
  const defaultRoleIds = userRoles.map(r => r.id);
  try {
    const serverConvs = await api('GET', '/api/conversations');
    if (Array.isArray(serverConvs) && serverConvs.length > 0) {
      const localById = new Map(rooms.map(r => [r.id, r]));
      const merged = [];
      const seenIds = new Set();

      serverConvs.forEach(sc => {
        if (!sc || !sc.id) return;
        const local = localById.get(sc.id);
        const serverTs = sc.updated_at ? new Date(sc.updated_at).getTime() : Date.now();
        merged.push({
          id: sc.id,
          name: sc.title || local?.name || 'Percakapan',
          messages: local?.messages || [],
          loadedFromServer: Boolean(local?.messages && local.messages.length > 0),
          selectedRoles: (local?.selectedRoles && local.selectedRoles.length > 0) ? local.selectedRoles : defaultRoleIds,
          createdAt: sc.created_at ? new Date(sc.created_at).getTime() : (local?.createdAt || serverTs),
          lastAccessed: Math.max(serverTs, local?.lastAccessed || 0)
        });
        seenIds.add(sc.id);
      });

      // Pertahankan room lokal yang belum pernah dikirim ke server (misal draft/baru)
      rooms.forEach(lr => {
        if (lr && lr.id && !seenIds.has(lr.id)) {
          merged.push(lr);
        }
      });

      merged.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
      rooms = merged;
      saveRooms(rooms);
    }
  } catch (_) {}

  // If no rooms exist, create a default room
  if (rooms.length === 0) {
    const newId = 'sess_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    const nowTs = Date.now();
    rooms.push({
      id: newId,
      name: 'Percakapan Utama',
      messages: [],
      loadedFromServer: true,
      selectedRoles: defaultRoleIds,
      createdAt: nowTs,
      lastAccessed: nowTs
    });
    saveRooms(rooms);
  }

  // Set active room
  if (!activeRoomId || !rooms.some(r => r.id === activeRoomId)) {
    activeRoomId = rooms[0].id;
  }

  let activeRoom = rooms.find(r => r.id === activeRoomId);
  let sidebarSearchQuery = '';
  let allowedSubAgentsState = { status: 'loading', items: [] };
  // Per-session in-flight processing tracker: roomId -> { typId, startedAt, streamText, stepLabel }
  const pendingSessions = new Map();
  // Active message composer attachments (local uploaded & Google Drive)
  let activeLocalAttachment = null;
  let activeDriveAttachment = null;

  function buildClientAutoTitle(rawMsg) {
    const cleaned = String(rawMsg || '')
      .replace(/^\/[a-z0-9_-]+\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return 'Percakapan Baru';
    const cap = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    if (cap.length <= 44) return cap;
    const cut = cap.slice(0, 44);
    const sp = cut.lastIndexOf(' ');
    return (sp > 20 ? cut.slice(0, sp) : cut) + '...';
  }

  function isDefaultRoomTitle(name) {
    return /^Percakapan(\s+(Utama|\d+|Baru))?$/i.test(String(name || '').trim());
  }

  const ROLE_COMMAND_CATALOG = {
    hr: [
      { cmd: '/rekap-absensi', label: 'Rekap kehadiran bulan ini', prompt: '/rekap-absensi Buatkan rekap kehadiran dan presensi karyawan periode berjalan' },
      { cmd: '/daftar-karyawan', label: 'Ringkas data karyawan aktif', prompt: '/daftar-karyawan Tampilkan ringkasan jumlah karyawan aktif per divisi' },
      { cmd: '/surat-peringatan', label: 'Buat draft SP1', prompt: '/surat-peringatan Buat draft surat peringatan SP1 dalam format Word (.docx)' },
      { cmd: '/rekap-payroll', label: 'Ringkasan payroll bulanan', prompt: '/rekap-payroll Tampilkan ringkasan payroll dan komponen gaji bulan ini' }
    ],
    sales: [
      { cmd: '/pipeline-deals', label: 'Ringkas pipeline penjualan', prompt: '/pipeline-deals Tampilkan ringkasan pipeline penjualan dan nilai deal aktif' },
      { cmd: '/prospek-b2b', label: 'Daftar perusahaan prospek', prompt: '/prospek-b2b Tampilkan daftar perusahaan klien dan prospek B2B terbaru' },
      { cmd: '/tugas-sales', label: 'Cek follow-up tim sales', prompt: '/tugas-sales Ringkas daftar tugas dan follow-up tim sales yang masih berjalan' },
      { cmd: '/laporan-crm', label: 'Ekspor laporan CRM (Excel)', prompt: '/laporan-crm Buatkan rekap pipeline penjualan dalam format Excel (.xlsx)' }
    ],
    finance: [
      { cmd: '/arus-kas', label: 'Ringkasan arus kas bulan ini', prompt: '/arus-kas Tampilkan ringkasan arus kas masuk dan keluar bulan berjalan' },
      { cmd: '/faktur-penjualan', label: 'Cek faktur & piutang', prompt: '/faktur-penjualan Tampilkan daftar faktur penjualan dan status piutang terbaru' },
      { cmd: '/proyeksi-kas', label: 'Simulasi proyeksi kas', prompt: '/proyeksi-kas Buat simulasi proyeksi arus kas 3 skenario untuk bulan depan' },
      { cmd: '/laporan-keuangan', label: 'Ekspor laporan keuangan', prompt: '/laporan-keuangan Buatkan ringkasan transaksi keuangan dalam format PDF' }
    ],
    produce: [
      { cmd: '/status-produksi', label: 'Ringkas operasional produksi', prompt: '/status-produksi Tampilkan ringkasan status operasional dan tugas produksi aktif' },
      { cmd: '/stok-gudang', label: 'Cek persediaan & stok', prompt: '/stok-gudang Tampilkan ringkasan saldo stok barang dan item kritis' },
      { cmd: '/reorder-point', label: 'Hitung reorder point optimal', prompt: '/reorder-point Hitung rekomendasi reorder point dan safety stock optimal' }
    ],
    assistant: [
      { cmd: '/jadwal-meeting', label: 'Cek jadwal Google Calendar', prompt: '/jadwal-meeting Tampilkan daftar jadwal rapat saya minggu ini di Google Calendar' },
      { cmd: '/cek-drive', label: 'Cari dokumen Google Drive', prompt: '/cek-drive Cari dokumen laporan terbaru di Google Drive saya' }
    ],
    general: [
      { cmd: '/ringkas-data', label: 'Ringkasan data operasional', prompt: 'Berikan ringkasan data operasional terbaru yang dapat saya akses' },
      { cmd: '/buat-laporan', label: 'Buat dokumen laporan (PDF)', prompt: 'Buatkan laporan ringkasan operasional terbaru dalam format PDF' },
      { cmd: '/jadwal-meeting', label: 'Jadwalkan Google Meet', prompt: 'Jadwalkan rapat koordinasi di Google Calendar beserta tautan Google Meet' },
      { cmd: '/cek-drive', label: 'Cari dokumen Drive', prompt: 'Cari dokumen kebijakan dan laporan terbaru di Google Drive' }
    ]
  };

  function getCommandsForCurrentRole() {
    const slugs = (allowedSubAgentsState.items || []).map(a => String(a.slug || a.id || '').toLowerCase());
    const roleNames = userRoles.map(r => String(r.name || '').toLowerCase()).join(' ');
    const matched = [];
    const seen = new Set();

    const pushGroup = (key) => {
      (ROLE_COMMAND_CATALOG[key] || []).forEach(item => {
        if (!seen.has(item.cmd)) {
          seen.add(item.cmd);
          matched.push(item);
        }
      });
    };

    if (slugs.includes('sales') || slugs.includes('crm') || roleNames.includes('sales') || roleNames.includes('crm')) pushGroup('sales');
    if (slugs.includes('finance') || roleNames.includes('finance') || roleNames.includes('keuangan')) pushGroup('finance');
    if (slugs.includes('hr') || slugs.includes('hris') || roleNames.includes('hr')) pushGroup('hr');
    if (slugs.includes('produce') || slugs.includes('production') || roleNames.includes('prod')) pushGroup('produce');
    if (slugs.includes('assistant')) pushGroup('assistant');

    if (matched.length === 0) {
      pushGroup('general');
    }
    return matched;
  }

  function renderRoleAwareShortcuts() {
    const commands = getCommandsForCurrentRole();
    const chipsRow = document.getElementById('chat-suggestion-chips-row');
    const slashList = document.getElementById('slash-menu-list');
    const welcomeBadge = document.getElementById('chat-welcome-agent-badge');

    if (chipsRow) {
      chipsRow.innerHTML = commands.slice(0, 4).map(c => `
        <button type="button" class="btn-sug-chip" data-prompt="${esc(c.prompt)}">
          <code>${esc(c.cmd)}</code> <span>${esc(c.label)}</span>
        </button>
      `).join('');
      chipsRow.querySelectorAll('.btn-sug-chip').forEach(btn => {
        btn.onclick = () => {
          const taEl = document.getElementById('chat-input');
          if (taEl && btn.dataset.prompt) {
            taEl.value = btn.dataset.prompt;
            taEl.focus();
            send();
          }
        };
      });
    }

    if (slashList) {
      slashList.innerHTML = commands.slice(0, 8).map(c => `
        <button type="button" class="smp-item" data-cmd="${esc(c.prompt)}">
          <code>${esc(c.cmd)}</code> <span>${esc(c.label)}</span>
        </button>
      `).join('');
      slashList.querySelectorAll('.smp-item').forEach(item => {
        item.onclick = () => {
          const taEl = document.getElementById('chat-input');
          const pop = document.getElementById('slash-menu-popover');
          if (taEl && item.dataset.cmd) {
            taEl.value = item.dataset.cmd;
            if (pop) pop.style.display = 'none';
            taEl.focus();
          }
        };
      });
    }

    if (welcomeBadge && allowedSubAgentsState.items && allowedSubAgentsState.items.length > 0) {
      const primary = allowedSubAgentsState.items[0];
      welcomeBadge.textContent = primary.name ? `${primary.name} Agent` : 'Agentic Management Intelligence';
    }
  }

  function formatFileSize(bytes) {
    const num = Number(bytes || 0);
    if (!Number.isFinite(num) || num <= 0) return '';
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1).replace('.', ',')} KB`;
    return `${(num / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
  }

  function renderAttachmentsHtml(attachments) {
    if (!Array.isArray(attachments) || attachments.length === 0) return '';
    const cards = attachments.map(att => {
      if (!att || !att.id) return '';
      const rawFmt = String(att.format || 'pdf').toLowerCase();
      const fmt = ['pdf', 'xlsx', 'docx'].includes(rawFmt) ? rawFmt : 'pdf';
      const title = att.title || att.filename || 'Dokumen AMI';
      const filename = att.filename || `dokumen.${fmt}`;
      const sizeStr = formatFileSize(att.sizeBytes);
      const gwsBtnHtml = fmt === 'xlsx'
        ? `<button type="button" class="doc-gws-btn" data-doc-id="${esc(att.id)}" data-doc-title="${esc(title)}" data-gws-target="sheets" title="Ekspor langsung ke Google Sheets">Buka di Google Sheets</button>`
        : `<button type="button" class="doc-gws-btn" data-doc-id="${esc(att.id)}" data-doc-title="${esc(title)}" data-gws-target="docs" title="Simpan langsung ke Google Docs">Simpan ke Google Docs</button>`;
      return `
        <div class="doc-card">
          <div class="doc-format-stamp doc-format-${fmt}" aria-hidden="true">${fmt.toUpperCase()}</div>
          <div class="doc-meta">
            <div class="doc-title" title="${esc(title)}">${esc(title)}</div>
            <div class="doc-sub" title="${esc(filename)}">${esc(filename)}${sizeStr ? ` &middot; ${esc(sizeStr)}` : ''}</div>
          </div>
          <div class="doc-card-actions">
            ${gwsBtnHtml}
            <button type="button" class="doc-download-btn" data-doc-id="${esc(att.id)}" data-filename="${esc(filename)}">Unduh</button>
          </div>
        </div>
      `;
    }).filter(Boolean).join('');
    return cards ? `<div class="doc-attachments">${cards}</div>` : '';
  }

  function renderAgentListContainer() {
    const agentListEl = document.getElementById('agent-list');
    if (!agentListEl) return;

    if (allowedSubAgentsState.status === 'loading' && allowedSubAgentsState.items.length === 0) {
      agentListEl.innerHTML = `<div class="agent-state-msg">Memuat sub-agent...</div>`;
      return;
    }
    if (allowedSubAgentsState.status === 'error') {
      agentListEl.innerHTML = `<div class="agent-state-msg is-error">Gagal memuat daftar sub-agent. Muat ulang halaman untuk mencoba lagi.</div>`;
      return;
    }
    if (!allowedSubAgentsState.items || allowedSubAgentsState.items.length === 0) {
      agentListEl.innerHTML = `<div class="agent-state-msg">Aktifkan minimal satu role untuk menampilkan sub-agent.</div>`;
      return;
    }

    agentListEl.innerHTML = allowedSubAgentsState.items.map(a => `
      <div class="agent-item ${a.active ? 'active' : ''}" id="ag-${esc(a.id)}">
        <div class="agent-dot" id="ag-dot-${esc(a.id)}"></div>
        <div class="agent-info">
          <div class="agent-name">${esc(a.name)}</div>
          <div class="agent-status" id="ag-lbl-${esc(a.id)}">${esc(a.active ? (a.label || 'Memproses...') : 'Idle')}</div>
        </div>
      </div>
    `).join('');

    syncComposerSubAgentBar();
  }

  function syncComposerSubAgentBar() {
    const pill = document.getElementById('composer-subagent-pill');
    const nameEl = document.getElementById('composer-subagent-name');
    const stateEl = document.getElementById('composer-subagent-state');
    const popList = document.getElementById('composer-subagent-popover-list');
    if (!pill || !nameEl || !stateEl) return;

    const items = allowedSubAgentsState.items || [];
    if (allowedSubAgentsState.status === 'loading' && items.length === 0) {
      pill.classList.remove('is-running');
      nameEl.textContent = 'AMI Agent';
      stateEl.textContent = 'Memuat...';
      if (popList) popList.innerHTML = '<div class="csa-pop-empty">Memuat sub-agent...</div>';
      return;
    }

    if (items.length === 0) {
      pill.classList.remove('is-running');
      nameEl.textContent = 'AMI Agent';
      stateEl.textContent = 'Siap';
      if (popList) popList.innerHTML = '<div class="csa-pop-empty">Belum ada sub-agent aktif.</div>';
      return;
    }

    const activeAgent = items.find(a => a && a.active);
    const displayAgent = activeAgent || items[0];
    const extraCount = !activeAgent && items.length > 1 ? ` +${items.length - 1}` : '';

    pill.classList.toggle('is-running', Boolean(activeAgent));
    nameEl.textContent = `${displayAgent.name || 'AMI Agent'}${extraCount}`;
    stateEl.textContent = activeAgent ? (activeAgent.label || 'Memproses...') : 'Idle';

    if (popList) {
      popList.innerHTML = items.map(a => `
        <div class="csa-pop-item ${a.active ? 'active' : ''}">
          <span class="csa-pop-dot"></span>
          <div class="csa-pop-info">
            <div class="csa-pop-name">${esc(a.name)}</div>
            <div class="csa-pop-status">${esc(a.active ? (a.label || 'Memproses...') : 'Idle')}</div>
          </div>
        </div>
      `).join('');
    }
  }

  async function syncRoomMessagesFromServer(roomId, forceLoad = false) {
    if (!roomId) return false;
    try {
      const serverMsgs = await api('GET', `/api/conversations/${encodeURIComponent(roomId)}/messages`);
      if (!Array.isArray(serverMsgs) || serverMsgs.length === 0) return false;

      const targetRoom = rooms.find(r => r.id === roomId);
      if (!targetRoom) return false;

      const localMsgs = targetRoom.messages || [];
      const lastServer = serverMsgs[serverMsgs.length - 1];
      const lastLocal = localMsgs[localMsgs.length - 1];

      // Jika forceLoad (saat membuka sesi lintas perangkat) atau server punya pesan baru
      const hasNewReply = forceLoad ||
        serverMsgs.length > localMsgs.length ||
        (lastServer && lastServer.role === 'assistant' && (!lastLocal || lastLocal.role !== 'bot' || lastLocal.text !== lastServer.content));

      if (hasNewReply) {
        const mapped = serverMsgs.map(m => {
          let tu = m.tokenUsage || null;
          if (typeof tu === 'string') {
            try { tu = JSON.parse(tu); } catch (_) { tu = null; }
          }
          if (tu && !tu.model && m.model) tu.model = m.model;
          return {
            role: m.role === 'assistant' ? 'bot' : 'user',
            text: m.content || '',
            source: m.source || (m.role === 'assistant' ? 'bot' : 'web'),
            tokenUsage: tu,
            attachments: Array.isArray(m.attachments) ? m.attachments : []
          };
        });
        targetRoom.messages = mapped;
        targetRoom.loadedFromServer = true;
        saveRooms(rooms);
        return true;
      }
      targetRoom.loadedFromServer = true;
      return false;
    } catch (_) {
      return false;
    }
  }

  async function refreshAllowedSubAgents() {
    if (!activeRoom) return;
    if (allowedSubAgentsState.items.length === 0) {
      allowedSubAgentsState = { status: 'loading', items: [] };
      renderAgentListContainer();
    renderRoleAwareShortcuts();
    }

    const roleIdsParam = (activeRoom.selectedRoles || []).join(',');
    const reqRoomId = activeRoomId;
    try {
      const list = await api(
        'GET',
        `/api/subagents?roleIds=${encodeURIComponent(roleIdsParam)}&sessionId=${encodeURIComponent(reqRoomId)}`
      );
      if (reqRoomId !== activeRoomId) return;
      allowedSubAgentsState = {
        status: 'ready',
        items: Array.isArray(list) ? list : []
      };
    } catch (_) {
      if (reqRoomId !== activeRoomId) return;
      allowedSubAgentsState = { status: 'error', items: [] };
    }
    renderAgentListContainer();
    renderRoleAwareShortcuts();

    const activeBackendAgent = (allowedSubAgentsState.items || []).find(a => a && a.active);
    if (activeBackendAgent) {
      // Backend masih memproses sesi ini — pastikan loading indicator & status sub-agent tetap aktif
      const existing = pendingSessions.get(reqRoomId) || {
        typId: 'typ-' + reqRoomId,
        startedAt: Date.now(),
        streamText: '',
        stepLabel: activeBackendAgent.label || 'Memproses...'
      };
      existing.stepLabel = activeBackendAgent.label || existing.stepLabel || 'Memproses...';
      pendingSessions.set(reqRoomId, existing);
      setSubAgentProcessingUI(true, existing.stepLabel, activeBackendAgent.id);
      setSendDisabled(true);
      if (!document.getElementById(existing.typId)) {
        appendTyping(existing.typId, existing.streamText);
      }
      renderSidebar();
    } else if (pendingSessions.has(reqRoomId)) {
      // Sesi sempat ditandai pending, tapi backend sudah selesai saat user berada di sesi lain
      const synced = await syncRoomMessagesFromServer(reqRoomId);
      if (reqRoomId !== activeRoomId) return;
      if (synced) {
        pendingSessions.delete(reqRoomId);
        setSendDisabled(false);
        setSubAgentProcessingUI(false);
        renderSidebar();
        renderActiveMessages();
      } else {
        // Masih menunggu proses selesai / baru saja mulai -> jaga indikator loading tetap tampil
        const pend = pendingSessions.get(reqRoomId);
        if (pend) {
          setSubAgentProcessingUI(true, pend.stepLabel || 'Memproses...');
          setSendDisabled(true);
          if (!document.getElementById(pend.typId)) {
            appendTyping(pend.typId, pend.streamText);
          }
        }
      }
    }
  }

  // Helper to save current active room messages & update actual timestamp
  function saveActiveRoomMessages(messages) {
    const rIdx = rooms.findIndex(r => r.id === activeRoomId);
    if (rIdx !== -1) {
      rooms[rIdx].messages = messages;
      rooms[rIdx].lastAccessed = Date.now();
      saveRooms(rooms);
    }
  }

  // Helper to save current active room selected roles
  function saveActiveRoomRoles(selectedRids) {
    const rIdx = rooms.findIndex(r => r.id === activeRoomId);
    if (rIdx !== -1) {
      rooms[rIdx].selectedRoles = selectedRids;
      saveRooms(rooms);
    }
  }

  function formatLastAccessed(timestamp) {
    if (!timestamp) return '';
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const diffMs = now - d;
    if (diffMs < 60 * 1000) return 'Baru saja';
    const isToday = d.toDateString() === now.toDateString();
    if (isToday) {
      return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':');
    }
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return 'Kemarin';
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  }

  function renderSidebar() {
    // 1. Sesi Percakapan (Rooms) filtered by search query
    const filteredRooms = sidebarSearchQuery.trim()
      ? rooms.filter(r => {
        const q = sidebarSearchQuery.toLowerCase();
        if (r.name.toLowerCase().includes(q)) return true;
        return (r.messages || []).some(m => (m.text || '').toLowerCase().includes(q));
      })
      : rooms;

    const roomListHtml = filteredRooms.map(r => {
      const timeStr = formatLastAccessed(r.lastAccessed || r.updatedAt);
      const isPendingRoom = pendingSessions.has(r.id);
      return `
      <div class="room-item ${r.id === activeRoomId ? 'active' : ''}" data-room-id="${esc(r.id)}">
        <button type="button" class="room-item-name" data-room-id="${esc(r.id)}" title="${esc(r.name)}">${isPendingRoom ? '<span class="room-pending-dot" title="Sedang memproses..."></span>' : ''}${esc(r.name)}</button>
        <span class="room-time-tag font-mono-tech">${isPendingRoom ? 'Proses...' : esc(timeStr)}</span>
        <div class="room-actions">
          <button type="button" class="room-edit-btn" data-room-id="${esc(r.id)}" aria-label="Ubah nama percakapan ${esc(r.name)}" title="Ubah nama percakapan">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          ${rooms.length > 1 ? `
            <button type="button" class="room-delete-btn" data-room-id="${esc(r.id)}" aria-label="Hapus percakapan ${esc(r.name)}" title="Hapus percakapan">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          ` : ''}
        </div>
      </div>
    `;
    }).join('');

    const mobileDrawerHeader = `
      <div class="sidebar-mobile-header">
        <button type="button" class="sidebar-mobile-close" id="btn-close-mobile-sidebar" aria-label="Tutup menu" title="Tutup menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <img src="/images/logo.png" alt="AMI" class="sidebar-mobile-logo" />
      </div>
    `;

    const mobileQuickLinks = `
      <div class="sidebar-mobile-quicklinks">
        <button type="button" class="sidebar-quick-btn" id="btn-mobile-new-room">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          <span>Percakapan Baru</span>
        </button>
        <button type="button" class="sidebar-quick-btn" id="btn-mobile-dashboard">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
          <span>Dashboard BI</span>
        </button>
      </div>
    `;

    const roomSection = `
      <div class="sb-section" style="flex:1; overflow-y:auto;">
        ${mobileDrawerHeader}
        <div class="sb-head">
          <div class="sb-title">RIWAYAT SESI</div>
          <button class="btn-new-room" id="btn-new-room" title="Percakapan Baru">+</button>
        </div>
        <div class="sidebar-search-wrap ${sidebarSearchQuery ? 'has-val' : ''}">
          <span class="sidebar-search-icon">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </span>
          <input type="text" class="sidebar-search-input" id="sidebar-search-input" placeholder="Cari percakapan..." value="${esc(sidebarSearchQuery)}" />
          <button class="sidebar-search-clear" id="sidebar-search-clear" title="Bersihkan">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        ${mobileQuickLinks}
        <div class="sb-mobile-section-label">Riwayat Sesi</div>
        <div class="room-list" id="room-list">
          ${roomListHtml || '<div style="font-size:11.5px;color:var(--t3);text-align:center;padding:12px 0;">Tidak ditemukan</div>'}
        </div>
      </div>
    `;

    // 2. CRITICAL GUARDRAIL: Role Switcher DIHAPUS SEPENUHNYA!
    // 3. Sub-agents Aktif & Google Workspace Status Pinned Stack di Bawah
    const isGgConnected = Boolean(currentChannelsStatus.google?.connected);
    const ggEmail = currentChannelsStatus.google?.email || 'hr@kodegiri.id';

    const pinnedBottomSection = `
      <div class="sb-pinned-bottom" style="border-top:1px solid var(--border); padding:10px; background:var(--surface); display:flex; flex-direction:column; gap:10px;">
        <!-- Sub-Agent Aktif Card -->
        <div class="sb-section-bottom" style="margin:0;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
            <div class="sb-title" style="font-size:10px; font-weight:700; color:var(--t3); letter-spacing:0.5px;">SUB-AGENT AKTIF</div>
            <span class="subagent-ready-tag" id="subagent-mode-tag" style="font-size:9px; color:var(--t3); font-family:monospace;">READY</span>
          </div>
          <div class="agent-list" id="agent-list" style="margin:0;"></div>
        </div>

        <!-- Google Workspace Status Card -->
        <div class="sidebar-gws-card" id="sidebar-gws-card" style="padding:8px 10px; border-radius:8px; border:1px solid var(--border); background:var(--surface-2); display:flex; flex-direction:column; gap:6px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start;">
            <div style="display:flex; align-items:center; gap:6px; min-width:0;">
              <span style="width:6px; height:6px; border-radius:50%; background:${isGgConnected ? '#10b981' : '#f59e0b'}; flex-shrink:0;"></span>
              <div style="font-size:11px; font-weight:600; color:var(--t1); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Google Workspace</div>
            </div>
            <span class="status-tag ${isGgConnected ? 'status-normal' : 'status-locked'}" style="font-size:9px; padding:2px 5px;">
              ${isGgConnected ? 'SYNCED' : 'OFFLINE'}
            </span>
          </div>
          <div style="font-size:10.5px; color:var(--t3); font-family:monospace; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${isGgConnected ? esc(ggEmail) : 'Belum Terhubung'}
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-sidebar-gws" style="width:100%; font-size:10.5px; padding:4px 8px; justify-content:center;">
            ${isGgConnected ? 'Kelola Integrasi' : 'Hubungkan'}
          </button>
        </div>
      </div>
    `;

    const sidebar = container.querySelector('.chat-sidebar');
    if (sidebar) {
      sidebar.innerHTML = `${roomSection}${pinnedBottomSection}`;
      renderAgentListContainer();
    renderRoleAwareShortcuts();
      attachSidebarHandlers();

      // Bind Google Workspace button
      sidebar.querySelector('#btn-sidebar-gws')?.addEventListener('click', () => {
        openChannelsHubModal('apps');
      });
    }
  }

  function startInlineRename(roomId, hostEl) {
    const targetRoom = rooms.find(r => r.id === roomId);
    if (!targetRoom || !hostEl) return;
    if (hostEl.querySelector('.room-rename-input')) return;

    const prevName = targetRoom.name || 'Percakapan';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'room-rename-input';
    input.maxLength = 100;
    input.value = prevName;
    input.setAttribute('aria-label', 'Nama percakapan baru');

    if (hostEl.tagName === 'BUTTON') {
      hostEl.replaceWith(input);
    } else {
      hostEl.replaceChildren(input);
    }
    input.focus();
    input.select();

    let settled = false;
    const cancel = () => {
      if (settled) return;
      settled = true;
      renderSidebar();
      updateChatHeaderInfo();
    };

    const commit = async () => {
      if (settled) return;
      settled = true;
      const newName = input.value.trim();
      if (!newName || newName === prevName) {
        renderSidebar();
        updateChatHeaderInfo();
        return;
      }

      targetRoom.name = newName;
      saveRooms(rooms);
      renderSidebar();
      updateChatHeaderInfo();

      try {
        await api('PATCH', `/api/conversations/${encodeURIComponent(roomId)}`, { title: newName });
      } catch (err) {
        targetRoom.name = prevName;
        saveRooms(rooms);
        renderSidebar();
        updateChatHeaderInfo();
        toast(err.message || 'Gagal mengubah nama percakapan.', 'error');
      }
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    });
    input.addEventListener('blur', () => {
      commit();
    });
  }

  function attachSidebarHandlers() {
    // Sidebar search input
    const searchInput = document.getElementById('sidebar-search-input');
    const searchClear = document.getElementById('sidebar-search-clear');
    if (searchInput) {
      searchInput.oninput = (e) => {
        sidebarSearchQuery = e.target.value;
        renderSidebar();
        const freshInput = document.getElementById('sidebar-search-input');
        if (freshInput) {
          freshInput.focus();
          freshInput.selectionStart = freshInput.selectionEnd = freshInput.value.length;
        }
      };
      searchInput.onkeydown = (e) => {
        if (e.key === 'Escape') {
          sidebarSearchQuery = '';
          renderSidebar();
        }
      };
    }
    if (searchClear) {
      searchClear.onclick = () => {
        sidebarSearchQuery = '';
        renderSidebar();
      };
    }

    // Mobile drawer controls (Claude-style slide-over)
    const closeMobileDrawer = () => {
      const chatPage = document.querySelector('.chat-page');
      if (chatPage) chatPage.classList.remove('sidebar-open');
    };
    const btnCloseMobile = document.getElementById('btn-close-mobile-sidebar');
    if (btnCloseMobile) btnCloseMobile.onclick = closeMobileDrawer;

    const btnMobileDash = document.getElementById('btn-mobile-dashboard');
    if (btnMobileDash) {
      btnMobileDash.onclick = () => {
        closeMobileDrawer();
        document.getElementById('btn-dash-topbar')?.click();
      };
    }

    // Create new room
    const createNewRoomAction = (e) => {
      if (e) e.stopPropagation();
      const newId = 'sess_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      const name = `Percakapan ${rooms.length + 1}`;
      const nowTs = Date.now();
      rooms.unshift({
        id: newId,
        name: name,
        messages: [],
        selectedRoles: userRoles.map(r => r.id),
        createdAt: nowTs,
        lastAccessed: nowTs
      });
      saveRooms(rooms);
      activeRoomId = newId;
      activeRoom = rooms.find(r => r.id === activeRoomId);
      closeMobileDrawer();
      renderSidebar();
      renderActiveMessages();
      refreshAllowedSubAgents();
      connectSSE();
    };

    const btnNew = document.getElementById('btn-new-room');
    if (btnNew) btnNew.onclick = createNewRoomAction;
    const btnMobileNew = document.getElementById('btn-mobile-new-room');
    if (btnMobileNew) btnMobileNew.onclick = createNewRoomAction;

    // Switch, Rename, or Delete Room
    const rList = document.getElementById('room-list');
    if (rList) {
      rList.ondblclick = (e) => {
        const nameEl = e.target.closest('.room-item-name');
        if (!nameEl) return;
        e.stopPropagation();
        startInlineRename(nameEl.dataset.roomId, nameEl);
      };

      rList.onclick = async (e) => {
        const editBtn = e.target.closest('.room-edit-btn');
        if (editBtn) {
          e.stopPropagation();
          const rid = editBtn.dataset.roomId;
          const row = editBtn.closest('.room-item');
          const nameEl = row ? row.querySelector('.room-item-name') : null;
          startInlineRename(rid, nameEl);
          return;
        }

        const delBtn = e.target.closest('.room-delete-btn');
        if (delBtn) {
          e.stopPropagation();
          const rid = delBtn.dataset.roomId;
          const ok = await confirmDialog({
            title: 'Hapus Percakapan?',
            message: 'Seluruh riwayat pesan di percakapan ini akan dihapus secara permanen.',
            confirmText: 'Hapus Percakapan',
            cancelText: 'Batal',
            type: 'danger'
          });
          if (ok) {
            rooms = rooms.filter(r => r.id !== rid);
            saveRooms(rooms);
            api('DELETE', `/api/conversations/${encodeURIComponent(rid)}`).catch(() => {});
            if (activeRoomId === rid) {
              activeRoomId = rooms[0].id;
              activeRoom = rooms.find(r => r.id === activeRoomId);
            }
            renderSidebar();
            renderActiveMessages();
            refreshAllowedSubAgents();
            connectSSE();
          }
          return;
        }

        const item = e.target.closest('.room-item');
        if (item && !e.target.closest('.room-rename-input')) {
          const rid = item.dataset.roomId;
          if (activeRoomId !== rid) {
            activeRoomId = rid;
            activeRoom = rooms.find(r => r.id === activeRoomId);
            if (activeRoom) {
              activeRoom.lastAccessed = Date.now();
              saveRooms(rooms);
            }
            renderSidebar();
            renderActiveMessages();
            refreshAllowedSubAgents();
            connectSSE();
            if (activeRoom && !activeRoom.loadedFromServer) {
              syncRoomMessagesFromServer(rid, true).then(loaded => {
                if (loaded && activeRoomId === rid) {
                  renderActiveMessages();
                }
              });
            }
          }
          closeMobileDrawer();
        }
      };
    }

    // Toggle Roles
    const roleList = document.getElementById('role-list');
    if (roleList) {
      roleList.onclick = (e) => {
        const item = e.target.closest('.role-item');
        if (!item) return;
        const rid = item.dataset.rid;
        const activeRids = new Set(activeRoom.selectedRoles || []);
        if (activeRids.has(rid)) {
          activeRids.delete(rid);
          item.classList.remove('active');
        } else {
          activeRids.add(rid);
          item.classList.add('active');
        }
        activeRoom.selectedRoles = [...activeRids];
        saveActiveRoomRoles(activeRoom.selectedRoles);
        updateChatHeaderInfo();
        refreshAllowedSubAgents();
      };
    }
  }

  // ── In-Chat Search Engine ──────────────────────────────────
  let searchMatches = [];
  let currentMatchIdx = -1;

  function clearSearchHighlights() {
    const box = document.getElementById('chat-messages');
    if (!box) return;
    const marks = box.querySelectorAll('mark.search-match');
    marks.forEach(mark => {
      const parent = mark.parentNode;
      if (parent) {
        parent.replaceChild(document.createTextNode(mark.textContent), mark);
        parent.normalize();
      }
    });
    box.querySelectorAll('.msg-row.search-active').forEach(r => r.classList.remove('search-active'));
    searchMatches = [];
    currentMatchIdx = -1;
  }

  function performSearch(query) {
    clearSearchHighlights();
    const box = document.getElementById('chat-messages');
    const counter = document.getElementById('chat-search-counter');
    const prevBtn = document.getElementById('btn-search-prev');
    const nextBtn = document.getElementById('btn-search-next');
    const searchWrap = document.getElementById('inline-filter-topbar');

    const cleanQuery = (query || '').trim();
    if (searchWrap) {
      if (cleanQuery) searchWrap.classList.add('has-val');
      else searchWrap.classList.remove('has-val');
    }

    if (!cleanQuery || !box) {
      if (counter) {
        counter.className = 'chat-search-counter';
        counter.textContent = '';
      }
      if (prevBtn) prevBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = true;
      return;
    }

    const msgRows = box.querySelectorAll('.msg-row');
    const lowerQuery = cleanQuery.toLowerCase();

    msgRows.forEach(row => {
      const bubble = row.querySelector('.msg-bubble');
      if (!bubble) return;

      const walker = document.createTreeWalker(bubble, NodeFilter.SHOW_TEXT, null, false);
      const textNodes = [];
      let node;
      while ((node = walker.nextNode())) {
        if (node.parentElement && (
          node.parentElement.closest('.ami-chart-container') ||
          node.parentElement.closest('.msg-token-badge') ||
          node.parentElement.closest('.msg-source-tag') ||
          node.parentElement.closest('.msg-quick-actions') ||
          node.parentElement.closest('.msg-meta-popover')
        )) {
          continue;
        }
        textNodes.push(node);
      }

      textNodes.forEach(tNode => {
        const val = tNode.nodeValue || '';
        const lowerVal = val.toLowerCase();
        if (lowerVal.includes(lowerQuery)) {
          const frag = document.createDocumentFragment();
          let start = 0;
          let idx = lowerVal.indexOf(lowerQuery, start);
          while (idx !== -1) {
            if (idx > start) {
              frag.appendChild(document.createTextNode(val.slice(start, idx)));
            }
            const matchedText = val.slice(idx, idx + cleanQuery.length);
            const mark = document.createElement('mark');
            mark.className = 'search-match';
            mark.textContent = matchedText;
            frag.appendChild(mark);
            searchMatches.push(mark);
            start = idx + cleanQuery.length;
            idx = lowerVal.indexOf(lowerQuery, start);
          }
          if (start < val.length) {
            frag.appendChild(document.createTextNode(val.slice(start)));
          }
          if (tNode.parentNode) {
            tNode.parentNode.replaceChild(frag, tNode);
          }
        }
      });
    });

    const total = searchMatches.length;
    if (total > 0) {
      if (counter) {
        counter.className = 'chat-search-counter has-match';
        counter.textContent = `1/${total}`;
      }
      if (prevBtn) prevBtn.disabled = total <= 1;
      if (nextBtn) nextBtn.disabled = total <= 1;
      currentMatchIdx = 0;
      focusCurrentMatch();
    } else {
      if (counter) {
        counter.className = 'chat-search-counter no-match';
        counter.textContent = '0/0';
      }
      if (prevBtn) prevBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = true;
      currentMatchIdx = -1;
    }
  }

  function focusCurrentMatch() {
    if (searchMatches.length === 0 || currentMatchIdx < 0) return;
    searchMatches.forEach((m, idx) => {
      if (idx === currentMatchIdx) m.classList.add('current');
      else m.classList.remove('current');
    });

    const box = document.getElementById('chat-messages');
    box?.querySelectorAll('.msg-row.search-active').forEach(r => r.classList.remove('search-active'));

    const targetMark = searchMatches[currentMatchIdx];
    if (targetMark) {
      const parentRow = targetMark.closest('.msg-row');
      if (parentRow) parentRow.classList.add('search-active');
      targetMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    const counter = document.getElementById('chat-search-counter');
    if (counter && searchMatches.length > 0) {
      counter.className = 'chat-search-counter has-match';
      counter.textContent = `${currentMatchIdx + 1}/${searchMatches.length}`;
    }
  }

  function navigateSearch(direction) {
    if (searchMatches.length === 0) return;
    const total = searchMatches.length;
    currentMatchIdx = (currentMatchIdx + direction + total) % total;
    focusCurrentMatch();
  }

  function updateChatHeaderInfo() {
    const titleEl = document.getElementById('chat-header-title');
    const rolesEl = document.getElementById('chat-header-roles');
    if (titleEl && activeRoom) {
      titleEl.textContent = activeRoom.name || 'Percakapan';
    }
    if (rolesEl && activeRoom) {
      rolesEl.innerHTML = (activeRoom.selectedRoles || []).map(rid => {
        const r = roles.find(item => item.id === rid);
        return r ? `<span class="chat-role-badge">${esc(r.name)}</span>` : '';
      }).join('');
    }
  }

  function renderActiveMessages() {
    const box = document.getElementById('chat-messages');
    if (!box) return;

    box.innerHTML = '';
    updateChatHeaderInfo();
    const msgs = activeRoom.messages || [];

    if (msgs.length === 0) {
      box.innerHTML = `
        <div class="chat-welcome" id="chat-welcome" style="display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:32px 16px; margin:auto; max-width:640px;">
          <div class="chat-welcome-pill" style="display:inline-flex; align-items:center; gap:6px; padding:4px 12px; border-radius:9999px; background:#EFF6FF; border:1px solid #BFDBFE; color:#1D4ED8; font-size:12px; font-weight:500; margin-bottom:12px;">
            <span style="width:6px; height:6px; border-radius:50%; background:#1D4ED8;"></span>
            <span id="chat-welcome-agent-badge">Agentic Management Intelligence</span>
          </div>
          <h2 style="font-size:24px; font-weight:700; color:#0F172A; margin:0 0 8px; letter-spacing:-0.5px;">Ada yang bisa dibantu hari ini, ${esc(currentUser.name)}?</h2>
          <p style="font-size:13px; color:#64748B; margin:0 0 20px; line-height:1.5;">Kelola rekap kehadiran, susun draf surat administrasi, atau jadwalkan evaluasi tim dalam satu perintah terpadu.</p>
        </div>
      `;
    } else {
      msgs.forEach(m => {
        const row = document.createElement('div');
        row.className = `msg-row ${m.role}${m.isErr ? ' error' : ''}`;
        const contentHtml = m.role === 'user' ? esc(m.text) : formatBotMessage(m.text);
        let sourceBadge = '';
        if (m.source === 'telegram' || m.source === 'telegram_bot') {
          sourceBadge = `<div class="msg-source-tag tg-tag">${getChannelIcon('telegram', 12)} via Telegram</div>`;
        } else if (m.source === 'whatsapp' || m.source === 'whatsapp_bot') {
          sourceBadge = `<div class="msg-source-tag wa-tag">${getChannelIcon('whatsapp', 12)} via WhatsApp</div>`;
        } else if (m.source === 'line' || m.source === 'line_bot') {
          sourceBadge = `<div class="msg-source-tag line-tag">${getChannelIcon('line', 12)} via LINE</div>`;
        } else if (m.source === 'imessage' || m.source === 'imessage_bot') {
          sourceBadge = `<div class="msg-source-tag im-tag">${getChannelIcon('imessage', 12)} via iMessage</div>`;
        }
        let tu = m.tokenUsage;
        if (typeof tu === 'string') {
          try { tu = JSON.parse(tu); } catch (e) { tu = null; }
        }
        const totalT = tu ? Number(tu.totalTokens || (Number(tu.promptTokens || 0) + Number(tu.completionTokens || 0))) : 0;
        
        // Custom instant styled token & model popover (zero native delay, hover + click)
        const promptTok = Number(tu?.promptTokens || 0);
        const compTok = Number(tu?.completionTokens || 0);
        const modelLabel = tu?.model || 'qwen-max';
        const tokenBadge = (m.role === 'bot' && tu && totalT > 0)
          ? `<div class="msg-meta-info-wrap">
              <button type="button" class="msg-meta-info-trigger" aria-label="Detail token dan model">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
              </button>
              <div class="msg-meta-popover" role="tooltip">
                <div class="mmp-head">
                  <span class="mmp-tokens">${totalT.toLocaleString('id-ID')} tokens</span>
                  <span class="mmp-dot">&middot;</span>
                  <span class="mmp-model">${esc(modelLabel)}</span>
                </div>
                <div class="mmp-sub">Prompt: ${promptTok.toLocaleString('id-ID')} &middot; Output: ${compTok.toLocaleString('id-ID')}</div>
              </div>
            </div>`
          : '';

        // Bot message quick action footer (Copy, Regenerate, Export)
        const quickActionsHtml = m.role === 'bot' ? `
          <div class="msg-quick-actions" style="display:flex; align-items:center; justify-content:space-between; margin-top:8px; padding-top:6px; border-top:1px solid var(--border); font-size:11px; color:var(--t3);">
            <div style="display:flex; align-items:center; gap:12px;">
              <button type="button" class="btn-msg-copy" style="background:none; border:none; padding:0; font-size:11px; color:var(--t3); cursor:pointer; display:flex; align-items:center; gap:4px;" title="Salin pesan">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                <span>Copy</span>
              </button>
              <button type="button" class="btn-msg-regen" style="background:none; border:none; padding:0; font-size:11px; color:var(--t3); cursor:pointer; display:flex; align-items:center; gap:4px;" title="Regenerate respons">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
                <span>Regenerate</span>
              </button>
              <button type="button" class="btn-msg-export-gdocs" style="background:none; border:none; padding:0; font-size:11px; color:var(--accent); cursor:pointer; display:flex; align-items:center; gap:4px;" title="Simpan ke Google Docs">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                <span>Export</span>
              </button>
            </div>
            ${tokenBadge}
          </div>
        ` : '';

        const attachmentsHtml = m.role === 'bot' ? renderAttachmentsHtml(m.attachments) : '';
        row.innerHTML = `
          <div class="msg-avatar">${m.role === 'user' ? initials(currentUser.name) : 'AI'}</div>
          <div class="msg-content-wrap">
            <div class="msg-bubble">${contentHtml}${sourceBadge}${quickActionsHtml}</div>
            ${attachmentsHtml}
          </div>
        `;
        box.appendChild(row);
      });
      initDynamicCharts(box);
      box.scrollTop = box.scrollHeight;
    }

    // Restore in-flight typing/streaming animation if this session is still processing
    const pending = pendingSessions.get(activeRoomId);
    if (pending) {
      appendTyping(pending.typId, pending.streamText);
      setSendDisabled(true);
      setSubAgentProcessingUI(true, pending.stepLabel || 'Memproses...');
    } else {
      setSendDisabled(false);
    }

    // Toggle suggestion chips visibility: show only in Empty State (no messages yet & not pending)
    const sugRow = document.getElementById('chat-suggestion-chips-row');
    if (sugRow) {
      sugRow.style.display = (msgs.length === 0 && !pending) ? 'flex' : 'none';
    }

    // If unified inline search has a query, refresh match highlighting
    const searchInput = document.getElementById('inline-filter-input');
    if (searchInput && searchInput.value.trim()) {
      performSearch(searchInput.value);
    }
  }

  // Base markup
  container.innerHTML = `
    <div class="chat-page">
      <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
      <aside class="chat-sidebar"></aside>
      <div class="chat-main">
        <div class="chat-header" id="chat-header">
          <div class="chat-header-info">
            <div class="chat-header-title-wrap">
              <div class="chat-header-title" id="chat-header-title">${esc(activeRoom.name)}</div>
              <button type="button" class="chat-title-edit-btn" id="btn-edit-chat-title" aria-label="Ubah nama percakapan aktif" title="Ubah nama percakapan">Ubah</button>
            </div>
            <div class="chat-header-roles" id="chat-header-roles"></div>
          </div>
        </div>

        <div class="chat-messages-wrap">
          <div class="chat-messages" id="chat-messages"></div>
          <button type="button" class="btn-scroll-bottom" id="btn-scroll-bottom" title="Gulir ke pesan terbaru" aria-label="Gulir ke bawah" style="display:none;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
        </div>

        <!-- 4 Dynamic Role-Aware Suggestion Chips (Empty State only) -->
        <div class="chat-suggestion-chips-row" id="chat-suggestion-chips-row" style="display:flex; gap:8px; overflow-x:auto; padding:6px 16px 2px; max-width:800px; margin:0 auto; width:100%;"></div>

        <!-- Multimodal Input Bar with Attachment, Slash Command, Google Drive context -->
        <div class="chat-input-bar">
          <div class="input-attached-pills-row" id="input-attached-pills-row" style="display:none; gap:6px; flex-wrap:wrap; margin-bottom:6px;">
            <span class="attachment-pill local-pill" id="pill-local-att" style="display:none;">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/></svg>
              <span id="pill-local-name">dokumen_lampiran.xlsx</span>
              <button type="button" id="btn-rm-local-pill" style="border:none;background:none;cursor:pointer;font-weight:bold;margin-left:4px;">&times;</button>
            </span>
            <span class="attachment-pill gdrive-pill" id="pill-gdrive-att" style="display:none;">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
              <span id="pill-gdrive-name">Drive</span>
              <button type="button" id="btn-rm-gdrive-pill" style="border:none;background:none;cursor:pointer;font-weight:bold;margin-left:4px;">&times;</button>
            </span>
          </div>

          <!-- Dynamic Role-Aware Slash Command Popover -->
          <div class="slash-menu-popover" id="slash-menu-popover" style="display:none;">
            <div class="smp-header">Perintah Cepat Sub-Agent</div>
            <div class="smp-list" id="slash-menu-list"></div>
          </div>

          <!-- Google Drive File Picker Popover -->
          <div class="slash-menu-popover gdrive-picker-popover" id="gdrive-picker-popover" style="display:none;">
            <div class="smp-header" style="display:flex;align-items:center;justify-content:space-between;">
              <span>Pilih File Google Drive</span>
              <button type="button" id="btn-close-gdrive-picker" style="border:none;background:none;cursor:pointer;color:var(--t3);font-size:14px;">&times;</button>
            </div>
            <div style="padding:8px 10px;border-bottom:1px solid var(--border);">
              <input type="text" id="gdrive-picker-search" placeholder="Cari nama file di Drive..." style="width:100%;padding:5px 8px;font-size:12px;border:1px solid var(--border);border-radius:6px;background:var(--surface-2);color:var(--t1);outline:none;" />
            </div>
            <div class="smp-list" id="gdrive-picker-list" style="max-height:220px;overflow-y:auto;">
              <div style="padding:14px;text-align:center;font-size:12px;color:var(--t3);">Memuat daftar file Drive...</div>
            </div>
          </div>

          <div class="input-row">
            <textarea class="chat-textarea" id="chat-input" placeholder="Ketik pesan atau perintah (ketik / untuk pintasan)..." rows="1"></textarea>
            <button class="send-btn" id="send-btn" title="Kirim pesan">
              <svg viewBox="0 0 24 24"><path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/></svg>
            </button>
          </div>

          <!-- Composer Toolbar -->
          <div class="composer-toolbar">
            <div class="composer-tools-left">
              <button type="button" class="btn-composer-tool" id="btn-attach-file" title="Lampirkan File Lokal (PDF, XLSX, CSV, DOCX, TXT)">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                <span>Lampirkan</span>
              </button>
              <input type="file" id="composer-hidden-file-input" style="display:none;" accept=".pdf,.xlsx,.xls,.csv,.docx,.txt,.md" />

              <button type="button" class="btn-composer-tool" id="btn-slash-tool" title="Pintasan Perintah (/)">
                <span style="font-family:monospace; font-weight:bold;">/</span>
                <span>Perintah</span>
              </button>

              <button type="button" class="btn-composer-tool" id="btn-gdrive-context" title="Pilih File dari Google Drive">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                <span>Google Drive</span>
              </button>
            </div>

            <div class="chat-hint">Enter ↵ kirim &middot; Shift+Enter baris baru</div>
          </div>

          <!-- Claude-style Bottom Footer: Disclaimer + Active Sub-Agent Pill -->
          <div class="composer-subagent-footer">
            <span class="composer-disclaimer">AMI dapat membuat kesalahan. Periksa data penting.</span>
            <div class="composer-subagent-wrap">
              <button type="button" class="composer-subagent-pill" id="composer-subagent-pill" title="Lihat daftar Sub-Agent aktif">
                <span class="csa-dot" id="composer-subagent-dot"></span>
                <span class="csa-name" id="composer-subagent-name">AMI Agent</span>
                <span class="csa-state" id="composer-subagent-state">Idle</span>
                <svg class="csa-chevron" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>
              </button>
              <div class="composer-subagent-popover" id="composer-subagent-popover" style="display:none;">
                <div class="csa-pop-header">SUB-AGENT AKTIF</div>
                <div class="csa-pop-list" id="composer-subagent-popover-list"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  renderSidebar();
  renderRoleAwareShortcuts();
  renderActiveMessages();
  refreshAllowedSubAgents();
  if (activeRoom && !activeRoom.loadedFromServer) {
    syncRoomMessagesFromServer(activeRoomId, true).then(loaded => {
      if (loaded) renderActiveMessages();
    });
  }

  const btnEditChatTitle = document.getElementById('btn-edit-chat-title');
  if (btnEditChatTitle) {
    btnEditChatTitle.onclick = () => {
      const titleEl = document.getElementById('chat-header-title');
      if (titleEl && activeRoomId) {
        startInlineRename(activeRoomId, titleEl);
      }
    };
  }

  // Authenticated Blob download handler for generated documents & Quick Actions
  const chatMessagesEl = document.getElementById('chat-messages');
  if (chatMessagesEl) {
    chatMessagesEl.addEventListener('click', async (e) => {
      // 0. Toggle token & model metadata popover on click
      const metaBtn = e.target.closest('.msg-meta-info-trigger');
      if (metaBtn) {
        e.stopPropagation();
        const wrap = metaBtn.closest('.msg-meta-info-wrap');
        if (wrap) {
          const isOpen = wrap.classList.contains('is-open');
          document.querySelectorAll('.msg-meta-info-wrap.is-open').forEach(w => w.classList.remove('is-open'));
          if (!isOpen) wrap.classList.add('is-open');
        }
        return;
      }

      // 1. Copy message
      const copyBtn = e.target.closest('.btn-msg-copy');
      if (copyBtn) {
        const bubble = copyBtn.closest('.msg-bubble');
        if (bubble) {
          const txt = bubble.innerText.replace(/Copy\s*Regenerate\s*Export.*/s, '').trim();
          await navigator.clipboard.writeText(txt);
          toast('Teks berhasil disalin ke clipboard!', 'success');
        }
        return;
      }

      // 2. Regenerate message
      const regenBtn = e.target.closest('.btn-msg-regen');
      if (regenBtn) {
        toast('Mengirim ulang permintaan ke sub-agent...', 'info');
        const msgs = activeRoom.messages || [];
        const lastUserMsg = [...msgs].reverse().find(m => m.role === 'user');
        if (lastUserMsg) {
          ta.value = lastUserMsg.text;
          send();
        }
        return;
      }

      // 3. Export to Google Docs
      const gdocsBtn = e.target.closest('.btn-msg-export-gdocs');
      if (gdocsBtn) {
        if (!currentChannelsStatus.google?.connected) {
          toast('Hubungkan Google Workspace terlebih dahulu untuk ekspor ke Google Docs.', 'info');
          openChannelsHubModal('apps');
          return;
        }
        const bubble = gdocsBtn.closest('.msg-bubble');
        const txt = bubble ? bubble.innerText.replace(/Copy\s*Regenerate\s*Export.*/s, '').trim() : '';
        gdocsBtn.disabled = true;
        toast('Menyimpan ke Google Docs (/AMI Reports)...', 'info');
        try {
          const res = await api('POST', '/api/google/docs/export', {
            title: activeRoom.name || 'Laporan AMI',
            content: txt
          });
          if (res.url) {
            toast('Berhasil disimpan di Google Docs!', 'success');
            window.open(res.url, '_blank');
          }
        } catch (err) {
          toast(err.message || 'Gagal menyimpan ke Google Docs', 'error');
        } finally {
          gdocsBtn.disabled = false;
        }
        return;
      }

      // 3b. Direct Save to Google Docs / Sheets from .doc-card
      const docGwsBtn = e.target.closest('.doc-gws-btn');
      if (docGwsBtn && !docGwsBtn.disabled) {
        if (!currentChannelsStatus.google?.connected) {
          toast('Hubungkan Google Workspace terlebih dahulu untuk menyimpan ke Google Drive.', 'info');
          openChannelsHubModal('apps');
          return;
        }
        const docId = docGwsBtn.dataset.docId;
        const docTitle = docGwsBtn.dataset.docTitle || activeRoom?.name || 'Dokumen AMI';
        const target = docGwsBtn.dataset.gwsTarget === 'sheets' ? 'sheets' : 'docs';
        const origLabel = docGwsBtn.textContent;
        docGwsBtn.disabled = true;
        docGwsBtn.textContent = 'Menyimpan...';
        try {
          const endpoint = target === 'sheets' ? '/api/google/sheets/export' : '/api/google/docs/export';
          const res = await api('POST', endpoint, { documentId: docId, title: docTitle });
          if (res && res.url) {
            toast(`Berhasil disimpan ke Google ${target === 'sheets' ? 'Sheets' : 'Docs'}!`, 'success');
            window.open(res.url, '_blank');
          }
        } catch (err) {
          toast(err.message || 'Gagal mengekspor dokumen ke Google Workspace.', 'error');
        } finally {
          docGwsBtn.disabled = false;
          docGwsBtn.textContent = origLabel;
        }
        return;
      }

      // 4. Download file
      const btn = e.target.closest('.doc-download-btn');
      if (!btn || btn.disabled) return;

      const docId = btn.dataset.docId;
      const fallbackName = btn.dataset.filename || 'dokumen';
      if (!docId) return;

      btn.disabled = true;
      btn.textContent = 'Mengunduh...';
      try {
        const res = await fetch(`/api/exports/${encodeURIComponent(docId)}/download`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        if (!res.ok) {
          let errMsg = 'Dokumen tidak ditemukan atau akses ditolak.';
          try {
            const errJson = await res.json();
            if (errJson && errJson.error) errMsg = errJson.error;
          } catch (_) {}
          throw new Error(errMsg);
        }

        const disposition = res.headers.get('Content-Disposition') || '';
        const nameMatch = disposition.match(/filename="?([^"]+)"?/i);
        const targetFilename = nameMatch ? nameMatch[1] : fallbackName;

        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = targetFilename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      } catch (err) {
        toast(err.message || 'Gagal mengunduh dokumen.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Unduh';
      }
    });
  }

  // Setup unified inline search bar event listeners (⌘K / ⌘F)
  const chatSearchInput = document.getElementById('inline-filter-input');
  const btnSearchPrev = document.getElementById('btn-search-prev');
  const btnSearchNext = document.getElementById('btn-search-next');
  const btnEscFilterTop = document.getElementById('btn-esc-filter');
  const inlineFilterBarTop = document.getElementById('inline-filter-topbar');

  if (chatSearchInput) {
    chatSearchInput.oninput = (e) => {
      performSearch(e.target.value);
    };
    chatSearchInput.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) navigateSearch(-1);
        else navigateSearch(1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        chatSearchInput.value = '';
        performSearch('');
        if (inlineFilterBarTop) inlineFilterBarTop.style.display = 'none';
      }
    };
  }

  if (btnEscFilterTop) {
    btnEscFilterTop.onclick = () => {
      if (chatSearchInput) chatSearchInput.value = '';
      performSearch('');
      if (inlineFilterBarTop) inlineFilterBarTop.style.display = 'none';
    };
  }

  if (btnSearchPrev) btnSearchPrev.onclick = () => navigateSearch(-1);
  if (btnSearchNext) btnSearchNext.onclick = () => navigateSearch(1);

  // Global shortcut for search (Ctrl+F / Cmd+F)
  const handleGlobalSearchKeydown = (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
      const chatPage = document.getElementById('page-chatbot');
      if (chatPage && chatPage.classList.contains('active')) {
        e.preventDefault();
        if (inlineFilterBarTop) inlineFilterBarTop.style.display = 'block';
        if (chatSearchInput) {
          chatSearchInput.focus();
          chatSearchInput.select();
        }
      }
    }
  };
  window.removeEventListener('keydown', window._amiChatSearchHandler);
  window._amiChatSearchHandler = handleGlobalSearchKeydown;
  window.addEventListener('keydown', handleGlobalSearchKeydown);

  // Close sidebar on mobile when tapping backdrop
  const backdrop = document.getElementById('sidebar-backdrop');
  if (backdrop) {
    backdrop.onclick = () => {
      const chatPage = document.querySelector('.chat-page');
      if (chatPage) chatPage.classList.remove('sidebar-open');
    };
  }

  // Claude-style bottom Sub-Agent pill popover toggle
  const csaPill = document.getElementById('composer-subagent-pill');
  const csaPop = document.getElementById('composer-subagent-popover');
  if (csaPill && csaPop) {
    csaPill.onclick = (e) => {
      e.stopPropagation();
      const isOpen = csaPop.style.display === 'block';
      csaPop.style.display = isOpen ? 'none' : 'block';
    };
    document.addEventListener('click', (e) => {
      if (!csaPop.contains(e.target) && !csaPill.contains(e.target)) {
        csaPop.style.display = 'none';
      }
    });
  }

  // Scroll-to-bottom floating button
  const btnScrollBottom = document.getElementById('btn-scroll-bottom');
  if (chatMessagesEl && btnScrollBottom) {
    const syncScrollBtn = () => {
      const distFromBottom = chatMessagesEl.scrollHeight - chatMessagesEl.scrollTop - chatMessagesEl.clientHeight;
      btnScrollBottom.style.display = distFromBottom > 180 ? 'flex' : 'none';
    };
    chatMessagesEl.addEventListener('scroll', syncScrollBtn, { passive: true });
    btnScrollBottom.onclick = () => {
      chatMessagesEl.scrollTo({ top: chatMessagesEl.scrollHeight, behavior: 'smooth' });
    };
  }

  /* Textarea auto-resize & keybinds */
  const ta = document.getElementById('chat-input');
  const slashPopover = document.getElementById('slash-menu-popover');

  // Slash commands popover toggle
  const btnSlashTool = document.getElementById('btn-slash-tool');
  if (btnSlashTool && slashPopover) {
    btnSlashTool.onclick = (e) => {
      e.stopPropagation();
      const gdPop = document.getElementById('gdrive-picker-popover');
      if (gdPop) gdPop.style.display = 'none';
      const isShow = slashPopover.style.display === 'block';
      slashPopover.style.display = isShow ? 'none' : 'block';
    };
    document.addEventListener('click', (e) => {
      if (slashPopover.style.display === 'block' && !slashPopover.contains(e.target) && !btnSlashTool.contains(e.target)) {
        slashPopover.style.display = 'none';
      }
    });
  }

  // Real Local File Upload & Text Extraction (PDF, DOCX, XLSX, CSV, TXT)
  const btnAttach = document.getElementById('btn-attach-file');
  const hiddenFileInput = document.getElementById('composer-hidden-file-input');
  const attachedPillsRow = document.getElementById('input-attached-pills-row');
  const localPill = document.getElementById('pill-local-att');
  const localName = document.getElementById('pill-local-name');
  const btnRmLocal = document.getElementById('btn-rm-local-pill');
  const gdrivePill = document.getElementById('pill-gdrive-att');
  const gdriveNameEl = document.getElementById('pill-gdrive-name');
  const btnRmGdrive = document.getElementById('btn-rm-gdrive-pill');

  function syncAttachmentPillsRow() {
    if (!attachedPillsRow) return;
    const hasAny = Boolean(activeLocalAttachment || activeDriveAttachment);
    attachedPillsRow.style.display = hasAny ? 'flex' : 'none';
  }

  function clearComposerAttachments() {
    activeLocalAttachment = null;
    activeDriveAttachment = null;
    if (localPill) localPill.style.display = 'none';
    if (gdrivePill) gdrivePill.style.display = 'none';
    if (hiddenFileInput) hiddenFileInput.value = '';
    syncAttachmentPillsRow();
  }

  if (btnAttach && hiddenFileInput) {
    btnAttach.onclick = () => hiddenFileInput.click();
    hiddenFileInput.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) {
        toast('Ukuran file maksimal 10 MB.', 'error');
        hiddenFileInput.value = '';
        return;
      }

      if (localName) localName.textContent = `Memproses ${file.name}...`;
      if (localPill) localPill.style.display = 'inline-flex';
      if (attachedPillsRow) attachedPillsRow.style.display = 'flex';

      try {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/chat/upload-attachment', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: fd
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal memproses file lampiran.');

        activeLocalAttachment = {
          source: 'upload',
          name: data.filename || file.name,
          content: data.extractedText
        };
        if (localName) localName.textContent = activeLocalAttachment.name;
        toast(`File "${activeLocalAttachment.name}" siap dibaca oleh AMI.`, 'success');
      } catch (err) {
        activeLocalAttachment = null;
        if (localPill) localPill.style.display = 'none';
        hiddenFileInput.value = '';
        syncAttachmentPillsRow();
        toast(err.message || 'Gagal melampirkan file.', 'error');
      }
    };
  }

  if (btnRmLocal) {
    btnRmLocal.onclick = () => {
      activeLocalAttachment = null;
      if (localPill) localPill.style.display = 'none';
      if (hiddenFileInput) hiddenFileInput.value = '';
      syncAttachmentPillsRow();
    };
  }

  // Real Google Drive File Picker Popover
  const btnGdrive = document.getElementById('btn-gdrive-context');
  const gdrivePopover = document.getElementById('gdrive-picker-popover');
  const gdriveListEl = document.getElementById('gdrive-picker-list');
  const gdriveSearchEl = document.getElementById('gdrive-picker-search');
  const btnCloseGdrivePicker = document.getElementById('btn-close-gdrive-picker');

  async function loadDrivePickerFiles(query = '') {
    if (!gdriveListEl) return;
    gdriveListEl.innerHTML = `<div style="padding:14px;text-align:center;font-size:12px;color:var(--t3);">Memuat daftar file Drive...</div>`;
    try {
      const qs = query ? `?q=${encodeURIComponent(query)}&limit=15` : '?limit=15';
      const data = await api('GET', `/api/google/drive/files${qs}`);
      const files = Array.isArray(data.files) ? data.files : [];
      if (files.length === 0) {
        gdriveListEl.innerHTML = `<div style="padding:14px;text-align:center;font-size:12px;color:var(--t3);">Tidak ada file ditemukan di Google Drive.</div>`;
        return;
      }
      gdriveListEl.innerHTML = files.map(f => {
        const mime = f.mimeType || '';
        const tag = mime.includes('spreadsheet') ? 'SHEETS'
          : mime.includes('document') ? 'DOCS'
          : mime.includes('presentation') ? 'SLIDES'
          : mime.includes('folder') ? 'FOLDER' : 'FILE';
        return `
          <button type="button" class="smp-item gdrive-file-opt" data-file-id="${esc(f.id)}" data-file-name="${esc(f.name)}" data-mime="${esc(mime)}">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:250px;color:var(--t1);font-weight:500;">${esc(f.name)}</span>
            <code style="font-size:10px;">${tag}</code>
          </button>
        `;
      }).join('');

      gdriveListEl.querySelectorAll('.gdrive-file-opt').forEach(opt => {
        opt.onclick = async () => {
          const fid = opt.dataset.fileId;
          const fname = opt.dataset.fileName;
          const fmime = opt.dataset.mime || '';
          if (fmime.includes('folder')) {
            toast('Pilih file dokumen/spreadsheet, bukan folder.', 'info');
            return;
          }
          if (gdrivePopover) gdrivePopover.style.display = 'none';
          if (gdriveNameEl) gdriveNameEl.textContent = `Memuat ${fname}...`;
          if (gdrivePill) gdrivePill.style.display = 'inline-flex';
          if (attachedPillsRow) attachedPillsRow.style.display = 'flex';
          try {
            const fileData = await api('GET', `/api/google/drive/files/${encodeURIComponent(fid)}/content`);
            activeDriveAttachment = {
              source: 'gdrive',
              name: fileData.name || fname,
              content: fileData.content
            };
            if (gdriveNameEl) gdriveNameEl.textContent = `Drive: ${activeDriveAttachment.name}`;
            toast(`Konteks Drive "${activeDriveAttachment.name}" berhasil ditautkan.`, 'success');
          } catch (err) {
            activeDriveAttachment = null;
            if (gdrivePill) gdrivePill.style.display = 'none';
            syncAttachmentPillsRow();
            toast(err.message || 'Gagal membaca isi file Google Drive.', 'error');
          }
        };
      });
    } catch (err) {
      gdriveListEl.innerHTML = `<div style="padding:14px;text-align:center;font-size:12px;color:var(--red);">${esc(err.message || 'Gagal memuat file Drive')}</div>`;
    }
  }

  if (btnGdrive) {
    btnGdrive.onclick = (e) => {
      e.stopPropagation();
      if (!currentChannelsStatus.google?.connected) {
        toast('Hubungkan Google Workspace terlebih dahulu untuk akses Google Drive.', 'info');
        openChannelsHubModal('apps');
        return;
      }
      if (slashPopover) slashPopover.style.display = 'none';
      if (gdrivePopover) {
        const isShow = gdrivePopover.style.display === 'block';
        gdrivePopover.style.display = isShow ? 'none' : 'block';
        if (!isShow) {
          loadDrivePickerFiles(gdriveSearchEl?.value.trim() || '');
          gdriveSearchEl?.focus();
        }
      }
    };
  }

  if (btnCloseGdrivePicker && gdrivePopover) {
    btnCloseGdrivePicker.onclick = () => { gdrivePopover.style.display = 'none'; };
  }
  if (gdriveSearchEl) {
    let gdDebounce = null;
    gdriveSearchEl.oninput = () => {
      clearTimeout(gdDebounce);
      gdDebounce = setTimeout(() => loadDrivePickerFiles(gdriveSearchEl.value.trim()), 300);
    };
  }
  document.addEventListener('click', (e) => {
    if (gdrivePopover && gdrivePopover.style.display === 'block' && !gdrivePopover.contains(e.target) && !btnGdrive?.contains(e.target)) {
      gdrivePopover.style.display = 'none';
    }
  });

  if (btnRmGdrive) {
    btnRmGdrive.onclick = () => {
      activeDriveAttachment = null;
      if (gdrivePill) gdrivePill.style.display = 'none';
      syncAttachmentPillsRow();
    };
  }

  ta.addEventListener('input', () => {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
    if (slashPopover) {
      if (ta.value === '/') slashPopover.style.display = 'block';
      else if (!ta.value.startsWith('/')) slashPopover.style.display = 'none';
    }
  });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!pendingSessions.has(activeRoomId)) send();
    }
  });
  document.getElementById('send-btn').onclick = () => {
    if (pendingSessions.has(activeRoomId)) {
      stopActiveGeneration();
    } else {
      send();
    }
  };

  connectSSE();

  async function stopActiveGeneration() {
    const targetRoomId = activeRoomId;
    const pend = pendingSessions.get(targetRoomId);
    if (!pend) return;

    try {
      await api('POST', '/api/chat/stop', { sessionId: targetRoomId });
    } catch (_) {}

    pendingSessions.delete(targetRoomId);
    removeEl(pend.typId);
    setSendDisabled(false);
    setSubAgentProcessingUI(false);

    if (pend.streamText && pend.streamText.trim()) {
      const targetRoom = rooms.find(r => r.id === targetRoomId);
      if (targetRoom) {
        const updated = [...(targetRoom.messages || []), {
          role: 'bot',
          text: `${pend.streamText.trim()}\n\n*(Generasi dihentikan oleh pengguna)*`,
          source: 'bot'
        }];
        targetRoom.messages = updated;
        saveRooms(rooms);
      }
    }
    renderSidebar();
    renderActiveMessages();
    toast('Proses dihentikan.', 'info');
  }

  /* ── Send ── */
  async function send() {
    const msg = ta.value.trim();
    if (!msg) return;

    const targetRoomId = activeRoomId;
    const targetRoom = rooms.find(r => r.id === targetRoomId);
    if (!targetRoom) return;

    document.getElementById('chat-welcome')?.remove();

    // Auto-title sesi baru dari pesan pertama jika masih menggunakan nama default
    const isFirstMessage = (targetRoom.messages || []).length === 0;
    if (isFirstMessage && isDefaultRoomTitle(targetRoom.name)) {
      const autoTitle = buildClientAutoTitle(msg);
      targetRoom.name = autoTitle;
      api('PATCH', `/api/conversations/${encodeURIComponent(targetRoomId)}`, { title: autoTitle }).catch(() => {});
    }

    const attachedContext = [];
    if (activeLocalAttachment) attachedContext.push(activeLocalAttachment);
    if (activeDriveAttachment) attachedContext.push(activeDriveAttachment);

    const typId = 'typ-' + targetRoomId;
    pendingSessions.set(targetRoomId, {
      typId,
      startedAt: Date.now(),
      streamText: '',
      stepLabel: 'Menganalisis permintaan...'
    });

    // Add to state and UI
    const attachmentNote = attachedContext.length > 0
      ? `\n\n[Lampiran: ${attachedContext.map(a => a.name).join(', ')}]`
      : '';
    const updatedMsgs = [...(targetRoom.messages || []), { role: 'user', text: msg + attachmentNote }];
    targetRoom.messages = updatedMsgs;
    targetRoom.loadedFromServer = true;
    saveActiveRoomMessages(updatedMsgs);
    clearComposerAttachments();
    renderSidebar();
    renderActiveMessages();

    ta.value = ''; ta.style.height = 'auto';

    try {
      await api('POST', '/api/chat/send', {
        message: msg,
        sessionId: targetRoomId,
        selectedRoles: targetRoom.selectedRoles || [],
        attachedContext
      });
    } catch (err) {
      pendingSessions.delete(targetRoomId);
      const errMsgs = [...(targetRoom.messages || []), { role: 'bot', text: 'Gagal mengirim: ' + err.message, isErr: true }];
      targetRoom.messages = errMsgs;
      targetRoom.lastAccessed = Date.now();
      saveRooms(rooms);
      renderSidebar();
      if (activeRoomId === targetRoomId) {
        removeEl(typId);
        setSubAgentProcessingUI(false);
        renderActiveMessages();
      }
    }

    // Fallback timeout (90s)
    setTimeout(() => {
      const pend = pendingSessions.get(targetRoomId);
      if (pend && pend.typId === typId && Date.now() - pend.startedAt >= 89000) {
        pendingSessions.delete(targetRoomId);
        renderSidebar();
        if (activeRoomId === targetRoomId) {
          removeEl(typId);
          setSendDisabled(false);
          setSubAgentProcessingUI(false);
        }
      }
    }, 90000);
  }

  function setSendDisabled(isProcessing) {
    const btn = document.getElementById('send-btn');
    if (!btn) return;
    btn.disabled = false;
    btn.classList.toggle('is-stop-mode', !!isProcessing);
    if (isProcessing) {
      btn.title = 'Hentikan proses generasi';
      btn.setAttribute('aria-label', 'Hentikan proses');
      btn.innerHTML = `<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`;
    } else {
      btn.title = 'Kirim pesan';
      btn.setAttribute('aria-label', 'Kirim pesan');
      btn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/></svg>`;
    }
  }

  function appendTyping(id, partialText = '') {
    const box = document.getElementById('chat-messages');
    if (!box) return;
    document.getElementById(id)?.remove();
    const row = document.createElement('div');
    row.className = 'msg-row bot';
    row.id = id;
    const bubbleContent = partialText
      ? (typeof marked !== 'undefined' ? marked.parse(partialText) : esc(partialText))
      : '<div class="typing-dots"><span></span><span></span><span></span></div>';
    row.innerHTML = `
      <div class="msg-avatar">AI</div>
      <div class="msg-bubble">${bubbleContent}</div>
    `;
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
  }

  function removeEl(id) {
    document.getElementById(id)?.remove();
  }

  /* ── SSE ── */
  function connectSSE() {
    if (sseSource) {
      sseSource.close();
      sseSource = null;
    }
    sseSource = new EventSource(`/api/chat/events?sessionId=${activeRoomId}&token=${encodeURIComponent(token)}`);
    sseSource.onmessage = (e) => {
      const data = JSON.parse(e.data);
      if (data.type === 'agents') {
        if (data.sessionId && data.sessionId !== activeRoomId) return;
        const activeEvt = (data.agents || []).find(a => a && a.active);
        if (activeEvt) {
          const pend = pendingSessions.get(activeRoomId) || {
            typId: 'typ-' + activeRoomId,
            startedAt: Date.now(),
            streamText: '',
            stepLabel: activeEvt.label || 'Memproses...'
          };
          pend.stepLabel = activeEvt.label || pend.stepLabel || 'Memproses...';
          pendingSessions.set(activeRoomId, pend);
        }
        updateAgents(data.agents || []);
      }
      if (data.type === 'chat_incoming') {
        // Skenario 2: Omnichannel incoming message from Telegram
        document.getElementById('chat-welcome')?.remove();
        const updatedMsgs = [...(activeRoom.messages || []), { role: 'user', text: data.message, source: data.source || 'telegram' }];
        activeRoom.messages = updatedMsgs;
        saveActiveRoomMessages(updatedMsgs);
        renderActiveMessages();
        appendTyping('typ-tg-' + Date.now());
      }
      if (data.type === 'delta') {
        if (data.sessionId && data.sessionId !== activeRoomId) return;
        const fullStream = data.fullText || data.delta || '';
        const pend = pendingSessions.get(activeRoomId) || {
          typId: 'typ-' + activeRoomId,
          startedAt: Date.now(),
          streamText: '',
          stepLabel: 'Menyusun jawaban...'
        };
        pend.streamText = fullStream;
        pendingSessions.set(activeRoomId, pend);

        let typingBubble = document.querySelector('[id^="typ-"] .msg-bubble');
        if (!typingBubble) {
          appendTyping(pend.typId, fullStream);
          return;
        }
        if (typeof marked !== 'undefined') {
          typingBubble.innerHTML = marked.parse(fullStream);
        } else {
          typingBubble.textContent = fullStream;
        }
        const box = document.getElementById('chat-messages');
        if (box) box.scrollTop = box.scrollHeight;
      }
      if (data.type === 'stopped') {
        if (data.sessionId && data.sessionId !== activeRoomId) return;
        pendingSessions.delete(activeRoomId);
        document.querySelectorAll('[id^="typ-"]').forEach(el => el.remove());
        setSendDisabled(false);
        setSubAgentProcessingUI(false);
        renderSidebar();
        return;
      }
      if (data.type === 'message') {
        const isOmnichannelReply = ['telegram_bot', 'whatsapp_bot', 'line_bot', 'imessage_bot'].includes(data.source);
        if (!isOmnichannelReply && data.sessionId && data.sessionId !== activeRoomId) return;
        pendingSessions.delete(activeRoomId);
        if (data.sessionId) pendingSessions.delete(data.sessionId);
        document.querySelectorAll('[id^="typ-"]').forEach(el => el.remove());
        setSendDisabled(false);
        setSubAgentProcessingUI(false);

        const newMsgText = data.error || data.message;
        const isErr = !!data.error;

        const updatedMsgs = [
          ...(activeRoom.messages || []),
          {
            role: 'bot',
            text: newMsgText,
            isErr,
            source: data.source || 'bot',
            tokenUsage: data.tokenUsage || null,
            attachments: Array.isArray(data.attachments) ? data.attachments : []
          }
        ];
        activeRoom.messages = updatedMsgs;
        saveActiveRoomMessages(updatedMsgs);
        renderSidebar();
        renderActiveMessages();
      }
      if (data.type === 'telegram_linked') {
        toast(`🎉 Telegram (${data.telegramUsername || ''}) berhasil terhubung!`, 'success');
        refreshChannelsStatus();
      }
      if (data.type === 'telegram_unlinked') {
        toast('Sambungan Telegram telah diputus.', 'info');
        refreshChannelsStatus();
      }
      if (data.type === 'whatsapp_linked') {
        toast(`🎉 WhatsApp (${data.whatsappPhone || ''}) berhasil terhubung!`, 'success');
        refreshChannelsStatus();
      }
      if (data.type === 'whatsapp_unlinked') {
        toast('Sambungan WhatsApp telah diputus.', 'info');
        refreshChannelsStatus();
      }
      if (data.type === 'line_linked') {
        toast(`🎉 LINE (${data.lineDisplayName || ''}) berhasil terhubung!`, 'success');
        refreshChannelsStatus();
      }
      if (data.type === 'line_unlinked') {
        toast('Sambungan LINE telah diputus.', 'info');
        refreshChannelsStatus();
      }
      if (data.type === 'imessage_linked') {
        toast(`🎉 iMessage (${data.imessageHandle || ''}) berhasil terhubung!`, 'success');
        refreshChannelsStatus();
      }
      if (data.type === 'imessage_unlinked') {
        toast('Sambungan iMessage telah diputus.', 'info');
        refreshChannelsStatus();
      }
    };
  }

  function setSubAgentProcessingUI(isBusy, stepLabel = 'Memproses...', targetAgentId = null) {
    const modeTag = document.getElementById('subagent-mode-tag');
    if (modeTag) {
      modeTag.textContent = isBusy ? 'RUNNING' : 'READY';
      modeTag.classList.toggle('is-running', !!isBusy);
    }

    const items = allowedSubAgentsState.items || [];
    if (items.length === 0) return;

    let matchedAny = false;
    items.forEach((item, idx) => {
      const isMatch = targetAgentId
        ? (item.id === targetAgentId || item.slug === targetAgentId)
        : (idx === 0);
      if (isMatch) matchedAny = true;
      const shouldBeActive = isBusy && isMatch;
      item.active = shouldBeActive;
      item.label = shouldBeActive ? (stepLabel || 'Memproses...') : '';

      const el = document.getElementById(`ag-${item.id}`);
      const lbl = document.getElementById(`ag-lbl-${item.id}`);
      if (el) el.classList.toggle('active', shouldBeActive);
      if (lbl) lbl.textContent = shouldBeActive ? (stepLabel || 'Memproses...') : 'Idle';
    });

    // Fallback: jika event datang dari supervisor atau slug lain saat proses berlangsung, aktifkan sub-agent utama
    if (isBusy && targetAgentId && !matchedAny && items[0]) {
      const first = items[0];
      first.active = true;
      first.label = stepLabel || 'Memproses...';
      const el = document.getElementById(`ag-${first.id}`);
      const lbl = document.getElementById(`ag-lbl-${first.id}`);
      if (el) el.classList.add('active');
      if (lbl) lbl.textContent = stepLabel || 'Memproses...';
    }

    syncComposerSubAgentBar();
  }

  function updateAgents(agents) {
    const list = Array.isArray(agents) ? agents : [];
    const activeEvent = list.find(a => a && a.active);
    if (activeEvent) {
      setSubAgentProcessingUI(true, activeEvent.label || 'Memproses...', activeEvent.id || activeEvent.slug);
    } else if (list.length > 0) {
      // Hanya reset ke Idle jika tidak ada typing bubble aktif atau semua agent secara eksplisit dimatikan
      const stillTyping = Boolean(document.querySelector('[id^="typ-"]'));
      if (!stillTyping) {
        setSubAgentProcessingUI(false);
      }
    }
  }
}

/* ════════════════════════════════════════════════════════════════════════════
   USERS PAGE
════════════════════════════════════════════════════════════════════════════ */
async function renderUsersPage() {
  const c = document.getElementById('page-users');
  c.innerHTML = `<div class="admin-page"><div style="color:var(--t3);font-size:13px;margin:auto">Memuat data...</div></div>`;

  let users = [], roles = [];
  try {
    [users, roles] = await Promise.all([api('GET', '/api/users'), api('GET', '/api/roles')]);
  } catch (e) { toast(e.message, 'error'); }

  const rows = users.map(u => {
    const roleNames = (u.assignedRoles || [])
      .map(rid => roles.find(r => r.id === rid)?.name).filter(Boolean);
    const actions = u.role !== 'superadmin'
      ? `<button class="btn btn-ghost btn-sm" data-act="edit" data-id="${u.id}">Edit</button>
         <button class="btn btn-danger btn-sm" data-act="del" data-id="${u.id}" data-name="${esc(u.name)}">Hapus</button>`
      : `<span style="color:var(--t3);font-size:12px">Dilindungi sistem</span>`;

    const channelPills = [];
    if (u.telegramChatId || u.telegram_chat_id) {
      const tgUser = u.telegramUsername || u.telegram_username || 'Terhubung';
      channelPills.push(`<span class="channel-pill linked tg" title="Telegram: ${esc(tgUser)}">${getChannelIcon('telegram', 13)} ${esc(tgUser)} <button class="btn-unlink-channel" data-act="unlink-tg" data-id="${u.id}" data-name="${esc(u.name)}" title="Putus Sambungan Telegram">&times;</button></span>`);
    }
    if (u.whatsappPhone || u.whatsapp_phone) {
      const waNum = u.whatsappPhone || u.whatsapp_phone;
      channelPills.push(`<span class="channel-pill linked wa" title="WhatsApp: +${esc(waNum)}">${getChannelIcon('whatsapp', 13)} +${esc(waNum)} <button class="btn-unlink-channel" data-act="unlink-wa" data-id="${u.id}" data-name="${esc(u.name)}" title="Putus Sambungan WhatsApp">&times;</button></span>`);
    }
    if (u.lineUserId || u.line_user_id) {
      const lineName = u.lineDisplayName || u.line_display_name || 'LINE';
      channelPills.push(`<span class="channel-pill linked line" title="LINE: ${esc(lineName)}">${getChannelIcon('line', 13)} ${esc(lineName)} <button class="btn-unlink-channel" data-act="unlink-line" data-id="${u.id}" data-name="${esc(u.name)}" title="Putus Sambungan LINE">&times;</button></span>`);
    }
    if (u.imessageHandle || u.imessage_handle) {
      const imHandle = u.imessageHandle || u.imessage_handle;
      channelPills.push(`<span class="channel-pill linked im" title="iMessage: ${esc(imHandle)}">${getChannelIcon('imessage', 13)} ${esc(imHandle)} <button class="btn-unlink-channel" data-act="unlink-im" data-id="${u.id}" data-name="${esc(u.name)}" title="Putus Sambungan iMessage">&times;</button></span>`);
    }

    const channelsCell = channelPills.length > 0
      ? `<div class="user-channels-cell">${channelPills.join('')}</div>`
      : `<button class="btn btn-ghost btn-xs btn-copy-tg" data-act="copy-tg-link" data-id="${u.id}" data-name="${esc(u.name)}" title="Salin 1-Click Deep Link Telegram untuk dikirimkan ke user">
           ${getChannelIcon('telegram', 12)}
           Salin Link Telegram
         </button>`;

    return `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:8px">
            <div class="user-avatar" style="width:26px;height:26px;font-size:9px;flex-shrink:0">${initials(u.name)}</div>
            ${esc(u.name)}
            ${u.role === 'superadmin' ? '<span class="badge badge-blue" style="margin-left:4px">superadmin</span>' : ''}
          </div>
        </td>
        <td style="color:var(--t2)">${esc(u.email)}</td>
        <td>
          ${roleNames.length
        ? roleNames.map(n => `<span class="badge badge-blue">${esc(n)}</span>`).join(' ')
        : `<span style="color:var(--t3);font-size:12px">Tidak ada</span>`}
        </td>
        <td>${channelsCell}</td>
        <td style="color:var(--t3);font-size:12px">${new Date(u.createdAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
        <td><div class="td-actions">${actions}</div></td>
      </tr>
    `;
  }).join('');

  c.innerHTML = `
    <div class="admin-page">
      <div class="page-header">
        <div>
          <div class="page-title">Manajemen User</div>
          <div class="page-sub">${users.length} pengguna terdaftar</div>
        </div>
        <button class="btn btn-primary" id="btn-add-user">Tambah User</button>
      </div>
      <div class="data-card">
        ${users.length === 0
      ? `<div class="empty-state">Belum ada pengguna. Tambahkan untuk memulai.</div>`
      : `<div class="table-wrap">
              <table>
                <thead><tr>
                  <th>Nama</th><th>Email</th><th>Role</th><th>Channels</th><th>Dibuat</th><th>Aksi</th>
                </tr></thead>
                <tbody>${rows}</tbody>
              </table>
             </div>`
    }
      </div>
    </div>
  `;

  // Use onclick (not addEventListener) so re-renders replace the handler, not stack it
  c.querySelector('#btn-add-user').onclick = () => userModal(null, roles);

  c.onclick = async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const { act, id, name } = btn.dataset;

    if (act === 'edit') {
      // Prevent double-open: close any existing modal first
      document.querySelector('.modal-overlay')?.remove();
      userModal(users.find(u => u.id === id), roles);
    }

    if (act === 'copy-tg-link') {
      btn.disabled = true;
      try {
        const res = await api('POST', '/api/telegram/pairing-link', { userId: id });
        await navigator.clipboard.writeText(res.pairingLink);
        toast(`Link Telegram untuk "${name}" berhasil disalin!`, 'success');
      } catch (err) {
        toast('Gagal membuat link: ' + err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    }

    if (act === 'unlink-tg') {
      const ok = await confirmDialog({
        title: 'Putus Sambungan Telegram?',
        message: `Apakah Anda yakin ingin memutuskan integrasi Telegram untuk pengguna "${name}"?`,
        confirmText: 'Putuskan Sambungan',
        cancelText: 'Batal',
        type: 'danger'
      });
      if (!ok) return;
      btn.disabled = true;
      try {
        await api('DELETE', `/api/telegram/unlink/${id}`);
        toast(`Sambungan Telegram "${name}" berhasil diputus.`, 'success');
        await renderUsersPage();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    }

    if (act === 'unlink-wa') {
      const ok = await confirmDialog({
        title: 'Putus Sambungan WhatsApp?',
        message: `Apakah Anda yakin ingin memutuskan integrasi WhatsApp untuk pengguna "${name}"?`,
        confirmText: 'Putuskan Sambungan',
        cancelText: 'Batal',
        type: 'danger'
      });
      if (!ok) return;
      btn.disabled = true;
      try {
        await api('DELETE', `/api/whatsapp/unlink/${id}`);
        toast(`Sambungan WhatsApp "${name}" berhasil diputus.`, 'success');
        await renderUsersPage();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    }

    if (act === 'unlink-line') {
      const ok = await confirmDialog({
        title: 'Putus Sambungan LINE?',
        message: `Apakah Anda yakin ingin memutuskan integrasi LINE untuk pengguna "${name}"?`,
        confirmText: 'Putuskan Sambungan',
        cancelText: 'Batal',
        type: 'danger'
      });
      if (!ok) return;
      btn.disabled = true;
      try {
        await api('DELETE', `/api/line/unlink/${id}`);
        toast(`Sambungan LINE "${name}" berhasil diputus.`, 'success');
        await renderUsersPage();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    }

    if (act === 'unlink-im') {
      const ok = await confirmDialog({
        title: 'Putus Sambungan iMessage?',
        message: `Apakah Anda yakin ingin memutuskan integrasi iMessage untuk pengguna "${name}"?`,
        confirmText: 'Putuskan Sambungan',
        cancelText: 'Batal',
        type: 'danger'
      });
      if (!ok) return;
      btn.disabled = true;
      try {
        await api('DELETE', `/api/imessage/unlink/${id}`);
        toast(`Sambungan iMessage "${name}" berhasil diputus.`, 'success');
        await renderUsersPage();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    }

    if (act === 'del') {
      const ok = await confirmDialog({
        title: 'Hapus Pengguna?',
        message: `Pengguna "${name}" akan dihapus secara permanen dari sistem. Tindakan ini tidak dapat dibatalkan.`,
        confirmText: 'Hapus Pengguna',
        cancelText: 'Batal',
        type: 'danger'
      });
      if (!ok) return;
      btn.disabled = true;
      try {
        await api('DELETE', `/api/users/${id}`);
        toast('Pengguna berhasil dihapus.', 'success');
        await renderUsersPage();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    }
  };
}

async function userModal(user, roles) {
  const isEdit = !!user;
  const sel = new Set(user?.assignedRoles || []);
  let companies = [];
  if (currentUser.role === 'superadmin') {
    try { companies = await api('GET', '/api/companies'); } catch (e) { }
  }

  const companySelectHtml = currentUser.role === 'superadmin' ? `
    <div class="form-group">
      <label class="form-label">Perusahaan</label>
      <select class="input" id="m-company">
        <option value="">-- Platform SuperAdmin (Tanpa Perusahaan) --</option>
        ${companies.map(c => `<option value="${c.id}" ${user && user.company_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select>
    </div>
  ` : '';

  const ov = document.createElement('div');
  ov.className = 'modal-overlay open';
  ov.innerHTML = `
    <div class="modal card">
      <div class="modal-header">
        <div class="modal-title">${isEdit ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}</div>
        <button class="modal-close" id="mc">&times;</button>
      </div>
      <div class="modal-body">
        ${companySelectHtml}
        <div class="form-group">
          <label class="form-label">Nama Lengkap</label>
          <input class="input" id="m-name" value="${esc(user?.name || '')}" placeholder="Nama lengkap" />
        </div>
        <div class="form-group">
          <label class="form-label">Alamat Email</label>
          <input class="input" id="m-email" type="email" value="${esc(user?.email || '')}" placeholder="nama@organisasi.com" />
        </div>
        <div class="form-group">
          <label class="form-label">Kata Sandi ${isEdit ? '<span style="font-weight:400;color:var(--t3)">(kosongkan jika tidak diubah)</span>' : ''}</label>
          <input class="input" id="m-pass" type="password" placeholder="Min. 8 karakter" />
        </div>
        ${roles.length > 0 ? `
          <div class="form-group">
            <label class="form-label">Tugaskan Role</label>
            <div class="chip-group" id="m-roles">
              ${roles.map(r => `<div class="chip ${sel.has(r.id) ? 'selected' : ''}" data-rid="${r.id}">${esc(r.name)}</div>`).join('')}
            </div>
          </div>
        ` : `<p style="font-size:12px;color:var(--t3)">Belum ada role. Buat role terlebih dahulu.</p>`}
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" id="m-cancel">Batal</button>
        <button class="btn btn-primary" id="m-save">Simpan</button>
      </div>
    </div>
  `;
  document.body.appendChild(ov);

  ov.querySelectorAll('.chip[data-rid]').forEach(chip => {
    chip.addEventListener('click', () => {
      const rid = chip.dataset.rid;
      sel.has(rid) ? (sel.delete(rid), chip.classList.remove('selected'))
        : (sel.add(rid), chip.classList.add('selected'));
    });
  });

  const close = () => ov.remove();
  ov.querySelector('#mc').onclick = close;
  ov.querySelector('#m-cancel').onclick = close;
  ov.addEventListener('click', e => { if (e.target === ov) close(); });

  ov.querySelector('#m-save').onclick = async () => {
    const name = ov.querySelector('#m-name').value.trim();
    const email = ov.querySelector('#m-email').value.trim();
    const pass = ov.querySelector('#m-pass').value;
    const companyComp = ov.querySelector('#m-company');
    const companyId = companyComp ? companyComp.value : undefined;

    if (!name || !email) return toast('Nama dan email wajib diisi.', 'error');
    if (!isEdit && !pass) return toast('Kata sandi wajib untuk pengguna baru.', 'error');

    const payload = { name, email, assignedRoles: [...sel] };
    if (pass) payload.password = pass;
    if (companyId !== undefined) payload.companyId = companyId || null;

    try {
      isEdit ? await api('PUT', `/api/users/${user.id}`, payload)
        : await api('POST', '/api/users', payload);
      toast(isEdit ? 'Pengguna diperbarui.' : 'Pengguna ditambahkan.', 'success');
      close();
      await renderUsersPage();
    } catch (err) { toast(err.message, 'error'); }
  };
}

/* ════════════════════════════════════════════════════════════════════════════
   ROLES PAGE
════════════════════════════════════════════════════════════════════════════ */
async function renderRolesPage() {
  const c = document.getElementById('page-roles');
  c.innerHTML = `<div class="admin-page"><div style="color:var(--t3);font-size:13px;margin:auto">Memuat data...</div></div>`;

  let roles = [];
  try { roles = await api('GET', '/api/roles'); } catch (e) { toast(e.message, 'error'); }

  const rows = roles.map(r => {
    const permCount = Array.isArray(r.permissions) ? r.permissions.length : 0;
    return `
      <tr>
        <td><span class="badge badge-blue">${esc(r.name)}</span></td>
        <td>
          <span class="role-perm-badge">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
            ${permCount} Izin Aktif
          </span>
        </td>
        <td style="color:var(--t3);font-size:12px">${new Date(r.created_at || r.createdAt || Date.now()).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
        <td>
          <div class="td-actions">
            <button class="btn btn-ghost btn-sm" data-act="edit" data-id="${r.id}">Edit</button>
            <button class="btn btn-danger btn-sm" data-act="del" data-id="${r.id}" data-name="${esc(r.name)}">Hapus</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  c.innerHTML = `
    <div class="admin-page">
      <div class="page-header">
        <div>
          <div class="page-title">Manajemen Role & Hak Akses</div>
          <div class="page-sub">${roles.length} role terdefinisi dengan matriks izin modular</div>
        </div>
        <button class="btn btn-primary" id="btn-add-role">Tambah Role</button>
      </div>
      <div class="data-card">
        ${roles.length === 0
      ? `<div class="empty-state">Belum ada role. Tambahkan role untuk mengatur hak akses pengguna.</div>`
      : `<div class="table-wrap">
              <table>
                <thead><tr><th>Nama Role</th><th>Hak Akses Izin</th><th>Dibuat</th><th>Aksi</th></tr></thead>
                <tbody>${rows}</tbody>
              </table>
             </div>`
    }
      </div>
    </div>
  `;

  // Use onclick (not addEventListener) so re-renders replace the handler, not stack it
  c.querySelector('#btn-add-role').onclick = () => roleModal(null);

  c.onclick = async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const { act, id, name } = btn.dataset;

    if (act === 'edit') {
      document.querySelector('.modal-overlay')?.remove();
      const targetRole = roles.find(r => r.id === id);
      roleModal(targetRole);
    }

    if (act === 'del') {
      const ok = await confirmDialog({
        title: 'Hapus Role?',
        message: `Role "${name}" akan dihapus dan dilepas dari seluruh pengguna terkait.`,
        confirmText: 'Hapus Role',
        cancelText: 'Batal',
        type: 'danger'
      });
      if (!ok) return;
      btn.disabled = true;
      try {
        await api('DELETE', `/api/roles/${id}`);
        toast('Role berhasil dihapus.', 'success');
        await renderRolesPage();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    }
  };
}

async function roleModal(role) {
  const isEdit = !!role;
  let companies = [];
  let permSchema = [];
  let allAgents = [];
  let roleAllowedAgentIds = new Set();

  try {
    const [compRes, schemaRes, agentsRes, roleAgentsRes] = await Promise.all([
      currentUser.role === 'superadmin' ? api('GET', '/api/companies').catch(() => []) : Promise.resolve([]),
      api('GET', '/api/roles/permissions-schema').catch(() => []),
      api('GET', '/api/agents').catch(() => ({ agents: [] })),
      isEdit ? api('GET', `/api/roles/${role.id}/agents`).catch(() => ({ allowedAgentIds: [] })) : Promise.resolve({ allowedAgentIds: [] })
    ]);
    companies = compRes || [];
    permSchema = schemaRes || [];
    allAgents = agentsRes?.agents || [];
    const ids = roleAgentsRes?.allowedAgentIds || [];
    roleAllowedAgentIds = new Set(ids);
  } catch (e) { }

  const activePerms = new Set(Array.isArray(role?.permissions) ? role.permissions : []);

  const agentsCardHtml = allAgents.length > 0 ? `
    <div style="margin-bottom:16px;border:1px solid var(--border);border-left:3px solid var(--accent);border-radius:10px;padding:14px;background:var(--surface-2);">
      <div style="font-weight:600;font-size:13px;color:var(--t1);margin-bottom:2px;">
        Hak Akses Sub-Agent AI
      </div>
      <div style="font-size:12px;color:var(--t3);margin-bottom:12px;">Pilih Sub-Agent AI mana saja yang diizinkan untuk diakses oleh pengguna dengan role ini</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(240px, 1fr));gap:8px;">
        ${allAgents.map(ag => {
    const isChecked = !isEdit || roleAllowedAgentIds.has(ag.id);
    return `
            <label class="agent-perm-card">
              <input type="checkbox" name="role-agent-item" value="${esc(ag.id)}" ${isChecked ? 'checked' : ''} />
              <div>
                <div style="font-weight:600;font-size:12px;color:var(--t1)">${esc(ag.name)} <span style="font-size:10px;color:var(--t3);font-family:monospace">(${esc(ag.slug)})</span></div>
                <div style="font-size:11px;color:var(--t3);margin-top:2px;">${esc(ag.description || '')}</div>
              </div>
            </label>
          `;
  }).join('')}
      </div>
    </div>
  ` : '';

  const companySelectHtml = currentUser.role === 'superadmin' ? `
    <div class="form-group">
      <label class="form-label">Perusahaan (Opsional)</label>
      <select class="input" id="r-company">
        <option value="">-- Role Global Platform (Semua Perusahaan) --</option>
        ${companies.map(c => `<option value="${c.id}" ${role && role.company_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
      </select>
    </div>
  ` : '';

  // Render permission cards matching user's reference design
  const cardsHtml = permSchema.map(mod => {
    const modPermKeys = mod.permissions.map(p => p.key);
    const isAllChecked = modPermKeys.length > 0 && modPermKeys.every(k => activePerms.has(k));

    const itemsHtml = mod.permissions.map(p => {
      const isChecked = activePerms.has(p.key);
      return `
        <label class="perm-checkbox-item" title="${esc(p.description || p.label)}">
          <input type="checkbox" name="role-perm" value="${esc(p.key)}" data-mod="${esc(mod.module)}" ${isChecked ? 'checked' : ''} />
          <div class="perm-checkbox-circle">
            <svg width="11" height="9" viewBox="0 0 12 10" fill="none">
              <path d="M1 5L4.5 8.5L11 1.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <span class="perm-item-label">${esc(p.label)}</span>
        </label>
      `;
    }).join('');

    return `
      <div class="perm-card" data-card-mod="${esc(mod.module)}">
        <div class="perm-card-top">
          <div class="perm-card-title">${esc(mod.title)}</div>
          <div class="perm-card-sub">${esc(mod.description)}</div>
        </div>
        <div class="perm-card-divider-row">
          <span class="perm-card-module-label">${esc(mod.title)}</span>
          <div class="perm-card-line"></div>
          <button type="button" class="perm-select-all-btn" data-toggle-mod="${esc(mod.module)}">
            <div class="perm-checkbox-circle ${isAllChecked ? 'checked-all' : ''}" style="${isAllChecked ? 'background:#2563eb;border-color:#3b82f6;' : ''}">
              <svg width="11" height="9" viewBox="0 0 12 10" fill="none" style="${isAllChecked ? 'display:block;' : ''}">
                <path d="M1 5L4.5 8.5L11 1.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </div>
            <span>Select All</span>
          </button>
        </div>
        <div class="perm-items-grid">
          ${itemsHtml}
        </div>
      </div>
    `;
  }).join('');

  const ov = document.createElement('div');
  ov.className = 'modal-overlay open';
  ov.innerHTML = `
    <div class="modal card" style="max-width:880px;width:95%;max-height:92vh;display:flex;flex-direction:column;">
      <div class="modal-header">
        <div class="modal-title">${isEdit ? 'Edit Role & Hak Akses' : 'Tambah Role Baru'}</div>
        <button class="modal-close" id="mc">&times;</button>
      </div>
      <div class="modal-body" style="overflow-y:auto;">
        ${companySelectHtml}
        <div class="form-group">
          <label class="form-label">Nama Role</label>
          <input class="input" id="r-name" value="${esc(role?.name || '')}" placeholder="Contoh: HR, Finance, Production, Sales, Auditor" />
        </div>

        ${agentsCardHtml}

        <div class="perm-matrix-wrapper">
          <div class="perm-matrix-header">
            <div class="perm-matrix-title">ACCESS PERMISSIONS</div>
            <div class="perm-matrix-global-actions">
              <button type="button" class="perm-matrix-btn-text" id="btn-perm-all">Pilih Semua</button>
              <button type="button" class="perm-matrix-btn-text" id="btn-perm-none" style="color:var(--t3);">Hapus Semua</button>
            </div>
          </div>
          <div class="perm-cards-grid">
            ${cardsHtml}
          </div>
        </div>
      </div>
      <div class="modal-footer" style="flex-shrink:0;">
        <button class="btn btn-ghost" id="m-cancel">Batal</button>
        <button class="btn btn-primary" id="m-save">Simpan Role</button>
      </div>
    </div>
  `;
  document.body.appendChild(ov);

  const close = () => ov.remove();
  ov.querySelector('#mc').onclick = close;
  ov.querySelector('#m-cancel').onclick = close;
  ov.addEventListener('click', e => { if (e.target === ov) close(); });

  const inp = ov.querySelector('#r-name');
  inp.focus();

  // Helper to update card's "Select All" checkmark state
  function updateCardSelectAllState(cardEl) {
    const mod = cardEl.dataset.cardMod;
    const inputs = Array.from(cardEl.querySelectorAll(`input[name="role-perm"]`));
    const allChecked = inputs.length > 0 && inputs.every(i => i.checked);
    const toggleCircle = cardEl.querySelector('.perm-select-all-btn .perm-checkbox-circle');
    const toggleSvg = toggleCircle?.querySelector('svg');
    if (toggleCircle && toggleSvg) {
      if (allChecked) {
        toggleCircle.style.background = '#2563eb';
        toggleCircle.style.borderColor = '#2563eb';
        toggleSvg.style.display = 'block';
      } else {
        toggleCircle.style.background = '#ffffff';
        toggleCircle.style.borderColor = '#cbd5e1';
        toggleSvg.style.display = 'none';
      }
    }
  }

  // Handle individual checkbox changes
  ov.querySelectorAll('input[name="role-perm"]').forEach(input => {
    input.addEventListener('change', () => {
      const card = input.closest('.perm-card');
      if (card) updateCardSelectAllState(card);
    });
  });

  // Handle card-level "Select All" button click
  ov.querySelectorAll('.perm-select-all-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mod = btn.dataset.toggleMod;
      const card = btn.closest('.perm-card');
      const inputs = Array.from(card.querySelectorAll(`input[name="role-perm"]`));
      const shouldCheck = !inputs.every(i => i.checked);
      inputs.forEach(i => { i.checked = shouldCheck; });
      updateCardSelectAllState(card);
    });
  });

  // Handle global "Pilih Semua" & "Hapus Semua"
  ov.querySelector('#btn-perm-all').onclick = () => {
    ov.querySelectorAll('input[name="role-perm"]').forEach(i => { i.checked = true; });
    ov.querySelectorAll('.perm-card').forEach(updateCardSelectAllState);
  };
  ov.querySelector('#btn-perm-none').onclick = () => {
    ov.querySelectorAll('input[name="role-perm"]').forEach(i => { i.checked = false; });
    ov.querySelectorAll('.perm-card').forEach(updateCardSelectAllState);
  };

  const save = async () => {
    const name = inp.value.trim();
    const companyComp = ov.querySelector('#r-company');
    const companyId = companyComp ? companyComp.value : undefined;

    if (!name) return toast('Nama role wajib diisi.', 'error');

    const checkedPerms = Array.from(ov.querySelectorAll('input[name="role-perm"]:checked'))
      .map(i => i.value);

    const payload = {
      name,
      permissions: checkedPerms
    };
    if (companyId !== undefined) payload.companyId = companyId || null;

    try {
      const savedRes = isEdit ? await api('PUT', `/api/roles/${role.id}`, payload)
        : await api('POST', '/api/roles', payload);

      const targetRoleId = isEdit ? role.id : (savedRes?.role?.id || savedRes?.id);
      const checkedAgentIds = Array.from(ov.querySelectorAll('input[name="role-agent-item"]:checked'))
        .map(i => i.value);

      if (targetRoleId) {
        await api('PUT', `/api/roles/${targetRoleId}/agents`, { agentIds: checkedAgentIds }).catch(e => console.warn('Role agent sync error:', e));
      }

      toast(isEdit ? 'Role & izin berhasil diperbarui.' : 'Role baru berhasil ditambahkan.', 'success');
      close();
      await renderRolesPage();
    } catch (err) { toast(err.message, 'error'); }
  };

  ov.querySelector('#m-save').onclick = save;
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
}

/* ════════════════════════════════════════════════════════════════════════════
   COMPANIES PAGE (SuperAdmin Only)
════════════════════════════════════════════════════════════════════════════ */
async function renderCompaniesPage() {
  const c = document.getElementById('page-companies');
  if (!c) return;
  c.innerHTML = `<div class="admin-page"><div style="color:var(--t3);font-size:13px;margin:auto">Memuat data perusahaan...</div></div>`;

  let companies = [];
  try {
    companies = await api('GET', '/api/companies');
  } catch (e) {
    toast(e.message, 'error');
  }

  const rows = companies.map(comp => {
    const isProtected = comp.slug === 'kodegiri';
    const actions = !isProtected
      ? `<button class="btn btn-secondary btn-sm" data-act="data-connector" data-id="${comp.id}" data-name="${esc(comp.name)}">Data Connector</button>
         <button class="btn btn-secondary btn-sm" data-act="api-keys" data-id="${comp.id}" data-name="${esc(comp.name)}">API Key</button>
         <button class="btn btn-ghost btn-sm" data-act="edit-company" data-id="${comp.id}" data-name="${esc(comp.name)}">Edit</button>
         <button class="btn btn-danger btn-sm" data-act="del-company" data-id="${comp.id}" data-name="${esc(comp.name)}">Hapus</button>`
      : `<button class="btn btn-secondary btn-sm" data-act="data-connector" data-id="${comp.id}" data-name="${esc(comp.name)}">Data Connector</button>
         <button class="btn btn-secondary btn-sm" data-act="api-keys" data-id="${comp.id}" data-name="${esc(comp.name)}">API Key</button>
         <button class="btn btn-ghost btn-sm" data-act="edit-company" data-id="${comp.id}" data-name="${esc(comp.name)}">Edit</button>
         <span style="color:var(--t3);font-size:12px;margin-left:4px">Utama</span>`;

    const sectorBadge = `<span class="badge badge-purple" style="font-size:11px;">${esc(comp.sector || 'Technology & B2B SaaS')}</span>`;
    const modules = comp.active_modules || ['finance', 'hris', 'crm', 'pm'];
    const moduleTags = modules.map(m => `<span class="badge badge-gray" style="font-size:10px;text-transform:uppercase;">${esc(m)}</span>`).join(' ');

    return `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:8px">
            <div class="user-avatar" style="width:26px;height:26px;font-size:9px;flex-shrink:0">${initials(comp.name)}</div>
            ${esc(comp.name)}
            ${isProtected ? '<span class="badge badge-blue" style="margin-left:4px">utama</span>' : ''}
          </div>
        </td>
        <td>${sectorBadge}</td>
        <td><div style="display:flex;gap:4px;flex-wrap:wrap;">${moduleTags}</div></td>
        <td style="color:var(--t2)"><code>${esc(comp.slug)}</code></td>
        <td><span class="badge badge-blue">${comp.total_users || 0} Pengguna</span></td>
        <td><span class="badge ${comp.is_active !== false ? 'badge-green' : 'badge-red'}">${comp.is_active !== false ? 'Aktif' : 'Non-aktif'}</span></td>
        <td style="color:var(--t3);font-size:12px">${new Date(comp.created_at || Date.now()).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
        <td><div class="td-actions">${actions}</div></td>
      </tr>
    `;
  }).join('');

  c.innerHTML = `
    <div class="admin-page">
      <div class="page-header">
        <div>
          <div class="page-title">Manajemen Company</div>
          <div class="page-sub">${companies.length} perusahaan terdaftar</div>
        </div>
        <button class="btn btn-primary" id="btn-add-company">Tambah Perusahaan</button>
      </div>
      <div class="data-card">
        ${companies.length === 0
      ? `<div class="empty-state">Belum ada perusahaan terdaftar. Tambahkan untuk memulai.</div>`
      : `<div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Sektor Industri</th>
                    <th>Modul Aktif</th>
                    <th>Slug ID</th>
                    <th>Pengguna</th>
                    <th>Status</th>
                    <th>Dibuat</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows}
                </tbody>
              </table>
            </div>`
    }
      </div>
    </div>
  `;

  document.getElementById('btn-add-company').onclick = () => openCompanyModal();

  c.onclick = async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const { act, id } = btn.dataset;

    if (act === 'data-connector') {
      openCompanyDataConnectorModal(id, btn.dataset.name);
    }

    if (act === 'api-keys') {
      openCompanyApiKeysModal(id, btn.dataset.name);
    }

    if (act === 'edit-company') {
      const comp = companies.find(cp => cp.id === id);
      if (comp) openCompanyModal(comp);
    }

    if (act === 'del-company') {
      const comp = companies.find(cp => cp.id === id);
      const name = comp?.name || btn.dataset.name || 'perusahaan';
      const ok = await confirmDialog({
        title: 'Hapus Perusahaan?',
        message: `Perusahaan "${name}" akan dihapus secara permanen dari sistem. Tindakan ini tidak dapat dibatalkan.`,
        confirmText: 'Hapus Perusahaan',
        cancelText: 'Batal',
        type: 'danger'
      });
      if (!ok) return;
      btn.disabled = true;
      try {
        await api('DELETE', `/api/companies/${id}`);
        toast('Perusahaan berhasil dihapus.', 'success');
        await renderCompaniesPage();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
      }
    }
  };
}

function openCompanyModal(company = null) {
  const isEdit = !!company;
  const currentSector = company?.sector || 'Technology & B2B SaaS';
  const currentModules = company?.active_modules || ['finance', 'hris', 'crm', 'pm'];

  const ov = document.createElement('div');
  ov.className = 'modal-backdrop';
  ov.innerHTML = `
    <div class="modal-box" style="max-width: 520px;">
      <div class="modal-header">
        <div class="modal-title">${isEdit ? 'Edit Perusahaan' : 'Tambah Perusahaan Baru'}</div>
        <button class="modal-close" id="mc">&times;</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:14px;">
        <div class="form-group">
          <label class="form-label">Nama Perusahaan *</label>
          <input type="text" class="form-input" id="c-name" placeholder="contoh: PT Alpha Manufacturing" value="${esc(company ? company.name : '')}" />
        </div>

        <div class="form-group">
          <label class="form-label">Sektor Industri (Untuk Benchmark AI & Pasar) *</label>
          <select class="form-input" id="c-sector">
            <option value="Technology & B2B SaaS" ${currentSector === 'Technology & B2B SaaS' ? 'selected' : ''}>Technology & B2B SaaS</option>
            <option value="Manufaktur & Pabrik" ${currentSector === 'Manufaktur & Pabrik' ? 'selected' : ''}>Manufaktur & Pabrik (FMCG)</option>
            <option value="Retail, Distribusi & F&B" ${currentSector === 'Retail, Distribusi & F&B' ? 'selected' : ''}>Retail, Distribusi & F&B</option>
            <option value="Jasa & Konsultansi Profesional" ${currentSector === 'Jasa & Konsultansi Profesional' ? 'selected' : ''}>Jasa & Konsultansi Profesional</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">Modul Aktif untuk Perusahaan Ini *</label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px;">
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--t1);cursor:pointer;">
              <input type="checkbox" class="c-mod" value="finance" ${currentModules.includes('finance') ? 'checked' : ''} style="cursor:pointer;" />
              Finance & Piutang
            </label>
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--t1);cursor:pointer;">
              <input type="checkbox" class="c-mod" value="hris" ${currentModules.includes('hris') ? 'checked' : ''} style="cursor:pointer;" />
              HRIS & Payroll
            </label>
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--t1);cursor:pointer;">
              <input type="checkbox" class="c-mod" value="crm" ${currentModules.includes('crm') ? 'checked' : ''} style="cursor:pointer;" />
              CRM & Sales Pipeline
            </label>
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--t1);cursor:pointer;">
              <input type="checkbox" class="c-mod" value="pm" ${currentModules.includes('pm') ? 'checked' : ''} style="cursor:pointer;" />
              PM & Delivery Proyek
            </label>
          </div>
        </div>
      </div>
      <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-ghost" id="m-cancel">Batal</button>
        <button class="btn btn-primary" id="m-save">${isEdit ? 'Simpan Perubahan' : 'Tambah Perusahaan'}</button>
      </div>
    </div>
  `;
  document.body.appendChild(ov);

  const close = () => ov.remove();
  ov.querySelector('#mc').onclick = close;
  ov.querySelector('#m-cancel').onclick = close;

  const inp = ov.querySelector('#c-name');
  inp.focus();

  const save = async () => {
    const name = inp.value.trim();
    if (!name) return toast('Nama perusahaan wajib diisi.', 'error');

    const sector = ov.querySelector('#c-sector').value;
    const selectedMods = Array.from(ov.querySelectorAll('.c-mod:checked')).map(cb => cb.value);

    try {
      if (isEdit) {
        await api('PUT', `/api/companies/${company.id}`, { name, sector, active_modules: selectedMods });
        toast('Perusahaan berhasil diperbarui.', 'success');
      } else {
        await api('POST', '/api/companies', { name, sector, active_modules: selectedMods });
        toast('Perusahaan berhasil ditambahkan.', 'success');
      }
      close();
      await renderCompaniesPage();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  ov.querySelector('#m-save').onclick = save;
}

async function openCompanyApiKeysModal(companyId, companyName = 'Perusahaan') {
  const ov = document.createElement('div');
  ov.className = 'modal-backdrop';
  ov.innerHTML = `
    <div class="modal-box" style="max-width: 640px;">
      <div class="modal-header">
        <div>
          <div class="modal-title">Push Ingestion API Keys</div>
          <div style="font-size:12px;color:var(--t3);">${esc(companyName)}</div>
        </div>
        <button class="modal-close" id="mak-close">&times;</button>
      </div>
      <div class="modal-body" style="display:flex;flex-direction:column;gap:16px;">
        <!-- Generate Form -->
        <div style="background:var(--bg-subtle, #18181b);padding:14px;border-radius:8px;border:1px solid var(--border);">
          <div style="font-size:13px;font-weight:600;color:var(--t1);margin-bottom:8px;">+ Buat Ingestion Key Baru</div>
          <div style="display:grid;grid-template-columns:1fr auto;gap:8px;margin-bottom:8px;">
            <input type="text" class="form-input" id="new-key-name" placeholder="Nama Key (misal: n8n Workflow ERP / Cron Script)" />
            <button class="btn btn-primary" id="btn-create-key">Generate Key</button>
          </div>
          <div style="font-size:12px;color:var(--t3);display:flex;gap:12px;align-items:center;">
            <span>Scope Izin:</span>
            <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" class="key-scope" value="finance" checked /> Finance</label>
            <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" class="key-scope" value="hris" checked /> HRIS</label>
            <label style="display:flex;align-items:center;gap:4px;"><input type="checkbox" class="key-scope" value="crm" checked /> CRM</label>
          </div>
        </div>

        <div id="new-key-banner" style="display:none;background:var(--green-bg, #064e3b);border:1px solid var(--green, #10b981);padding:12px;border-radius:8px;">
          <div style="font-weight:600;font-size:13px;color:#34d399;margin-bottom:4px;">API Key Berhasil Dibuat!</div>
          <div style="font-size:12px;color:#d1fae5;margin-bottom:8px;">Salin dan simpan key ini sekarang. Demi alasan keamanan, token ini tidak akan ditampilkan lagi.</div>
          <div style="display:flex;gap:8px;">
            <input type="text" readonly id="new-raw-key" style="flex:1;background:#022c22;border:1px solid #059669;color:#6ee7b7;font-family:monospace;padding:6px 10px;border-radius:4px;font-size:12px;" />
            <button class="btn btn-sm btn-secondary" id="btn-copy-raw-key">Salin</button>
          </div>
        </div>

        <!-- Keys List -->
        <div>
          <div style="font-size:13px;font-weight:600;color:var(--t1);margin-bottom:8px;">Daftar API Key Aktif</div>
          <div id="keys-list-container" style="max-height:220px;overflow-y:auto;">
            <div style="color:var(--t3);font-size:12px;">Memuat kunci API...</div>
          </div>
        </div>

        <!-- Documentation Snippet -->
        <div style="background:var(--bg-subtle, #18181b);padding:12px;border-radius:6px;border:1px solid var(--border);font-size:12px;">
          <div style="font-weight:600;color:var(--t2);margin-bottom:4px;">Contoh Endpoint Push Ingestion:</div>
          <code style="display:block;white-space:pre-wrap;color:#93c5fd;font-family:monospace;font-size:11px;">POST https://ami.kodeno.id/api/v3/ingest/finance
Header: X-AMI-API-KEY: ami_live_...
Payload: { "transactions": [{ "record_id": "SI-001", "amount": 15000000, "transaction_type": "sales-invoice" }] }</code>
        </div>
      </div>
      <div class="modal-footer" style="display:flex;justify-content:flex-end;">
        <button class="btn btn-ghost" id="mak-done">Tutup</button>
      </div>
    </div>
  `;

  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('#mak-close').onclick = close;
  ov.querySelector('#mak-done').onclick = close;

  const loadKeys = async () => {
    const listWrap = ov.querySelector('#keys-list-container');
    try {
      const keys = await api('GET', `/api/v3/companies/${companyId}/api-keys`);
      if (!keys || keys.length === 0) {
        listWrap.innerHTML = `<div style="color:var(--t3);font-size:12px;padding:8px;">Belum ada API Key untuk perusahaan ini. Buat satu di atas.</div>`;
        return;
      }
      listWrap.innerHTML = `
        <table style="width:100%;font-size:12px;">
          <thead>
            <tr style="text-align:left;color:var(--t3);border-bottom:1px solid var(--border);">
              <th style="padding:6px;">Nama & Prefix</th>
              <th style="padding:6px;">Scopes</th>
              <th style="padding:6px;">Terakhir Dipakai</th>
              <th style="padding:6px;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${keys.map(k => `
              <tr style="border-bottom:1px solid var(--border);">
                <td style="padding:8px 6px;">
                  <div style="font-weight:600;color:var(--t1);">${esc(k.name)}</div>
                  <div style="color:var(--t3);font-family:monospace;font-size:11px;">${esc(k.key_prefix)}</div>
                </td>
                <td style="padding:8px 6px;">
                  ${(k.scopes || []).map(s => `<span class="badge badge-gray" style="font-size:10px;">${esc(s)}</span>`).join(' ')}
                </td>
                <td style="padding:8px 6px;color:var(--t2);">
                  ${k.last_used_at ? new Date(k.last_used_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Belum pernah'}
                </td>
                <td style="padding:8px 6px;">
                  <button class="btn btn-danger btn-sm" data-del-key="${k.id}">Revoke</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;

      listWrap.querySelectorAll('[data-del-key]').forEach(btn => {
        btn.onclick = async () => {
          if (!confirm('Cabut dan nonaktifkan API key ini? Integrasi yang menggunakan key ini akan langsung terputus.')) return;
          try {
            await api('DELETE', `/api/v3/companies/${companyId}/api-keys/${btn.dataset.delKey}`);
            toast('API Key berhasil dicabut.', 'success');
            await loadKeys();
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      });
    } catch (err) {
      listWrap.innerHTML = `<div style="color:var(--red);font-size:12px;">Gagal memuat API keys: ${esc(err.message)}</div>`;
    }
  };

  await loadKeys();

  // Create key handler
  ov.querySelector('#btn-create-key').onclick = async () => {
    const nameInp = ov.querySelector('#new-key-name');
    const name = nameInp.value.trim() || 'Ingestion API Key';
    const scopes = Array.from(ov.querySelectorAll('.key-scope:checked')).map(cb => cb.value);

    try {
      const res = await api('POST', `/api/v3/companies/${companyId}/api-keys`, { name, scopes });
      toast('API Key berhasil digenerate!', 'success');
      nameInp.value = '';

      const banner = ov.querySelector('#new-key-banner');
      const rawInp = ov.querySelector('#new-raw-key');
      rawInp.value = res.rawKey;
      banner.style.display = 'block';

      ov.querySelector('#btn-copy-raw-key').onclick = () => {
        navigator.clipboard.writeText(res.rawKey);
        toast('API Key disalin ke clipboard!', 'success');
      };

      await loadKeys();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

/* ════════════════════════════════════════════════════════════════════════════
   DATA CONNECTOR MODAL (Super Admin Multi-Tenant Connector Manager)
════════════════════════════════════════════════════════════════════════════ */
async function openCompanyDataConnectorModal(companyId, companyName) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `
    <div class="modal-box" style="max-width:850px;width:95%;max-height:90vh;display:flex;flex-direction:column;border-radius:12px;overflow:hidden;">
      <div class="modal-header" style="padding:18px 24px;border-bottom:1px solid var(--border);background:var(--surface);flex-shrink:0;">
        <div>
          <div class="modal-title" style="display:flex;align-items:center;gap:8px;font-size:16px;">
            <span>Data Connector:</span>
            <span style="color:var(--accent);font-weight:600;">${esc(companyName)}</span>
          </div>
          <div style="font-size:12px;color:var(--t3);margin-top:4px;">
            Pipeline Sinkronisasi 2-Tahap: Client API &rarr; Dedicated Google Sheets &rarr; AMI Database
          </div>
        </div>
        <button class="modal-close" id="mdc-close" title="Tutup">&times;</button>
      </div>

      <!-- Navigation Tabs inside Modal -->
      <div style="display:flex;gap:10px;padding:12px 24px;background:var(--surface2);border-bottom:1px solid var(--border);flex-shrink:0;">
        <button class="btn btn-sm btn-primary" id="mdc-tab-list">Daftar Konektor</button>
        <button class="btn btn-sm btn-secondary" id="mdc-tab-add">Tambah Konektor Baru</button>
      </div>

      <!-- Body / Scrollable Area -->
      <div style="overflow-y:auto;flex:1;padding:20px 24px;" id="mdc-body">
        
        <!-- View 1: List Connectors -->
        <div id="mdc-view-list">
          <div id="mdc-list-loading" style="text-align:center;padding:24px;color:var(--t3);font-size:12px;">
            Memuat daftar konektor...
          </div>
          <div id="mdc-list-container"></div>
        </div>

        <!-- View 2: Form Create/Edit Connector -->
        <div id="mdc-view-form" style="display:none;">
          <div style="background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:14px 16px;margin-bottom:20px;">
            <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;color:var(--t3);margin-bottom:10px;">Template Konfigurasi Cepat</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="tpl-horilla">Horilla HRMS (Presensi)</button>
              <button type="button" class="btn btn-secondary btn-sm" id="tpl-horilla-emp">Horilla HRMS (Karyawan)</button>
              <button type="button" class="btn btn-secondary btn-sm" id="tpl-horilla-leave">Horilla HRMS (Cuti)</button>
              <button type="button" class="btn btn-secondary btn-sm" id="tpl-accurate">Accurate ERP (Penjualan)</button>
              <button type="button" class="btn btn-secondary btn-sm" id="tpl-twenty">Twenty CRM (Deals)</button>
              <button type="button" class="btn btn-ghost btn-sm" id="tpl-custom">Custom API</button>
            </div>
          </div>

          <form id="mdc-form">
            <input type="hidden" id="mdc-edit-id" value="">
            
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px;">
              <div>
                <label style="display:block;font-size:11px;font-weight:600;color:var(--t2);margin-bottom:6px;">Modul Bisnis</label>
                <select id="mdc-module" class="input" style="width:100%;">
                  <option value="hris">HRIS (Kepegawaian & Absensi)</option>
                  <option value="finance">Finance (Faktur & Transaksi)</option>
                  <option value="crm">CRM (Sales & Opportunities)</option>
                  <option value="pm">Project Management (Tasks)</option>
                </select>
              </div>
              <div>
                <label style="display:block;font-size:11px;font-weight:600;color:var(--t2);margin-bottom:6px;">Template Provider</label>
                <input type="text" id="mdc-provider" class="input" style="width:100%;" value="custom_api" placeholder="e.g. horilla, accurate, custom_api">
              </div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px;">
              <div>
                <label style="display:block;font-size:11px;font-weight:600;color:var(--t2);margin-bottom:6px;">Nama Konektor</label>
                <input type="text" id="mdc-name" class="input" style="width:100%;" placeholder="e.g. Horilla HRMS Presensi" required>
              </div>
              <div>
                <label style="display:block;font-size:11px;font-weight:600;color:var(--t2);margin-bottom:6px;">Slug Unik (ID)</label>
                <input type="text" id="mdc-slug" class="input" style="width:100%;" placeholder="e.g. horilla-attendance" required>
              </div>
            </div>

            <!-- Endpoint Configuration -->
            <div style="border-top:1px solid var(--border);padding-top:18px;margin-top:20px;margin-bottom:16px;">
              <div style="font-size:11px;font-weight:700;color:var(--t2);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:12px;">Endpoint API Sistem Klien</div>
              <div style="display:grid;grid-template-columns:2.5fr 1.5fr 1fr;gap:12px;">
                <div>
                  <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Base URL</label>
                  <input type="url" id="mdc-base-url" class="input" style="width:100%;" placeholder="https://hris.kodeno.id" required>
                </div>
                <div>
                  <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Endpoint Path</label>
                  <input type="text" id="mdc-endpoint" class="input" style="width:100%;" placeholder="/api/attendance/attendance/" required>
                </div>
                <div>
                  <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Method</label>
                  <select id="mdc-method" class="input" style="width:100%;">
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- Auth Configuration -->
            <div style="border-top:1px solid var(--border);padding-top:18px;margin-top:20px;margin-bottom:16px;">
              <div style="font-size:11px;font-weight:700;color:var(--t2);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:12px;">Metode Autentikasi</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:12px;">
                <div>
                  <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Tipe Auth</label>
                  <select id="mdc-auth-type" class="input" style="width:100%;">
                    <option value="login_jwt">login_jwt: Login Dinamis JWT (Horilla HRMS)</option>
                    <option value="bearer">bearer: Bearer Token (Twenty CRM, Stripe)</option>
                    <option value="api_key">api_key: Header Kustom (X-API-KEY)</option>
                    <option value="basic">basic: HTTP Basic Auth (Username & Password)</option>
                    <option value="none">none: Publik (Tanpa Autentikasi)</option>
                    <option value="oauth2">oauth2: OAuth 2.0 (Client ID & Secret)</option>
                    <option value="accurate_api_token">accurate_api_token: Accurate Online (API Token &amp; Signature Secret)</option>
                  </select>
                </div>
                <div id="wrap-auth-header">
                  <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Nama Header Auth</label>
                  <input type="text" id="mdc-header-key" class="input" style="width:100%;" value="Authorization">
                </div>
              </div>

              <!-- Dynamic Credential Fields -->
              <div id="wrap-auth-credentials" style="background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:14px;margin-top:10px;">
                <div id="auth-desc-hint" style="font-size:11.5px;color:var(--t2);line-height:1.5;margin-bottom:12px;padding:10px 12px;background:var(--surface);border:1px solid var(--border);border-radius:6px;"></div>

                <!-- Username & Password (for login_jwt and basic) -->
                <div id="auth-field-userpass" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
                  <div>
                    <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Username / Email API</label>
                    <input type="text" id="mdc-cred-user" class="input" style="width:100%;" placeholder="admin@client.com">
                  </div>
                  <div>
                    <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Password API</label>
                    <input type="password" id="mdc-cred-pass" class="input" style="width:100%;" placeholder="••••••••">
                  </div>
                </div>

                <!-- Token Path & Login URL for login_jwt -->
                <div id="auth-field-tokenpath" style="margin-bottom:12px;">
                  <div style="display:grid;grid-template-columns:1.5fr 1fr;gap:12px;">
                    <div>
                      <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Login URL Override (Opsional)</label>
                      <input type="text" id="mdc-cred-login-url" class="input" style="width:100%;" placeholder="/api/auth/login/">
                    </div>
                    <div>
                      <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">JSON Path Token Hasil Login</label>
                      <input type="text" id="mdc-token-path" class="input" style="width:100%;" value="token" placeholder="token">
                    </div>
                  </div>
                </div>

                <!-- Token / API Key (for bearer and api_key) -->
                <div id="auth-field-token" style="display:none;margin-bottom:12px;">
                  <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;" id="lbl-cred-token">Token / API Key</label>
                  <input type="password" id="mdc-cred-token" class="input" style="width:100%;" placeholder="Masukkan token rahasia">
                </div>

                <!-- OAuth 2.0 Credentials (for oauth2) -->
                <div id="auth-field-oauth2" style="display:none;margin-bottom:12px;">
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
                    <div>
                      <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Client ID</label>
                      <input type="text" id="mdc-cred-client-id" class="input" style="width:100%;" placeholder="client_id_xxx">
                    </div>
                    <div>
                      <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Client Secret</label>
                      <input type="password" id="mdc-cred-client-secret" class="input" style="width:100%;" placeholder="client_secret_xxx">
                    </div>
                  </div>
                  <div style="display:grid;grid-template-columns:1.5fr 1fr;gap:12px;">
                    <div>
                      <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">OAuth2 Token URL</label>
                      <input type="url" id="mdc-cred-token-url" class="input" style="width:100%;" placeholder="https://zeus.accurate.id/oauth/token">
                    </div>
                    <div>
                      <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Scope (Opsional)</label>
                      <input type="text" id="mdc-cred-scope" class="input" style="width:100%;" placeholder="e.g. sales_read offline_access">
                    </div>
                  </div>
                </div>

                <!-- Accurate Online API Token + Signature Secret (for accurate_api_token) -->
                <div id="auth-field-accurate" style="display:none;margin-bottom:12px;">
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                    <div>
                      <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">API Token Accurate (aat...)</label>
                      <input type="password" id="mdc-cred-accurate-token" class="input" style="width:100%;" placeholder="aat.MTUw...">
                    </div>
                    <div>
                      <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Signature Secret (HMAC-SHA256)</label>
                      <input type="password" id="mdc-cred-accurate-secret" class="input" style="width:100%;" placeholder="Masukkan Signature Secret">
                    </div>
                  </div>
                </div>

                <!-- None (Public API) -->
                <div id="auth-field-none" style="display:none;color:var(--t3);font-size:11.5px;padding:4px 0;">
                  Endpoint ini bersifat publik dan tidak memerlukan kredensial autentikasi.
                </div>
              </div>
            </div>

            <!-- Target Google Sheet -->
            <div style="border-top:1px solid var(--border);padding-top:18px;margin-top:20px;margin-bottom:16px;">
              <div style="font-size:11px;font-weight:700;color:var(--t2);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:12px;">Target Google Sheets (Staging Buffer)</div>
              <div style="display:grid;grid-template-columns:2fr 1fr;gap:12px;">
                <div>
                  <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Spreadsheet ID atau URL Lengkap</label>
                  <input type="text" id="mdc-sheet-id" class="input" style="width:100%;" placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms" required>
                  <div style="font-size:11px;color:var(--t3);margin-top:6px;">(URL Google Sheet dapat ditempel langsung, ID akan diekstrak otomatis)</div>
                </div>
                <div>
                  <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Nama Tab (Sheet Tab)</label>
                  <input type="text" id="mdc-sheet-name" class="input" style="width:100%;" value="Sheet1" placeholder="e.g. HRIS_Attendance" required>
                </div>
              </div>
            </div>

            <!-- Schedule Cron -->
            <div style="border-top:1px solid var(--border);padding-top:18px;margin-top:20px;margin-bottom:16px;">
              <div style="font-size:11px;font-weight:700;color:var(--t2);text-transform:uppercase;letter-spacing:0.6px;margin-bottom:12px;">Jadwal Ekstraksi Otomatis</div>
              <div style="display:grid;grid-template-columns:1.5fr 1fr;gap:12px;">
                <div>
                  <label style="display:block;font-size:11px;font-weight:600;color:var(--t2);margin-bottom:6px;">Cron Expression</label>
                  <input type="text" id="mdc-cron" class="input" style="width:100%;" value="0 */30 * * * *">
                </div>
                <div>
                  <label style="display:block;font-size:11px;color:var(--t3);margin-bottom:6px;">Pilihan Cepat</label>
                  <select id="mdc-cron-preset" class="input" style="width:100%;">
                    <option value="0 */30 * * * *">Tiap 30 Menit</option>
                    <option value="0 0 * * * *">Tiap Jam Tepat</option>
                    <option value="0 0 18 * * *">Tiap Hari Jam 18:00</option>
                    <option value="0 */15 * * * *">Tiap 15 Menit</option>
                  </select>
                </div>
              </div>
            </div>

            <!-- Test Connection Result Box -->
            <div id="mdc-test-result" style="display:none;padding:12px 14px;border-radius:8px;font-size:12px;margin-bottom:16px;"></div>

            <!-- Footer Action Buttons -->
            <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--border);padding-top:18px;margin-top:20px;">
              <button type="button" class="btn btn-secondary" id="btn-test-ping">
                Uji Koneksi
              </button>
              <div style="display:flex;gap:10px;">
                <button type="button" class="btn btn-ghost" id="btn-cancel-form">Batal</button>
                <button type="submit" class="btn btn-primary" id="btn-save-connector">Simpan Konektor</button>
              </div>
            </div>
          </form>
        </div>

      </div>

      <!-- Modal Footer (Only shown on List view) -->
      <div id="mdc-footer-bar" style="border-top:1px solid var(--border);padding:14px 24px;display:flex;justify-content:flex-end;background:var(--surface);flex-shrink:0;">
        <button class="btn btn-secondary btn-sm" id="mdc-done">Selesai</button>
      </div>
    </div>
  `;

  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('#mdc-close').onclick = close;
  ov.querySelector('#mdc-done').onclick = close;

  // View Switching
  const viewList = ov.querySelector('#mdc-view-list');
  const viewForm = ov.querySelector('#mdc-view-form');
  const tabList = ov.querySelector('#mdc-tab-list');
  const tabAdd = ov.querySelector('#mdc-tab-add');
  const footerBar = ov.querySelector('#mdc-footer-bar');

  const showList = () => {
    viewList.style.display = 'block';
    viewForm.style.display = 'none';
    tabList.className = 'btn btn-sm btn-primary';
    tabAdd.className = 'btn btn-sm btn-secondary';
    footerBar.style.display = 'flex';
    loadConnectors();
  };

  const showForm = (item = null) => {
    viewList.style.display = 'none';
    viewForm.style.display = 'block';
    tabList.className = 'btn btn-sm btn-secondary';
    tabAdd.className = 'btn btn-sm btn-primary';
    footerBar.style.display = 'none';
    resetForm(item);
  };

  tabList.onclick = showList;
  tabAdd.onclick = () => showForm(null);
  ov.querySelector('#btn-cancel-form').onclick = showList;

  // Preset Cron listener
  ov.querySelector('#mdc-cron-preset').onchange = (e) => {
    ov.querySelector('#mdc-cron').value = e.target.value;
  };

  // Auth Method Switcher
  const authSelect = ov.querySelector('#mdc-auth-type');
  const fieldUserPass = ov.querySelector('#auth-field-userpass');
  const fieldToken = ov.querySelector('#auth-field-token');
  const fieldTokenPath = ov.querySelector('#auth-field-tokenpath');
  const fieldOAuth2 = ov.querySelector('#auth-field-oauth2');
  const fieldAccurate = ov.querySelector('#auth-field-accurate');
  const fieldNone = ov.querySelector('#auth-field-none');
  const wrapHeaderKey = ov.querySelector('#wrap-auth-header');
  const authDescHint = ov.querySelector('#auth-desc-hint');
  const lblToken = ov.querySelector('#lbl-cred-token');
  const headerKeyInput = ov.querySelector('#mdc-header-key');

  const updateAuthUI = () => {
    const method = authSelect.value;
    fieldUserPass.style.display = 'none';
    fieldToken.style.display = 'none';
    fieldTokenPath.style.display = 'none';
    fieldOAuth2.style.display = 'none';
    fieldAccurate.style.display = 'none';
    fieldNone.style.display = 'none';
    wrapHeaderKey.style.display = 'none';

    if (method === 'login_jwt') {
      authDescHint.innerHTML = '<b>login_jwt:</b> Handshake POST username & password ke endpoint login untuk mendapatkan access token JWT dinamis (Horilla HRMS).';
      fieldUserPass.style.display = 'grid';
      fieldTokenPath.style.display = 'block';
      wrapHeaderKey.style.display = 'block';
      if (!headerKeyInput.value || headerKeyInput.value === 'X-API-KEY') headerKeyInput.value = 'Authorization';
    } else if (method === 'bearer') {
      authDescHint.innerHTML = '<b>bearer:</b> Mengirim token statis pada header <code>Authorization: Bearer &lt;token&gt;</code> (Twenty CRM, Stripe, SaaS modern).';
      fieldToken.style.display = 'block';
      lblToken.textContent = 'Bearer Access Token';
      wrapHeaderKey.style.display = 'block';
      if (!headerKeyInput.value || headerKeyInput.value === 'X-API-KEY') headerKeyInput.value = 'Authorization';
    } else if (method === 'api_key') {
      authDescHint.innerHTML = '<b>api_key:</b> Mengirim kunci rahasia pada custom header (misal <code>X-API-KEY</code>).';
      fieldToken.style.display = 'block';
      lblToken.textContent = 'API Key Secret';
      wrapHeaderKey.style.display = 'block';
      if (!headerKeyInput.value || headerKeyInput.value === 'Authorization') headerKeyInput.value = 'X-API-KEY';
    } else if (method === 'basic') {
      authDescHint.innerHTML = '<b>basic:</b> Mengirim kredensial username & password Base64 pada header HTTP Basic Auth.';
      fieldUserPass.style.display = 'grid';
      wrapHeaderKey.style.display = 'none';
    } else if (method === 'none') {
      authDescHint.innerHTML = '<b>none:</b> Endpoint publik tanpa proteksi kredensial.';
      fieldNone.style.display = 'block';
      wrapHeaderKey.style.display = 'none';
    } else if (method === 'oauth2') {
      authDescHint.innerHTML = '<b>OAuth 2.0:</b> Pertukaran Client ID & Secret ke Token URL untuk generate access token otomatis (Client Credentials).';
      fieldOAuth2.style.display = 'block';
      wrapHeaderKey.style.display = 'block';
      if (!headerKeyInput.value || headerKeyInput.value === 'X-API-KEY') headerKeyInput.value = 'Authorization';
    } else if (method === 'accurate_api_token') {
      authDescHint.innerHTML = '<b>accurate_api_token:</b> Autentikasi permanen Accurate Online menggunakan <code>API Token (aat...)</code> dan tanda tangan kriptografi <code>HMAC-SHA256 (X-Api-Signature &amp; X-Api-Timestamp)</code> dari Signature Secret.';
      fieldAccurate.style.display = 'block';
      wrapHeaderKey.style.display = 'none';
      headerKeyInput.value = 'Authorization';
    }
  };

  authSelect.onchange = updateAuthUI;

  // Google Sheet URL auto-extractor
  const sheetInput = ov.querySelector('#mdc-sheet-id');
  sheetInput.oninput = () => {
    const val = sheetInput.value.trim();
    const match = val.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (match && match[1]) {
      sheetInput.value = match[1];
      toast('Spreadsheet ID otomatis diekstrak dari URL!', 'info');
    }
  };

  // Quick Templates Click Handlers
  ov.querySelector('#tpl-horilla').onclick = () => {
    ov.querySelector('#mdc-module').value = 'hris';
    ov.querySelector('#mdc-provider').value = 'horilla';
    ov.querySelector('#mdc-name').value = 'Horilla HRMS Presensi';
    ov.querySelector('#mdc-slug').value = 'horilla-attendance';
    ov.querySelector('#mdc-base-url').value = 'https://hris.kodeno.id';
    ov.querySelector('#mdc-endpoint').value = '/api/attendance/attendance/';
    ov.querySelector('#mdc-cred-login-url').value = '/api/auth/login/';
    ov.querySelector('#mdc-method').value = 'GET';
    authSelect.value = 'login_jwt';
    ov.querySelector('#mdc-token-path').value = 'access';
    ov.querySelector('#mdc-sheet-name').value = 'HRIS_Attendance';
    updateAuthUI();
  };

  ov.querySelector('#tpl-horilla-emp').onclick = () => {
    ov.querySelector('#mdc-module').value = 'hris';
    ov.querySelector('#mdc-provider').value = 'horilla';
    ov.querySelector('#mdc-name').value = 'Horilla HRMS Master Karyawan';
    ov.querySelector('#mdc-slug').value = 'horilla-employees';
    ov.querySelector('#mdc-base-url').value = 'https://hris.kodeno.id';
    ov.querySelector('#mdc-endpoint').value = '/api/employee/list/employees/';
    ov.querySelector('#mdc-cred-login-url').value = '/api/auth/login/';
    ov.querySelector('#mdc-method').value = 'GET';
    authSelect.value = 'login_jwt';
    ov.querySelector('#mdc-token-path').value = 'access';
    ov.querySelector('#mdc-sheet-name').value = 'HRIS_Employees';
    updateAuthUI();
  };

  ov.querySelector('#tpl-horilla-leave').onclick = () => {
    ov.querySelector('#mdc-module').value = 'hris';
    ov.querySelector('#mdc-provider').value = 'horilla';
    ov.querySelector('#mdc-name').value = 'Horilla HRMS Cuti & Izin';
    ov.querySelector('#mdc-slug').value = 'horilla-leaves';
    ov.querySelector('#mdc-base-url').value = 'https://hris.kodeno.id';
    ov.querySelector('#mdc-endpoint').value = '/api/leave/request/';
    ov.querySelector('#mdc-cred-login-url').value = '/api/auth/login/';
    ov.querySelector('#mdc-method').value = 'GET';
    authSelect.value = 'login_jwt';
    ov.querySelector('#mdc-token-path').value = 'access';
    ov.querySelector('#mdc-sheet-name').value = 'HRIS_Leaves';
    updateAuthUI();
  };

  ov.querySelector('#tpl-accurate').onclick = () => {
    ov.querySelector('#mdc-module').value = 'finance';
    ov.querySelector('#mdc-provider').value = 'accurate';
    ov.querySelector('#mdc-name').value = 'Accurate ERP Penjualan';
    ov.querySelector('#mdc-slug').value = 'accurate-sales-invoice';
    ov.querySelector('#mdc-base-url').value = 'https://odin.accurate.id';
    ov.querySelector('#mdc-endpoint').value = '/accurate/api/sales-invoice/list.do';
    ov.querySelector('#mdc-method').value = 'GET';
    authSelect.value = 'accurate_api_token';
    ov.querySelector('#mdc-header-key').value = 'Authorization';
    ov.querySelector('#mdc-sheet-name').value = 'Finance_Invoices';
    updateAuthUI();
  };

  ov.querySelector('#tpl-twenty').onclick = () => {
    ov.querySelector('#mdc-module').value = 'crm';
    ov.querySelector('#mdc-provider').value = 'twenty';
    ov.querySelector('#mdc-name').value = 'Twenty CRM Peluang Deals';
    ov.querySelector('#mdc-slug').value = 'twenty-crm-deals';
    ov.querySelector('#mdc-base-url').value = 'https://api.twenty.com';
    ov.querySelector('#mdc-endpoint').value = '/rest/opportunities';
    ov.querySelector('#mdc-method').value = 'GET';
    authSelect.value = 'bearer';
    ov.querySelector('#mdc-header-key').value = 'Authorization';
    ov.querySelector('#mdc-sheet-name').value = 'CRM_Opportunities';
    updateAuthUI();
  };

  ov.querySelector('#tpl-custom').onclick = () => {
    ov.querySelector('#mdc-provider').value = 'custom_api';
    ov.querySelector('#mdc-name').value = '';
    ov.querySelector('#mdc-slug').value = '';
    ov.querySelector('#mdc-base-url').value = '';
    ov.querySelector('#mdc-endpoint').value = '';
  };

  // Reset / Populate Form
  const resetForm = (item) => {
    const testBox = ov.querySelector('#mdc-test-result');
    testBox.style.display = 'none';

    if (item) {
      ov.querySelector('#mdc-edit-id').value = item.id;
      ov.querySelector('#mdc-module').value = item.module_type;
      ov.querySelector('#mdc-provider').value = item.provider_template;
      ov.querySelector('#mdc-name').value = item.connector_name;
      ov.querySelector('#mdc-slug').value = item.connector_slug;
      ov.querySelector('#mdc-slug').disabled = true; // slug tidak boleh diubah saat edit
      ov.querySelector('#mdc-base-url').value = item.base_url;
      ov.querySelector('#mdc-endpoint').value = item.endpoint_path;
      ov.querySelector('#mdc-method').value = item.http_method || 'GET';
      authSelect.value = item.auth_method;
      ov.querySelector('#mdc-header-key').value = item.auth_header_key || 'Authorization';
      ov.querySelector('#mdc-token-path').value = item.token_path || '';
      ov.querySelector('#mdc-sheet-id').value = item.spreadsheet_id;
      ov.querySelector('#mdc-sheet-name').value = item.sheet_name;
      ov.querySelector('#mdc-cron').value = item.cron_expression || '0 */30 * * * *';
      ov.querySelector('#mdc-cred-user').value = item.credentials?.username || '';
      ov.querySelector('#mdc-cred-pass').value = '';
      ov.querySelector('#mdc-cred-token').value = item.credentials?.apiKey || item.credentials?.token || '';
      ov.querySelector('#mdc-cred-client-id').value = item.credentials?.client_id || '';
      ov.querySelector('#mdc-cred-client-secret').value = '';
      ov.querySelector('#mdc-cred-token-url').value = item.credentials?.token_url || '';
      ov.querySelector('#mdc-cred-scope').value = item.credentials?.scope || '';
      ov.querySelector('#mdc-cred-login-url').value = item.credentials?.login_url || '';
      ov.querySelector('#mdc-cred-accurate-token').value = item.credentials?.api_token || '';
      ov.querySelector('#mdc-cred-accurate-secret').value = '';
      ov.querySelector('#btn-save-connector').textContent = 'Perbarui Konektor';
    } else {
      ov.querySelector('#mdc-edit-id').value = '';
      ov.querySelector('#mdc-slug').disabled = false;
      ov.querySelector('#mdc-form').reset();
      ov.querySelector('#mdc-sheet-name').value = 'Sheet1';
      ov.querySelector('#mdc-cron').value = '0 */30 * * * *';
      ov.querySelector('#mdc-token-path').value = 'access';
      ov.querySelector('#mdc-cred-user').value = '';
      ov.querySelector('#mdc-cred-pass').value = '';
      ov.querySelector('#mdc-cred-token').value = '';
      ov.querySelector('#mdc-cred-client-id').value = '';
      ov.querySelector('#mdc-cred-client-secret').value = '';
      ov.querySelector('#mdc-cred-token-url').value = '';
      ov.querySelector('#mdc-cred-scope').value = '';
      ov.querySelector('#mdc-cred-login-url').value = '';
      ov.querySelector('#mdc-cred-accurate-token').value = '';
      ov.querySelector('#mdc-cred-accurate-secret').value = '';
      authSelect.value = 'login_jwt';
      ov.querySelector('#btn-save-connector').textContent = 'Simpan Konektor';
    }
    updateAuthUI();
  };

  // Load Connectors List
  let cachedConnectors = [];
  const loadConnectors = async () => {
    const listWrap = ov.querySelector('#mdc-list-container');
    const loading = ov.querySelector('#mdc-list-loading');
    loading.style.display = 'block';
    listWrap.innerHTML = '';

    try {
      const res = await api('GET', `/api/v3/admin/companies/${companyId}/connectors`);
      loading.style.display = 'none';
      cachedConnectors = res.data || [];

      if (cachedConnectors.length === 0) {
        listWrap.innerHTML = `
          <div style="text-align:center;padding:32px;color:var(--t3);font-size:12px;background:var(--surface2);border-radius:8px;">
            Belum ada Data Connector untuk perusahaan ini.<br/>
            Klik tombol <b>Tambah Konektor Baru</b> di atas untuk menghubungkan API sistem klien.
          </div>
        `;
        return;
      }

      listWrap.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${cachedConnectors.map(c => `
            <div style="border:1px solid var(--border);border-radius:8px;padding:12px;background:var(--surface2);">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span style="font-weight:600;font-size:13px;color:var(--t1);">${esc(c.connector_name)}</span>
                    <span class="badge badge-purple" style="font-size:10px;text-transform:uppercase;">${esc(c.module_type)}</span>
                    <span class="badge ${c.is_active ? 'badge-green' : 'badge-red'}" style="font-size:10px;">${c.is_active ? 'Aktif' : 'Non-aktif'}</span>
                  </div>
                  <div style="color:var(--t3);font-size:11px;font-family:monospace;margin-top:2px;">
                    <code>${esc(c.connector_slug)}</code> &bull; Template: <b>${esc(c.provider_template)}</b>
                  </div>
                </div>
                <div style="display:flex;gap:6px;">
                  <button class="btn btn-secondary btn-sm" data-action="ping-c" data-id="${c.id}">Test Ping</button>
                  <button class="btn btn-ghost btn-sm" data-action="edit-c" data-id="${c.id}">Edit</button>
                  <button class="btn btn-danger btn-sm" data-action="del-c" data-id="${c.id}" data-slug="${esc(c.connector_slug)}">Hapus</button>
                </div>
              </div>

              <div style="display:grid;grid-template-columns:1.8fr 1.5fr 1fr;gap:8px;font-size:11px;color:var(--t2);background:var(--surface);border-radius:6px;padding:8px;">
                <div>
                  <div style="color:var(--t3);font-size:10px;">API ENDPOINT:</div>
                  <div style="word-break:break-all;"><b>${esc(c.http_method)}</b> ${esc(c.base_url)}${esc(c.endpoint_path)}</div>
                  <div style="color:var(--t3);margin-top:2px;">Auth: <span class="badge badge-gray" style="font-size:9px;">${esc(c.auth_method)}</span></div>
                </div>
                <div>
                  <div style="color:var(--t3);font-size:10px;">TARGET GOOGLE SHEET:</div>
                  <div>
                    <a href="https://docs.google.com/spreadsheets/d/${esc(c.spreadsheet_id)}" target="_blank" style="color:var(--accent);text-decoration:underline;">
                      Buka Spreadsheet ↗
                    </a>
                  </div>
                  <div style="color:var(--t3);margin-top:2px;">Tab: <b>${esc(c.sheet_name)}</b></div>
                </div>
                <div>
                  <div style="color:var(--t3);font-size:10px;">JADWAL & STATUS:</div>
                  <div><code>${esc(c.cron_expression)}</code></div>
                  <div style="margin-top:2px;">
                    <span class="badge ${c.last_sync_status === 'success' ? 'badge-green' : (c.last_sync_status === 'failed' ? 'badge-red' : 'badge-gray')}" style="font-size:9px;">
                      ${esc(c.last_sync_status)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `;

      // Button Handlers inside List
      listWrap.querySelectorAll('[data-action="edit-c"]').forEach(btn => {
        btn.onclick = () => {
          const item = cachedConnectors.find(x => x.id === btn.dataset.id);
          if (item) showForm(item);
        };
      });

      listWrap.querySelectorAll('[data-action="del-c"]').forEach(btn => {
        btn.onclick = async () => {
          if (!confirm(`Hapus konektor '${btn.dataset.slug}'? Tindakan ini tidak dapat dibatalkan.`)) return;
          try {
            await api('DELETE', `/api/v3/admin/companies/${companyId}/connectors/${btn.dataset.id}`);
            toast('Konektor berhasil dihapus.', 'success');
            await loadConnectors();
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      });

      listWrap.querySelectorAll('[data-action="ping-c"]').forEach(btn => {
        btn.onclick = async () => {
          const item = cachedConnectors.find(x => x.id === btn.dataset.id);
          if (!item) return;
          btn.disabled = true;
          btn.textContent = 'Menghubungkan...';
          try {
            const pingRes = await api('POST', `/api/v3/admin/companies/${companyId}/connectors/test-connection`, {
              connector_id: item.id,
              base_url: item.base_url,
              endpoint_path: item.endpoint_path,
              http_method: item.http_method,
              auth_method: item.auth_method,
              auth_header_key: item.auth_header_key,
              credentials: item.credentials,
              token_path: item.token_path
            });
            alert(`${pingRes.message}\nLatency: ${pingRes.latencyMs}ms\nStatus: ${pingRes.statusCode} OK`);
          } catch (pingErr) {
            alert(`Uji koneksi gagal:\n${pingErr.message}`);
          } finally {
            btn.disabled = false;
            btn.textContent = 'Test Ping';
          }
        };
      });

    } catch (err) {
      loading.style.display = 'none';
      listWrap.innerHTML = `<div style="color:var(--red);font-size:12px;padding:12px;">Gagal memuat konektor: ${esc(err.message)}</div>`;
    }
  };

  // Ping Test Handler in Form
  ov.querySelector('#btn-test-ping').onclick = async () => {
    const testBox = ov.querySelector('#mdc-test-result');
    const btnPing = ov.querySelector('#btn-test-ping');

    const base_url = ov.querySelector('#mdc-base-url').value.trim();
    const endpoint_path = ov.querySelector('#mdc-endpoint').value.trim();
    const http_method = ov.querySelector('#mdc-method').value;
    const auth_method = authSelect.value;
    const auth_header_key = ov.querySelector('#mdc-header-key').value.trim();
    const token_path = ov.querySelector('#mdc-token-path').value.trim();

    const credentials = {};
    if (auth_method === 'login_jwt' || auth_method === 'basic') {
      credentials.username = ov.querySelector('#mdc-cred-user').value.trim();
      credentials.password = ov.querySelector('#mdc-cred-pass').value;
      if (auth_method === 'login_jwt') {
        const lUrl = ov.querySelector('#mdc-cred-login-url').value.trim();
        if (lUrl) credentials.login_url = lUrl;
      }
    } else if (auth_method === 'bearer' || auth_method === 'api_key') {
      credentials.apiKey = ov.querySelector('#mdc-cred-token').value.trim();
      credentials.token = credentials.apiKey;
    } else if (auth_method === 'oauth2') {
      credentials.client_id = ov.querySelector('#mdc-cred-client-id').value.trim();
      credentials.client_secret = ov.querySelector('#mdc-cred-client-secret').value;
      credentials.token_url = ov.querySelector('#mdc-cred-token-url').value.trim();
      credentials.scope = ov.querySelector('#mdc-cred-scope').value.trim();
    } else if (auth_method === 'accurate_api_token') {
      credentials.api_token = ov.querySelector('#mdc-cred-accurate-token').value.trim();
      credentials.signature_secret = ov.querySelector('#mdc-cred-accurate-secret').value.trim();
    }

    if (!base_url || !endpoint_path) {
      toast('Isi Base URL dan Endpoint Path terlebih dahulu.', 'error');
      return;
    }

    testBox.style.display = 'block';
    testBox.style.background = 'var(--surface2)';
    testBox.style.color = 'var(--t2)';
    testBox.innerHTML = 'Menghubungi target API klien...';
    btnPing.disabled = true;

    try {
      const editId = ov.querySelector('#mdc-edit-id').value;
      const res = await api('POST', `/api/v3/admin/companies/${companyId}/connectors/test-connection`, {
        connector_id: editId || undefined,
        base_url,
        endpoint_path,
        http_method,
        auth_method,
        auth_header_key,
        credentials,
        token_path
      });

      testBox.style.background = 'rgba(16, 185, 129, 0.1)';
      testBox.style.border = '1px solid #10b981';
      testBox.style.color = '#10b981';
      testBox.innerHTML = `
        <div style="font-weight:600;margin-bottom:4px;">${esc(res.message)}</div>
        <div style="font-size:11px;color:var(--t2);">Response Preview:</div>
        <pre style="background:var(--surface);padding:6px;border-radius:4px;max-height:100px;overflow:auto;font-size:10px;margin-top:2px;">${esc(JSON.stringify(res.preview, null, 2))}</pre>
      `;
    } catch (err) {
      testBox.style.background = 'rgba(239, 68, 68, 0.1)';
      testBox.style.border = '1px solid #ef4444';
      testBox.style.color = '#ef4444';
      testBox.innerHTML = `<b>Gagal Terhubung:</b> ${esc(err.message)}`;
    } finally {
      btnPing.disabled = false;
    }
  };

  // Submit Save/Update Form
  ov.querySelector('#mdc-form').onsubmit = async (e) => {
    e.preventDefault();
    const editId = ov.querySelector('#mdc-edit-id').value;
    const btnSave = ov.querySelector('#btn-save-connector');

    const connector_name = ov.querySelector('#mdc-name').value.trim();
    const connector_slug = ov.querySelector('#mdc-slug').value.trim();
    const module_type = ov.querySelector('#mdc-module').value;
    const provider_template = ov.querySelector('#mdc-provider').value.trim() || 'custom_api';
    const base_url = ov.querySelector('#mdc-base-url').value.trim();
    const endpoint_path = ov.querySelector('#mdc-endpoint').value.trim();
    const http_method = ov.querySelector('#mdc-method').value;
    const auth_method = authSelect.value;
    const auth_header_key = ov.querySelector('#mdc-header-key').value.trim();
    const token_path = ov.querySelector('#mdc-token-path').value.trim();
    const spreadsheet_id = ov.querySelector('#mdc-sheet-id').value.trim();
    const sheet_name = ov.querySelector('#mdc-sheet-name').value.trim();
    const cron_expression = ov.querySelector('#mdc-cron').value.trim();

    const credentials = {};
    const uVal = ov.querySelector('#mdc-cred-user').value.trim();
    const pVal = ov.querySelector('#mdc-cred-pass').value;
    const tVal = ov.querySelector('#mdc-cred-token').value.trim();
    const cIdVal = ov.querySelector('#mdc-cred-client-id').value.trim();
    const cSecVal = ov.querySelector('#mdc-cred-client-secret').value;
    const tUrlVal = ov.querySelector('#mdc-cred-token-url').value.trim();
    const scopeVal = ov.querySelector('#mdc-cred-scope').value.trim();
    const loginUrlVal = ov.querySelector('#mdc-cred-login-url').value.trim();
    const accTokenVal = ov.querySelector('#mdc-cred-accurate-token').value.trim();
    const accSecretVal = ov.querySelector('#mdc-cred-accurate-secret').value.trim();

    if (uVal) credentials.username = uVal;
    if (pVal) credentials.password = pVal;
    if (tVal) {
      credentials.token = tVal;
      credentials.apiKey = tVal;
    }
    if (cIdVal) credentials.client_id = cIdVal;
    if (cSecVal) credentials.client_secret = cSecVal;
    if (tUrlVal) credentials.token_url = tUrlVal;
    if (scopeVal) credentials.scope = scopeVal;
    if (loginUrlVal) credentials.login_url = loginUrlVal;
    if (accTokenVal) credentials.api_token = accTokenVal;
    if (accSecretVal) credentials.signature_secret = accSecretVal;

    const payload = {
      connector_name,
      connector_slug,
      module_type,
      provider_template,
      base_url,
      endpoint_path,
      http_method,
      auth_method,
      auth_header_key,
      token_path,
      credentials,
      spreadsheet_id,
      sheet_name,
      cron_expression
    };

    btnSave.disabled = true;
    btnSave.textContent = 'Menyimpan...';

    try {
      if (editId) {
        await api('PUT', `/api/v3/admin/companies/${companyId}/connectors/${editId}`, payload);
        toast('Konektor berhasil diperbarui!', 'success');
      } else {
        await api('POST', `/api/v3/admin/companies/${companyId}/connectors`, payload);
        toast('Konektor baru berhasil didaftarkan!', 'success');
      }
      showList();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btnSave.disabled = false;
      btnSave.textContent = editId ? 'Perbarui Konektor' : 'Simpan Konektor';
    }
  };

  // Initial Load
  loadConnectors();
}

/* ════════════════════════════════════════════════════════════════════════════
   SUB-AGENTS & PROMPTS MANAGEMENT PAGE
════════════════════════════════════════════════════════════════════════════ */
async function renderAgentsPage() {
  const c = document.getElementById('page-agents');
  if (!c) return;
  c.innerHTML = `<div class="admin-page"><div style="color:var(--t3);font-size:13px;margin:auto">Memuat konfigurasi Sub-Agents...</div></div>`;

  let agents = [];
  try {
    const res = await api('GET', '/api/agents');
    agents = res?.agents || [];
  } catch (e) {
    toast(e.message, 'error');
  }

  const agentCardsHtml = agents.map(ag => {
    const promptSnippet = (ag.system_prompt || '')
      .replace(/[\r\n]+/g, ' ')
      .slice(0, 130) + '...';

    return `
      <div class="data-card" style="display:flex;flex-direction:column;justify-content:space-between;border-radius:12px;padding:18px;border-top:3px solid var(--accent);background:var(--surface);">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <div class="user-avatar" style="width:28px;height:28px;font-size:10px;font-weight:600;flex-shrink:0;">${initials(ag.name)}</div>
              <div>
                <div style="font-weight:600;font-size:14px;color:var(--t1)">${esc(ag.name)}</div>
                <div style="font-size:11px;color:var(--t3);font-family:monospace">slug: ${esc(ag.slug)}</div>
              </div>
            </div>
            <span class="badge ${ag.is_active ? 'badge-green' : 'badge-gray'}">${ag.is_active ? 'Aktif' : 'Nonaktif'}</span>
          </div>
          
          <div style="font-size:12px;color:var(--t2);margin-bottom:12px;line-height:1.5;">
            ${esc(ag.description || 'Tidak ada deskripsi.')}
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">
            <span class="badge badge-blue">Model: ${esc(ag.model || 'gpt-4o-mini')}</span>
            <span class="badge badge-gray">Temp: ${ag.temperature ?? 0.3}</span>
            <span class="badge badge-gray">Max: ${ag.max_tokens || 2000}</span>
          </div>

          <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:10px 12px;font-size:11px;color:var(--t2);font-family:monospace;margin-bottom:14px;line-height:1.5;">
            <div style="font-weight:600;color:var(--t3);margin-bottom:4px;font-family:sans-serif;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;">Cuplikan Prompt Sistem:</div>
            ${esc(promptSnippet)}
          </div>
        </div>

        <div style="display:flex;gap:8px;margin-top:auto;padding-top:12px;border-top:1px solid var(--border);">
          <button class="btn btn-primary btn-sm" style="flex:1;" data-act="edit-agent" data-id="${ag.id}">Edit Prompt</button>
          <button class="btn btn-ghost btn-sm" data-act="view-versions" data-id="${ag.id}" title="Riwayat Versi Prompt">Riwayat</button>
        </div>
      </div>
    `;
  }).join('');

  c.innerHTML = `
    <div class="admin-page">
      <div class="page-header">
        <div>
          <div class="page-title">Manajemen Sub-Agent AI & System Prompt</div>
          <div class="page-sub">${agents.length} sub-agent terkonfigurasi untuk eksekusi intent dan knowledge base RAG</div>
        </div>
        ${currentUser.role === 'superadmin' || currentUser.role === 'admin' ? `
          <button class="btn btn-secondary" id="btn-reseed-agents">Inisialisasi Standar</button>
        ` : ''}
      </div>

      ${agents.length === 0 ? `
        <div class="data-card" style="padding:48px 24px;text-align:center;">
          <div style="font-size:15px;font-weight:600;color:var(--t1);margin-bottom:6px;">
            Belum Ada Sub-Agent Terdaftar
          </div>
          <div style="font-size:13px;color:var(--t3);max-width:440px;margin:0 auto 20px;line-height:1.5;">
            Konfigurasi persona dan prompt agen AI belum diinisialisasi di basis data platform AMI. Klik tombol di bawah untuk membuat agen standar (Supervisor, Assistant, Finance, HR, Produksi, Sales).
          </div>
          <button class="btn btn-primary" id="btn-seed-empty">Inisialisasi Sub-Agent Standar</button>
        </div>
      ` : `
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(340px, 1fr));gap:16px;">
          ${agentCardsHtml}
        </div>
      `}
    </div>
  `;

  const doSeed = async () => {
    try {
      await api('POST', '/api/agents/seed');
      toast('Sub-agent standar berhasil diinisialisasi!', 'success');
      await renderAgentsPage();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  c.querySelector('#btn-reseed-agents')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Inisialisasi Sub-Agent Standar?',
      message: 'Agen default (Supervisor, Assistant, Finance, HR, Produksi, Sales) akan diperbarui ke konfigurasi dasar.',
      confirmText: 'Lanjutkan',
      cancelText: 'Batal'
    });
    if (ok) doSeed();
  });

  c.querySelector('#btn-seed-empty')?.addEventListener('click', doSeed);

  // Event handlers
  c.querySelectorAll('[data-act="edit-agent"]').forEach(btn => {
    btn.onclick = () => {
      const ag = agents.find(a => a.id === btn.dataset.id);
      if (ag) agentConfigModal(ag);
    };
  });

  c.querySelectorAll('[data-act="view-versions"]').forEach(btn => {
    btn.onclick = () => {
      const ag = agents.find(a => a.id === btn.dataset.id);
      if (ag) agentVersionsModal(ag);
    };
  });
}

async function agentConfigModal(agent) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';

  ov.innerHTML = `
    <div class="modal" style="max-width:720px;width:95%;max-height:90vh;display:flex;flex-direction:column;">
      <div class="modal-header" style="flex-shrink:0;">
        <div class="modal-title">Edit Konfigurasi Sub-Agent: ${esc(agent.name)}</div>
        <button class="modal-close" id="mc">&times;</button>
      </div>

      <div class="modal-body" style="overflow-y:auto;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Nama Agen</label>
            <input class="input" id="ag-name" value="${esc(agent.name)}" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Slug (Identifier)</label>
            <input class="input" id="ag-slug" value="${esc(agent.slug)}" disabled />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Deskripsi / Peran Agen (Digunakan Supervisor untuk Routing Intent)</label>
          <input class="input" id="ag-desc" value="${esc(agent.description || '')}" />
        </div>

        <div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:12px;margin-bottom:12px;">
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Model LLM</label>
            <input class="input" id="ag-model" value="${esc(agent.model || 'gpt-4o-mini')}" placeholder="gpt-4o-mini, gemini-1.5-flash, dll" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Temperature (0.0 - 1.0)</label>
            <input type="number" step="0.1" min="0" max="1" class="input" id="ag-temp" value="${agent.temperature ?? 0.3}" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label class="form-label">Max Tokens</label>
            <input type="number" class="input" id="ag-tokens" value="${agent.max_tokens || 2000}" />
          </div>
        </div>

        <div class="form-group" style="margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <label class="form-label" style="margin-bottom:0;">System Prompt / Instruksi Perilaku Agen</label>
            <div style="font-size:11px;color:var(--t3);">Klik tag untuk menyisipkan variabel:</div>
          </div>
          
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
            <button type="button" class="btn btn-ghost btn-sm tag-insert-btn" data-tag="{{user_name}}" style="font-size:11px;padding:2px 8px;">+ {{user_name}}</button>
            <button type="button" class="btn btn-ghost btn-sm tag-insert-btn" data-tag="{{company_name}}" style="font-size:11px;padding:2px 8px;">+ {{company_name}}</button>
            <button type="button" class="btn btn-ghost btn-sm tag-insert-btn" data-tag="{{user_roles}}" style="font-size:11px;padding:2px 8px;">+ {{user_roles}}</button>
            <button type="button" class="btn btn-ghost btn-sm tag-insert-btn" data-tag="{{current_date}}" style="font-size:11px;padding:2px 8px;">+ {{current_date}}</button>
          </div>

          <textarea class="input" id="ag-prompt" rows="12" style="font-family:monospace;font-size:12px;line-height:1.5;resize:vertical;">${esc(agent.system_prompt || '')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label">Catatan Perubahan (Opsional, untuk riwayat audit versi)</label>
          <input class="input" id="ag-note" placeholder="Contoh: Menambahkan instruksi format tabel rupiah" />
        </div>
      </div>

      <div class="modal-footer" style="flex-shrink:0;">
        <button class="btn btn-ghost" id="m-cancel">Batal</button>
        <button class="btn btn-primary" id="m-save">Simpan Konfigurasi</button>
      </div>
    </div>
  `;

  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('#mc').onclick = close;
  ov.querySelector('#m-cancel').onclick = close;
  ov.addEventListener('click', e => { if (e.target === ov) close(); });

  const promptArea = ov.querySelector('#ag-prompt');
  ov.querySelectorAll('.tag-insert-btn').forEach(b => {
    b.onclick = () => {
      const tag = b.dataset.tag;
      const start = promptArea.selectionStart;
      const end = promptArea.selectionEnd;
      const val = promptArea.value;
      promptArea.value = val.substring(0, start) + tag + val.substring(end);
      promptArea.focus();
      promptArea.selectionStart = promptArea.selectionEnd = start + tag.length;
    };
  });

  ov.querySelector('#m-save').onclick = async () => {
    const name = ov.querySelector('#ag-name').value.trim();
    const description = ov.querySelector('#ag-desc').value.trim();
    const model = ov.querySelector('#ag-model').value.trim();
    const temperature = parseFloat(ov.querySelector('#ag-temp').value);
    const max_tokens = parseInt(ov.querySelector('#ag-tokens').value, 10);
    const system_prompt = promptArea.value.trim();
    const change_note = ov.querySelector('#ag-note').value.trim();

    if (!name || !system_prompt) {
      return toast('Nama dan System Prompt tidak boleh kosong.', 'error');
    }

    try {
      await api('PUT', `/api/agents/${agent.id}`, {
        name,
        description,
        model,
        temperature,
        max_tokens,
        system_prompt,
        change_note
      });
      toast(`Konfigurasi agen ${name} berhasil disimpan!`, 'success');
      close();
      await renderAgentsPage();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}

async function agentVersionsModal(agent) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';

  ov.innerHTML = `
    <div class="modal" style="max-width:650px;width:95%;max-height:85vh;display:flex;flex-direction:column;">
      <div class="modal-header" style="flex-shrink:0;">
        <div class="modal-title">Riwayat Versi Prompt: ${esc(agent.name)}</div>
        <button class="modal-close" id="mc">&times;</button>
      </div>

      <div class="modal-body" style="overflow-y:auto;padding-right:12px;">
        <div id="versions-container" style="color:var(--t3);font-size:13px;padding:20px;text-align:center;">Memuat riwayat versi...</div>
      </div>

      <div class="modal-footer" style="flex-shrink:0;">
        <button class="btn btn-ghost" id="m-close-footer">Tutup</button>
      </div>
    </div>
  `;

  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('#mc').onclick = close;
  ov.querySelector('#m-close-footer').onclick = close;
  ov.addEventListener('click', e => { if (e.target === ov) close(); });

  try {
    const res = await api('GET', `/api/agents/${agent.id}/versions`);
    const versions = res?.versions || [];
    const container = ov.querySelector('#versions-container');

    if (versions.length === 0) {
      container.innerHTML = `<div class="empty-state">Belum ada riwayat revisi prompt untuk agen ini.</div>`;
      return;
    }

    container.innerHTML = versions.map(v => `
      <div style="border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:10px;background:var(--bg-card);text-align:left;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <div style="font-weight:600;font-size:12px;color:var(--t1)">
            ${esc(v.change_note || 'Pembaruan prompt')}
          </div>
          <div style="font-size:11px;color:var(--t3);">
            ${new Date(v.created_at).toLocaleString('id-ID')}
          </div>
        </div>

        <div style="font-size:11px;color:var(--t3);margin-bottom:8px;">
          Diubah oleh: <span style="color:var(--t2);font-weight:500;">${esc(v.changed_by_name || 'Admin')}</span> | Model: ${esc(v.model || '-')} | Temp: ${v.temperature ?? '-'}
        </div>

        <div style="background:var(--bg-surface);border:1px solid var(--border);border-radius:6px;padding:8px;font-family:monospace;font-size:11px;color:var(--t2);max-height:80px;overflow-y:auto;margin-bottom:10px;line-height:1.4;">
          ${esc(v.system_prompt)}
        </div>

        <button class="btn btn-danger btn-sm rollback-btn" data-vid="${v.id}" style="font-size:11px;padding:4px 10px;">
          ↺ Kembalikan ke Versi Ini
        </button>
      </div>
    `).join('');

    container.querySelectorAll('.rollback-btn').forEach(b => {
      b.onclick = async () => {
        if (!confirm('Apakah Anda yakin ingin mengembalikan prompt agen ke versi ini? Versi saat ini akan diarsipkan.')) return;
        try {
          await api('POST', `/api/agents/${agent.id}/rollback/${b.dataset.vid}`);
          toast('Prompt berhasil di-rollback!', 'success');
          close();
          await renderAgentsPage();
        } catch (err) {
          toast(err.message, 'error');
        }
      };
    });

  } catch (err) {
    ov.querySelector('#versions-container').innerHTML = `<div style="color:var(--danger);">${esc(err.message)}</div>`;
  }
}

/* ════════════════════════════════════════════════════════════════════════════
   KNOWLEDGE BASE & RAG DOCUMENTS MANAGEMENT PAGE
════════════════════════════════════════════════════════════════════════════ */
let activeSelectedKbId = null;

async function renderKnowledgePage() {
  const c = document.getElementById('page-knowledge');
  if (!c) return;
  c.innerHTML = `<div class="admin-page"><div style="color:var(--t3);font-size:13px;margin:auto">Memuat Knowledge Base...</div></div>`;

  let kbs = [];
  try {
    kbs = await api('GET', '/api/knowledge-bases');
  } catch (e) {
    toast(e.message, 'error');
  }

  if (kbs.length > 0 && (!activeSelectedKbId || !kbs.some(k => k.id === activeSelectedKbId))) {
    activeSelectedKbId = kbs[0].id;
  }

  let docs = [];
  if (activeSelectedKbId) {
    try {
      docs = await api('GET', `/api/knowledge-bases/${activeSelectedKbId}/documents`);
    } catch (e) { }
  }

  const activeKb = kbs.find(k => k.id === activeSelectedKbId) || null;

  const kbCardsHtml = kbs.map(kb => {
    const isSelected = kb.id === activeSelectedKbId;
    return `
      <div class="data-card ${isSelected ? 'active-kb-card' : ''}" style="cursor:pointer;border-radius:8px;padding:12px 14px;border:${isSelected ? '1px solid var(--accent)' : '1px solid var(--border)'};background:${isSelected ? 'var(--accent-bg)' : 'var(--surface)'};margin-bottom:8px;transition:var(--ease);" data-act="select-kb" data-id="${kb.id}">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <div style="font-weight:600;font-size:13px;color:var(--t1);">
            ${esc(kb.name)}
          </div>
          <span class="badge badge-blue">${kb.document_count || 0} Dokumen</span>
        </div>
        <div style="font-size:12px;color:var(--t3);line-height:1.4;margin-bottom:8px;">
          ${esc(kb.description || 'Tidak ada deskripsi.')}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;padding-top:6px;border-top:1px solid var(--border);">
          <span style="font-size:11px;color:var(--t3);">${kb.total_chunks || 0} Chunks</span>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-ghost btn-xs" style="font-size:11px;padding:2px 8px;" data-act="assign-kb" data-id="${kb.id}" data-name="${esc(kb.name)}">Hubungkan</button>
            <button class="btn btn-ghost btn-xs" style="font-size:11px;padding:2px 8px;color:var(--red);" data-act="delete-kb" data-id="${kb.id}">Hapus</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const docRowsHtml = docs.map((doc, idx) => {
    const tagsHtml = (doc.tags || []).map(t => `<span class="badge badge-gray" style="font-size:9px;">#${esc(t)}</span>`).join(' ');
    const sizeKb = doc.size_bytes ? `${Math.round(doc.size_bytes / 1024)} KB` : '-';
    return `
      <tr>
        <td style="font-size:12px;color:var(--t3);text-align:center;">${idx + 1}</td>
        <td>
          <div style="font-weight:500;font-size:13px;color:var(--t1);">
            ${esc(doc.file_name)}
          </div>
          ${doc.summary ? `<div style="font-size:11px;color:var(--t3);margin-top:2px;">${esc(doc.summary)}</div>` : ''}
        </td>
        <td><span class="badge badge-blue">${esc(doc.category || 'General')}</span></td>
        <td>${tagsHtml || '<span style="color:var(--t3);font-size:11px;">-</span>'}</td>
        <td style="font-size:12px;color:var(--t2);">${sizeKb}</td>
        <td style="text-align:center;"><span class="badge badge-green">${doc.chunk_count || 0}</span></td>
        <td style="font-size:12px;color:var(--t3);">${new Date(doc.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
        <td style="text-align:right;">
          <button class="btn btn-ghost btn-sm" style="color:var(--red);" data-act="delete-doc" data-id="${doc.id}">Hapus</button>
        </td>
      </tr>
    `;
  }).join('');

  c.innerHTML = `
    <div class="admin-page">
      <div class="page-header" style="margin-bottom:16px;">
        <div>
          <div class="page-title">Knowledge Base & Dokumen SOP (Vector RAG)</div>
          <div class="page-sub">Kelola arsip pengetahuan, SOP, dan panduan perusahaan yang diindeks ke Qdrant untuk memperkaya kecerdasan Sub-Agent AI</div>
        </div>
        <div style="display:flex;gap:10px;align-items:center;">
          <button class="btn btn-secondary" id="btn-create-kb">Buat Knowledge Base</button>
          ${activeKb ? `
            <button class="btn btn-primary" id="btn-upload-doc">Unggah Dokumen</button>
          ` : ''}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:320px 1fr;gap:20px;align-items:start;">
        <!-- Sisi Kiri: Koleksi Knowledge Base -->
        <div class="data-card" style="display:flex;flex-direction:column;">
          <div style="padding:14px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;background:var(--surface-2);">
            <span style="font-weight:600;font-size:12px;color:var(--t2);text-transform:uppercase;letter-spacing:0.5px;">Koleksi Knowledge Base</span>
            <span class="badge badge-blue">${kbs.length} Koleksi</span>
          </div>
          <div style="padding:12px;display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 280px);overflow-y:auto;">
            ${kbCardsHtml || `
              <div class="empty-state" style="padding:36px 16px;text-align:center;">
                <div style="font-weight:600;font-size:13px;color:var(--t1);margin-bottom:4px;">Belum Ada Koleksi</div>
                <div style="font-size:12px;color:var(--t3);line-height:1.4;">Klik tombol <strong>"Buat Knowledge Base"</strong> di atas untuk membuat ruang arsip pertama.</div>
              </div>
            `}
          </div>
        </div>

        <!-- Sisi Kanan: Daftar Dokumen Terindeks -->
        <div class="data-card">
          ${activeKb ? `
            <div style="padding:14px 18px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;background:var(--surface-2);">
              <div>
                <div style="font-weight:600;font-size:14px;color:var(--t1);">
                  ${esc(activeKb.name)}
                </div>
                <div style="font-size:12px;color:var(--t3);margin-top:2px;">${esc(activeKb.description || 'Arsip pengetahuan')}</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="badge badge-blue">${docs.length} Dokumen</span>
                <span class="badge badge-gray">${activeKb.total_chunks || 0} Chunks</span>
                <button class="btn btn-primary btn-sm" id="btn-upload-doc-inline" style="margin-left:6px;">Unggah Dokumen</button>
              </div>
            </div>

            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th style="width:36px;text-align:center;">#</th>
                    <th>Nama Dokumen</th>
                    <th>Kategori</th>
                    <th>Tags</th>
                    <th>Ukuran</th>
                    <th style="text-align:center;">Vektor Qdrant</th>
                    <th>Tanggal Ingest</th>
                    <th style="text-align:right;">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  ${docRowsHtml || `<tr><td colspan="8" class="empty-state" style="padding:48px 16px;text-align:center;">Belum ada dokumen di Knowledge Base ini. Klik "+ Unggah Dokumen" untuk mulai mengindeks file PDF, DOCX, atau TXT.</td></tr>`}
                </tbody>
              </table>
            </div>
          ` : `
            <div class="empty-state" style="padding:60px 24px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:360px;">
              <div style="font-size:15px;font-weight:600;color:var(--t1);margin-bottom:6px;">
                Pilih Koleksi Knowledge Base
              </div>
              <div style="font-size:13px;color:var(--t3);max-width:420px;line-height:1.5;margin-bottom:20px;">
                Pilih salah satu koleksi di sisi kiri untuk melihat dokumen SOP, atau buat koleksi baru untuk mengindeks dokumen ke Vector Qdrant.
              </div>
              <button class="btn btn-primary" id="btn-create-kb-empty">Buat Knowledge Base Baru</button>
            </div>
          `}
        </div>
      </div>
    </div>
  `;

  // Attach event handlers
  c.querySelector('#btn-create-kb')?.addEventListener('click', openCreateKbModal);
  c.querySelector('#btn-create-kb-empty')?.addEventListener('click', openCreateKbModal);
  c.querySelector('#btn-upload-doc')?.addEventListener('click', () => openUploadDocModal(activeSelectedKbId));
  c.querySelector('#btn-upload-doc-inline')?.addEventListener('click', () => openUploadDocModal(activeSelectedKbId));

  c.querySelectorAll('[data-act="select-kb"]').forEach(el => {
    el.onclick = (e) => {
      if (e.target.closest('[data-act="assign-kb"]') || e.target.closest('[data-act="delete-kb"]')) return;
      activeSelectedKbId = el.dataset.id;
      renderKnowledgePage();
    };
  });

  c.querySelectorAll('[data-act="assign-kb"]').forEach(el => {
    el.onclick = () => openAssignKbToAgentsModal(el.dataset.id, el.dataset.name);
  });

  c.querySelectorAll('[data-act="delete-kb"]').forEach(el => {
    el.onclick = async () => {
      const ok = await confirmDialog({
        title: 'Hapus Knowledge Base?',
        message: 'Seluruh dokumen dan indeks vektor di Qdrant yang berada di Knowledge Base ini akan dihapus permanen.',
        confirmText: 'Hapus Permanen',
        type: 'danger'
      });
      if (!ok) return;
      try {
        await api('DELETE', `/api/knowledge-bases/${el.dataset.id}`);
        toast('Knowledge Base berhasil dihapus.', 'success');
        activeSelectedKbId = null;
        renderKnowledgePage();
      } catch (err) { toast(err.message, 'error'); }
    };
  });

  c.querySelectorAll('[data-act="delete-doc"]').forEach(el => {
    el.onclick = async () => {
      const ok = await confirmDialog({
        title: 'Hapus Dokumen?',
        message: 'Dokumen ini akan dihapus dari basis data dan seluruh poin vektor di Qdrant akan dibersihkan.',
        confirmText: 'Hapus',
        type: 'danger'
      });
      if (!ok) return;
      try {
        await api('DELETE', `/api/knowledge-documents/${el.dataset.id}`);
        toast('Dokumen dan vektor berhasil dihapus.', 'success');
        renderKnowledgePage();
      } catch (err) { toast(err.message, 'error'); }
    };
  });
}

function openCreateKbModal() {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `
    <div class="modal" style="max-width:480px;width:95%;">
      <div class="modal-header">
        <div class="modal-title">Buat Knowledge Base Baru</div>
        <button class="modal-close" id="mc">&times;</button>
      </div>
      <form id="kb-form" class="modal-body">
        <div class="form-group">
          <label class="form-label">Nama Knowledge Base</label>
          <input type="text" id="kb-name" class="form-input" placeholder="contoh: SOP Finansial & Operasional 2026" required />
        </div>
        <div class="form-group">
          <label class="form-label">Deskripsi</label>
          <textarea id="kb-desc" class="form-input" rows="3" placeholder="Penjelasan isi dan tujuan dokumen dalam knowledge base ini..."></textarea>
        </div>
        <div class="modal-footer" style="padding-top:12px;">
          <button type="button" class="btn btn-ghost" id="mc-btn">Batal</button>
          <button type="submit" class="btn btn-primary">Simpan Knowledge Base</button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('#mc').onclick = close;
  ov.querySelector('#mc-btn').onclick = close;
  ov.addEventListener('click', e => { if (e.target === ov) close(); });

  ov.querySelector('#kb-form').onsubmit = async (e) => {
    e.preventDefault();
    const name = ov.querySelector('#kb-name').value.trim();
    const description = ov.querySelector('#kb-desc').value.trim();
    try {
      const res = await api('POST', '/api/knowledge-bases', { name, description });
      toast('Knowledge Base berhasil dibuat!', 'success');
      activeSelectedKbId = res.id;
      close();
      renderKnowledgePage();
    } catch (err) { toast(err.message, 'error'); }
  };
}

function openUploadDocModal(kbId) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `
    <div class="modal" style="max-width:540px;width:95%;">
      <div class="modal-header">
        <div class="modal-title">Unggah & Ingest Dokumen (Vector RAG)</div>
        <button class="modal-close" id="mc">&times;</button>
      </div>
      <form id="doc-upload-form" class="modal-body">
        <div class="form-group">
          <label class="form-label">Pilih Berkas (PDF, DOCX, TXT, MD)</label>
          <input type="file" id="doc-file" class="form-input" accept=".pdf,.docx,.txt,.md" required />
          <div style="font-size:11px;color:var(--t3);margin-top:4px;">
            File akan diurai teksnya, dibagi per-chunk, di-embed ke vektor Qdrant, lalu file sementara dihapus secara aman.
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="form-group">
            <label class="form-label">Kategori</label>
            <select id="doc-category" class="form-input">
              <option value="SOP">SOP & Panduan</option>
              <option value="Policy">Kebijakan Perusahaan</option>
              <option value="Finance">Keuangan & Pajak</option>
              <option value="HR">HR & Ketenagakerjaan</option>
              <option value="Production">Produksi & Gudang</option>
              <option value="Sales">Sales & CRM</option>
              <option value="General" selected>Umum</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Tahun Berlaku</label>
            <input type="number" id="doc-year" class="form-input" value="${new Date().getFullYear()}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Tags (dipisahkan tanda koma)</label>
          <input type="text" id="doc-tags" class="form-input" placeholder="contoh: reimbers, cuti, klaim, standard" />
        </div>

        <div class="form-group">
          <label class="form-label">Catatan Singkat</label>
          <input type="text" id="doc-summary" class="form-input" placeholder="Ringkasan atau tujuan dokumen..." />
        </div>

        <div id="upload-status" style="display:none;padding:10px;background:var(--bg-surface);border-radius:8px;font-size:12px;color:var(--t2);text-align:center;margin-top:10px;">
          ⏳ Sedang mengekstrak teks, membuat chunks, dan menghasilkan vektor...
        </div>

        <div class="modal-footer" style="padding-top:14px;">
          <button type="button" class="btn btn-ghost" id="mc-btn">Batal</button>
          <button type="submit" class="btn btn-primary" id="btn-submit-upload">Unggah & Indeks Sekarang</button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('#mc').onclick = close;
  ov.querySelector('#mc-btn').onclick = close;
  ov.addEventListener('click', e => { if (e.target === ov) close(); });

  ov.querySelector('#doc-upload-form').onsubmit = async (e) => {
    e.preventDefault();
    const fileInput = ov.querySelector('#doc-file');
    if (!fileInput.files || fileInput.files.length === 0) {
      toast('Silakan pilih berkas dokumen terlebih dahulu.', 'error');
      return;
    }

    const formData = new FormData();
    formData.append('document', fileInput.files[0]);
    formData.append('category', ov.querySelector('#doc-category').value);
    formData.append('valid_year', ov.querySelector('#doc-year').value);
    formData.append('tags', ov.querySelector('#doc-tags').value);
    formData.append('summary', ov.querySelector('#doc-summary').value);

    const statusEl = ov.querySelector('#upload-status');
    const submitBtn = ov.querySelector('#btn-submit-upload');
    statusEl.style.display = 'block';
    submitBtn.disabled = true;

    try {
      const res = await fetch(`/api/knowledge-bases/${kbId}/upload`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengunggah dokumen.');

      toast(data.message || 'Dokumen berhasil di-ingest dan diindeks!', 'success');
      close();
      renderKnowledgePage();
    } catch (err) {
      toast(err.message, 'error');
      statusEl.style.display = 'none';
      submitBtn.disabled = false;
    }
  };
}

async function openAssignKbToAgentsModal(kbId, kbName) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `
    <div class="modal" style="max-width:500px;width:95%;">
      <div class="modal-header">
        <div class="modal-title">Hubungkan Sub-Agent ke Knowledge Base</div>
        <button class="modal-close" id="mc">&times;</button>
      </div>
      <div class="modal-body">
        <div style="font-size:12px;color:var(--t3);margin-bottom:12px;">
          Pilih Sub-Agent mana saja yang berhak mengakses dokumen di dalam <strong>${esc(kbName)}</strong> saat menjawab pertanyaan user.
        </div>
        <div id="assign-agents-list" style="color:var(--t3);font-size:13px;padding:16px 0;text-align:center;">
          Memuat daftar agen...
        </div>
      </div>
      <div class="modal-footer" style="padding-top:12px;">
        <button type="button" class="btn btn-ghost" id="mc-btn">Batal</button>
        <button type="button" class="btn btn-primary" id="btn-save-assign">Simpan Perubahan</button>
      </div>
    </div>
  `;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('#mc').onclick = close;
  ov.querySelector('#mc-btn').onclick = close;
  ov.addEventListener('click', e => { if (e.target === ov) close(); });

  try {
    const [agentsRes, kbRes] = await Promise.all([
      api('GET', '/api/agents'),
      api('GET', '/api/knowledge-bases')
    ]);

    const agents = agentsRes?.agents || [];
    const listEl = ov.querySelector('#assign-agents-list');

    // Cek agent mana saja yang sudah terhubung ke KB ini
    const agentAssignStates = await Promise.all(
      agents.map(async (ag) => {
        const assignedKbs = await api('GET', `/api/agents/${ag.id}/knowledge-bases`).catch(() => []);
        const isAssigned = (assignedKbs || []).some(k => k.id === kbId && k.is_assigned);
        return { agent: ag, isAssigned, allKbs: assignedKbs || [] };
      })
    );

    listEl.innerHTML = agentAssignStates.map(({ agent, isAssigned }) => `
      <label style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid var(--border);border-radius:8px;margin-bottom:8px;cursor:pointer;background:var(--bg-card);">
        <div style="display:flex;align-items:center;gap:10px;">
          <input type="checkbox" class="agent-kb-cb" data-agent-id="${agent.id}" ${isAssigned ? 'checked' : ''} style="width:16px;height:16px;cursor:pointer;" />
          <div>
            <div style="font-weight:600;font-size:13px;color:var(--t1);">${esc(agent.name)}</div>
            <div style="font-size:11px;color:var(--t3);">${esc(agent.description || '')}</div>
          </div>
        </div>
        <span class="badge ${isAssigned ? 'badge-green' : 'badge-gray'}" style="font-size:10px;">${isAssigned ? 'Diizinkan' : 'Terkunci'}</span>
      </label>
    `).join('');

    ov.querySelector('#btn-save-assign').onclick = async () => {
      try {
        for (const item of agentAssignStates) {
          const cb = listEl.querySelector(`.agent-kb-cb[data-agent-id="${item.agent.id}"]`);
          const willBeAssigned = cb ? cb.checked : false;

          let currentIds = item.allKbs.filter(k => k.is_assigned).map(k => k.id);
          if (willBeAssigned && !currentIds.includes(kbId)) {
            currentIds.push(kbId);
          } else if (!willBeAssigned && currentIds.includes(kbId)) {
            currentIds = currentIds.filter(id => id !== kbId);
          }

          await api('POST', `/api/agents/${item.agent.id}/knowledge-bases`, {
            knowledgeBaseIds: currentIds
          });
        }

        toast('Hak akses Sub-Agent ke Knowledge Base berhasil diperbarui!', 'success');
        close();
      } catch (err) {
        toast(err.message, 'error');
      }
    };

  } catch (err) {
    ov.querySelector('#assign-agents-list').innerHTML = `<div style="color:var(--danger);">${esc(err.message)}</div>`;
  }
}

/* ════════════════════════════════════════════════════════════════════════════
   INTEGRASI DATABASE (DB-TO-DB CLIENT INGESTION)
════════════════════════════════════════════════════════════════════════════ */


/* ════════════════════════════════════════════════════════════════════════════
   LOG SISTEM & AUDIT PIPELINE (DB SYNC & WEB SCRAPER LOGS)
════════════════════════════════════════════════════════════════════════════ */
let currentLogTypeFilter = 'all';
let currentLogStatusFilter = 'all';
let currentLogPage = 1;
let currentLogLimit = 10;

async function renderSystemLogsPage() {
  const container = document.getElementById('page-logs');
  if (!container) return;
  container.innerHTML = `<div class="admin-page"><div style="color:var(--t3);font-size:13px;margin:auto">Memuat log sistem dan audit pipeline...</div></div>`;

  let summary = { totalRuns24h: 0, successRatePct: 100, totalRecordsIngested24h: 0, failedRuns24h: 0, activeDataSources: 0 };
  let logsData = { total: 0, logs: [] };

  const offset = (currentLogPage - 1) * currentLogLimit;

  try {
    const [sumRes, logsRes] = await Promise.all([
      api('GET', '/api/system-logs/summary').catch(() => summary),
      api('GET', `/api/system-logs?source_type=${currentLogTypeFilter}&status=${currentLogStatusFilter}&limit=${currentLogLimit}&offset=${offset}`)
    ]);
    summary = sumRes || summary;
    logsData = logsRes || logsData;
  } catch (err) {
    toast(err.message, 'error');
  }

  const totalRecords = logsData.total || 0;
  const totalPages = Math.max(1, Math.ceil(totalRecords / currentLogLimit));
  if (currentLogPage > totalPages) currentLogPage = totalPages;
  const startIdx = totalRecords === 0 ? 0 : offset + 1;
  const endIdx = Math.min(totalRecords, offset + (logsData.logs ? logsData.logs.length : 0));

  const logRows = (logsData.logs || []).map(l => {
    let statusBadge = '<span class="badge badge-gray">Idle</span>';
    if (l.status === 'success') {
      statusBadge = '<span class="badge badge-green">Berhasil</span>';
    } else if (l.status === 'warning') {
      statusBadge = '<span class="badge badge-purple">Peringatan</span>';
    } else if (l.status === 'failed') {
      statusBadge = '<span class="badge badge-red">Gagal</span>';
    }

    const typeBadge = l.source_type === 'db_sync'
      ? '<span class="badge badge-blue">DB Sync</span>'
      : '<span class="badge badge-purple">Web Scraper</span>';

    const timestamp = new Date(l.created_at).toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });

    return `
      <tr>
        <td style="color:var(--t2);font-size:12px;white-space:nowrap;">${timestamp}</td>
        <td>${typeBadge}</td>
        <td>
          <div style="font-weight:600;color:var(--t1);font-size:13px;">${esc(l.source_name)}</div>
          ${l.company_name ? `<div style="font-size:11px;color:var(--t3);">${esc(l.company_name)}</div>` : ''}
        </td>
        <td>${statusBadge}</td>
        <td><span class="badge badge-gray" style="font-family:monospace;">${l.records_ingested || 0} baris</span></td>
        <td style="color:var(--t2);font-size:12px;font-family:monospace;">${l.execution_time_ms || 0} ms</td>
        <td style="color:var(--t2);font-size:12.5px;max-width:340px;">
          <div>${esc(l.message || '-')}</div>
          ${l.details && l.details.error ? `<div style="color:var(--red);font-size:11px;margin-top:2px;">${esc(l.details.error)}</div>` : ''}
        </td>
      </tr>
    `;
  }).join('');

  container.innerHTML = `
    <div class="admin-page">
      <div class="page-header">
        <div>
          <div class="page-title">Log Sistem & Audit Pipeline</div>
          <div class="page-sub">Riwayat perubahan & eksekusi sinkronisasi database operasional klien serta web scraper berkala</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary" id="btn-trigger-scraper">Jalankan Scraper Sekarang</button>
          <button class="btn btn-primary" id="btn-refresh-logs">Segarkan Log</button>
        </div>
      </div>

      <!-- KPI Summary Cards -->
      <div class="stat-cards-grid">
        <div class="stat-card">
          <div class="stat-card-title">Total Eksekusi (24 Jam)</div>
          <div class="stat-card-value">${summary.totalRuns24h}</div>
          <div class="stat-card-sub">Dari seluruh pipa data</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-title">Tingkat Keberhasilan</div>
          <div class="stat-card-value" style="color:var(--green);">${summary.successRatePct}%</div>
          <div class="stat-card-sub">Reliabilitas pipa data</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-title">Baris Data Diperbarui</div>
          <div class="stat-card-value">${summary.totalRecordsIngested24h.toLocaleString('id-ID')}</div>
          <div class="stat-card-sub">Metrik finansial & pasar</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-title">Koneksi DB Aktif</div>
          <div class="stat-card-value">${summary.activeDataSources}</div>
          <div class="stat-card-sub">${summary.failedRuns24h > 0 ? `<span style="color:var(--red);">${summary.failedRuns24h} run gagal</span>` : 'Semua berjalan normal'}</div>
        </div>
      </div>

      <!-- Filter Controls -->
      <div class="filter-bar">
        <div class="filter-group">
          <span class="filter-label">Tipe Sumber:</span>
          <select class="filter-select" id="log-filter-type">
            <option value="all" ${currentLogTypeFilter === 'all' ? 'selected' : ''}>Semua Sumber Data</option>
            <option value="db_sync" ${currentLogTypeFilter === 'db_sync' ? 'selected' : ''}>Sinkronisasi DB Klien</option>
            <option value="web_scraper" ${currentLogTypeFilter === 'web_scraper' ? 'selected' : ''}>Web Scraper Berkala</option>
          </select>
        </div>

        <div class="filter-group">
          <span class="filter-label">Status Eksekusi:</span>
          <select class="filter-select" id="log-filter-status">
            <option value="all" ${currentLogStatusFilter === 'all' ? 'selected' : ''}>Semua Status</option>
            <option value="success" ${currentLogStatusFilter === 'success' ? 'selected' : ''}>Berhasil</option>
            <option value="failed" ${currentLogStatusFilter === 'failed' ? 'selected' : ''}>Gagal</option>
          </select>
        </div>
      </div>

      <!-- Logs Data Table -->
      <div class="data-card">
        ${logsData.logs && logsData.logs.length === 0
      ? `<div class="empty-state">Belum ada catatan log aktivitas untuk filter yang dipilih.</div>`
      : `
            <div class="table-wrap table-scroll-container">
              <table>
                <thead>
                  <tr>
                    <th>Waktu (WIB)</th>
                    <th>Kategori</th>
                    <th>Sumber & Tenant</th>
                    <th>Status</th>
                    <th>Baris Data</th>
                    <th>Durasi</th>
                    <th>Pesan & Diagnostik</th>
                  </tr>
                </thead>
                <tbody>
                  ${logRows}
                </tbody>
              </table>
            </div>

            <!-- Pagination Bar -->
            <div class="table-pagination">
              <div>
                Menampilkan <strong style="color:var(--t1);">${startIdx}–${endIdx}</strong> dari <strong style="color:var(--t1);">${totalRecords}</strong> log aktivitas
              </div>
              <div class="pagination-controls">
                <select class="filter-select" id="log-page-size" style="padding: 4px 8px; font-size: 12px;">
                  <option value="10" ${currentLogLimit === 10 ? 'selected' : ''}>10 / halaman</option>
                  <option value="25" ${currentLogLimit === 25 ? 'selected' : ''}>25 / halaman</option>
                  <option value="50" ${currentLogLimit === 50 ? 'selected' : ''}>50 / halaman</option>
                </select>
                <button class="btn btn-ghost btn-sm" id="btn-prev-log" ${currentLogPage <= 1 ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>Sebelumnya</button>
                <span class="page-indicator">Halaman ${currentLogPage} / ${totalPages}</span>
                <button class="btn btn-ghost btn-sm" id="btn-next-log" ${currentLogPage >= totalPages ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>Berikutnya</button>
              </div>
            </div>
          `
    }
      </div>
    </div>
  `;

  // Event handlers
  container.querySelector('#log-filter-type').onchange = (e) => {
    currentLogTypeFilter = e.target.value;
    currentLogPage = 1;
    renderSystemLogsPage();
  };

  container.querySelector('#log-filter-status').onchange = (e) => {
    currentLogStatusFilter = e.target.value;
    currentLogPage = 1;
    renderSystemLogsPage();
  };

  const pageSizeEl = container.querySelector('#log-page-size');
  if (pageSizeEl) {
    pageSizeEl.onchange = (e) => {
      currentLogLimit = parseInt(e.target.value, 10);
      currentLogPage = 1;
      renderSystemLogsPage();
    };
  }

  const prevBtn = container.querySelector('#btn-prev-log');
  if (prevBtn) {
    prevBtn.onclick = () => {
      if (currentLogPage > 1) {
        currentLogPage--;
        renderSystemLogsPage();
      }
    };
  }

  const nextBtn = container.querySelector('#btn-next-log');
  if (nextBtn) {
    nextBtn.onclick = () => {
      if (currentLogPage < totalPages) {
        currentLogPage++;
        renderSystemLogsPage();
      }
    };
  }

  container.querySelector('#btn-refresh-logs').onclick = () => {
    renderSystemLogsPage();
    toast('Data log berhasil disegarkan.', 'success');
  };

  container.querySelector('#btn-trigger-scraper').onclick = async () => {
    const btn = container.querySelector('#btn-trigger-scraper');
    btn.disabled = true;
    btn.textContent = 'Menjalankan Scraper...';
    try {
      const res = await api('POST', '/api/system-logs/trigger-scraper');
      toast(res.message || 'Web Scraper berhasil dieksekusi!', 'success');
      await renderSystemLogsPage();
    } catch (err) {
      toast(`Gagal menjalankan scraper: ${err.message}`, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Jalankan Scraper Sekarang';
    }
  };
}

/* ── Start ─────────────────────────────────────────────────────────────── */
init();


