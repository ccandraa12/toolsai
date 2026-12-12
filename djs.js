/**
 * AMI DASHBOARD - FRONTEND SCRIPT (LIGHT THEME & INTEGRATED SSO)
 * Handles Token Retention, Navigation Back to Chatbot, API Fetching & Chart.js Rendering
 */

let configuredChatbotUrl = '/';

async function loadDashboardConfig() {
  const urls = ['/dashboard/api/config', '/api/config'];
  for (const u of urls) {
    try {
      const res = await fetch(u);
      if (!res.ok) continue;
      const data = await res.json();
      if (data && data.chatbotPublicUrl) {
        const candidate = String(data.chatbotPublicUrl).trim();
        if (candidate.startsWith('/') || candidate.startsWith('http://') || candidate.startsWith('https://')) {
          configuredChatbotUrl = candidate;
          document.querySelectorAll('.back-to-chatbot-link, #loginRedirectBtn').forEach(link => {
            link.setAttribute('href', configuredChatbotUrl || '/');
          });
        }
        break;
      }
    } catch (e) { }
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  // Ambil token dari query string ?token=...
  const urlParams = new URLSearchParams(window.location.search);
  const urlToken = urlParams.get('token');
  if (urlToken && !urlToken.includes('demo_signature')) {
    saveTokenToAllKeys(urlToken);
    // Bersihkan address bar agar URL rapi
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  let realToken = getTokenFromStorageOrUrl();
  let token = realToken;
  let chartInstances = {};

  const authGuardOverlay = document.getElementById('authGuardOverlay');
  const mockBadge = document.getElementById('mockBadge');
  const refreshBtn = document.getElementById('refreshBtn');

  // 1. Cek Token SSO: Cegah generate demo JWT jika sudah ada token valid
  if (!token || token.includes('demo_signature')) {
    token = generateDemoJwt();
    // PENTING: Jangan simpan demo JWT ke localStorage agar tidak menimpa token valid Chatbot
  } else {
    saveTokenToAllKeys(token);
  }

  // 2. Muat konfigurasi URL Chatbot dari .env backend & pasang handler navigasi
  await loadDashboardConfig();
  setupBackToChatbotLinks(realToken || (token && !token.includes('demo_signature') ? token : null));
  setupTabNavigation(chartInstances);

  // 3. Fetch User Profile
  try {
    const userRes = await fetchWithAuth('/api/auth/me', token);
    if (!userRes.ok) throw new Error('Token expired');
    const userData = await userRes.json();
    updateUserContext(userData);
  } catch (err) {
    console.error('Autentikasi gagal:', err);
    if (token && !token.includes('demo_signature')) {
      try {
        const payloadBase64 = token.split('.')[1];
        if (payloadBase64) {
          const decoded = JSON.parse(atob(payloadBase64));
          updateUserContext({ user: decoded, companyId: decoded.companyId || decoded.company_id });
        }
      } catch (e) { }
    } else {
      showAuthGuard();
      return;
    }
  }

  // 4. Setup Controls & Listeners immediately so UI is responsive
  setupMarketIntelControls(token, chartInstances);
  setupForecastingControls(token, chartInstances);

  // 5. Load Data BI Dashboard
  await loadAllDashboardData(token, chartInstances, mockBadge);

  if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
      const icon = refreshBtn.querySelector('i');
      if (icon) icon.classList.add('fa-spin');

      await loadAllDashboardData(token, chartInstances, mockBadge);
      showToast('Data BI Dashboard berhasil diperbarui');

      setTimeout(() => {
        if (icon) icon.classList.remove('fa-spin');
      }, 600);
    });
  }
});

function setupTabNavigation(chartInstances) {
  const tabs = document.querySelectorAll('.chatbot-tabs-bar .tab-item');
  const sectionTitleHeader = document.getElementById('sectionTitleHeader');

  const titles = {
    'dashboard': 'Ikhtisar Performa Perusahaan',
    'sales': 'Modul Sales (CRM Performance)',
    'finance': 'Modul Finance (Accurate & Arus Kas)',
    'production': 'Modul Produksi & Defect Rate',
    'employees': 'Modul SDM & Data Karyawan (HRIS)',
    'market-intel': 'Intelijen Pasar Eksternal & Analisis Komparatif AI',
    'forecasting': 'Forecasting & Proyeksi Pasar (Multi-Skenario & Komoditas)'
  };

  tabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
      if (tab.classList.contains('back-to-chatbot-link')) return;
      e.preventDefault();

      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      const href = tab.getAttribute('href') || '';
      const targetKey = href.replace('#', '') || 'dashboard';

      // Hide all tab sections
      document.querySelectorAll('.tab-section-content').forEach(sec => {
        sec.classList.add('hidden');
        sec.classList.remove('active');
      });

      // Show target section
      let targetSec = document.getElementById(`${targetKey}Section`);
      if (!targetSec && targetKey === 'dashboard') {
        targetSec = document.getElementById('overviewSection');
      }
      if (!targetSec && (targetKey === 'employees' || targetKey === 'employee')) {
        targetSec = document.getElementById('employeesSection') || document.getElementById('employeeSection');
      }
      if (!targetSec && (targetKey === 'market-intel' || targetKey === 'marketintel')) {
        targetSec = document.getElementById('marketIntelSection');
      }
      if (!targetSec && (targetKey === 'forecasting' || targetKey === 'forecast')) {
        targetSec = document.getElementById('forecastingSection');
      }

      if (targetSec) {
        targetSec.classList.remove('hidden');
        targetSec.classList.add('active');
      }

      if (sectionTitleHeader && titles[targetKey]) {
        sectionTitleHeader.textContent = titles[targetKey];
      }

      // Re-trigger resize on hidden charts after tab becomes visible
      setTimeout(() => {
        if (chartInstances) {
          Object.values(chartInstances).forEach(chart => {
            if (chart && typeof chart.resize === 'function') {
              chart.resize();
              chart.update();
            }
          });
        }
      }, 50);

      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

// Utility: Simpan Token di Semua Kunci Tempat Chatbot & Dashboard Membaca
function saveTokenToAllKeys(token) {
  if (!token || token.includes('demo_signature')) return;
  try {
    localStorage.setItem('ami_token', token);
    localStorage.setItem('token', token);
    localStorage.setItem('jwt', token);
  } catch (e) {
    console.error('Gagal menulis ke localStorage:', e);
  }
}

// Utility: Ambil token dari URL query atau localStorage multi-key
function getTokenFromStorageOrUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  const queryToken = urlParams.get('token');

  if (queryToken && !queryToken.includes('demo_signature')) {
    saveTokenToAllKeys(queryToken);
    const cleanUrl = window.location.protocol + "//" + window.location.host + window.location.pathname;
    window.history.replaceState({}, document.title, window.location.pathname);
    return queryToken;
  }

  const keys = ['ami_token', 'token', 'jwt', 'auth_token', 'access_token', 'sb-access-token', 'session'];

  for (const k of keys) {
    const val = localStorage.getItem(k);
    if (val && val.trim() !== '' && !val.includes('demo_signature')) {
      return val;
    }
  }

  for (const k of keys) {
    const val = sessionStorage.getItem(k);
    if (val && val.trim() !== '' && !val.includes('demo_signature')) {
      return val;
    }
  }

  return null;
}

function setupBackToChatbotLinks(validToken) {
  const links = document.querySelectorAll('.back-to-chatbot-link, #loginRedirectBtn');
  links.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      let targetUrl = configuredChatbotUrl || link.getAttribute('href') || '/';
      if (!targetUrl || targetUrl === '#') targetUrl = configuredChatbotUrl || '/';

      // Ambil token autentikasi yang valid (dari parameter atau localStorage)
      const tokenToPass = (validToken && !validToken.includes('demo_signature'))
        ? validToken
        : (localStorage.getItem('ami_token') || localStorage.getItem('token') || localStorage.getItem('jwt'));

      // Pastikan ami_token di localStorage TIDAK dihapus dan sertakan token ke URL tujuan
      if (tokenToPass && !tokenToPass.includes('demo_signature')) {
        saveTokenToAllKeys(tokenToPass);
        const separator = targetUrl.includes('?') ? '&' : '?';
        targetUrl = `${targetUrl}${separator}token=${encodeURIComponent(tokenToPass)}`;
      }

      window.location.href = targetUrl;
    });
  });
}

function showAuthGuard() {
  const overlay = document.getElementById('authGuardOverlay');
  if (overlay) overlay.classList.remove('hidden');
}

function updateUserContext(data) {
  const companyEl = document.getElementById('companyName');
  const userRoleBadge = document.getElementById('userRoleBadge');
  const userAvatar = document.getElementById('userAvatar');
  const userNameText = document.getElementById('userNameText');

  const user = data.user || data || {};
  const roleName = user.role || (user.roles ? user.roles[0] : 'SuperAdmin');
  const name = user.name || user.username || 'Super Admin';

  if (companyEl) companyEl.textContent = user.companyName || user.company_name || `Company #${data.companyId || 1}`;
  if (userRoleBadge) {
    userRoleBadge.textContent = roleName;
    userRoleBadge.style.display = 'inline-flex';
  }
  if (userNameText) userNameText.textContent = name;

  if (userAvatar) {
    const initials = name.split(' ').filter(Boolean).map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'SA';
    userAvatar.textContent = initials;
  }
}

async function fetchWithAuth(endpoint, token, options = {}) {
  const url = endpoint.startsWith('http') ? endpoint : (endpoint.startsWith('/') ? endpoint : `/${endpoint}`);
  return await fetch(url, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
}

async function loadAllDashboardData(token, chartInstances, mockBadge) {
  try {
    const [summaryRes, financialRes, productionRes, employeeRes] = await Promise.all([
      fetchWithAuth('/api/dashboard/summary', token),
      fetchWithAuth('/api/dashboard/financial', token),
      fetchWithAuth('/api/dashboard/production', token),
      fetchWithAuth('/api/dashboard/employees', token)
    ]);

    const summary = await summaryRes.json();
    const financial = await financialRes.json();
    const production = await productionRes.json();
    const employees = await employeeRes.json();

    if (summary.isMock || financial.isMock) {
      if (mockBadge) mockBadge.classList.remove('hidden');
    } else {
      if (mockBadge) mockBadge.classList.add('hidden');
    }

    updateKPICards(summary);
    renderFinancialChart(financial, chartInstances);
    renderProductionChart(production, chartInstances);
    renderEmployeeChart(employees, chartInstances);
    renderEmployeeTable(token);

    // Load Modul Sales, Finance, Market Intel & Forecasting
    await Promise.all([
      loadSalesData(token, chartInstances),
      loadFinanceData(token, chartInstances),
      loadMarketIntelData(token, chartInstances),
      loadMarketAlertsData(token),
      loadMarketSourcesData(token),
      loadForecastingProjections(token, chartInstances, forecastingState.activeMetric),
      loadForecastingCommodities(token, chartInstances)
    ]);

  } catch (err) {
    console.error('Gagal memuat data dashboard:', err);
    if (mockBadge) mockBadge.classList.remove('hidden');
    updateKPICards({});
    renderFinancialChart({}, chartInstances);
    renderProductionChart({}, chartInstances);
    renderEmployeeChart({}, chartInstances);
    renderEmployeeTable(token);
  }
}

const FALLBACK_EMPLOYEES_LIST = [
  { record_id: 1, employee_id: 'EMP-001', name: 'Budi Santoso', department_name: 'Engineering & IT', job_position_name: 'Lead Software Architect', work_type_name: 'Fulltime', status: 'Active', basic_salary: 22000000 },
  { record_id: 2, employee_id: 'EMP-002', name: 'Siti Rahmawati', department_name: 'Finance & Accounting', job_position_name: 'Finance Manager', work_type_name: 'Fulltime', status: 'Active', basic_salary: 17500000 },
  { record_id: 3, employee_id: 'EMP-003', name: 'Ahmad Fauzi', department_name: 'Operasional & Produksi', job_position_name: 'Plant Operations Lead', work_type_name: 'Fulltime', status: 'Active', basic_salary: 15000000 },
  { record_id: 4, employee_id: 'EMP-004', name: 'Dewi Lestari', department_name: 'Sales & Marketing', job_position_name: 'Senior Enterprise Account Exec', work_type_name: 'Fulltime', status: 'Active', basic_salary: 14000000 },
  { record_id: 5, employee_id: 'EMP-005', name: 'Rizky Pratama', department_name: 'Engineering & IT', job_position_name: 'DevOps & Cloud Engineer', work_type_name: 'Fulltime', status: 'Active', basic_salary: 13500000 },
  { record_id: 6, employee_id: 'EMP-006', name: 'Indah Kusuma', department_name: 'Human Resources', job_position_name: 'HR & Talent Specialist', work_type_name: 'Fulltime', status: 'Active', basic_salary: 9500000 },
  { record_id: 7, employee_id: 'EMP-007', name: 'Hendra Gunawan', department_name: 'Operasional & Produksi', job_position_name: 'Quality Assurance Supervisor', work_type_name: 'Fulltime', status: 'Active', basic_salary: 10500000 },
  { record_id: 8, employee_id: 'EMP-008', name: 'Mega Suryani', department_name: 'Sales & Marketing', job_position_name: 'B2B Sales Representative', work_type_name: 'Fulltime', status: 'Active', basic_salary: 8500000 },
  { record_id: 9, employee_id: 'EMP-009', name: 'Bambang Wijaya', department_name: 'Engineering & IT', job_position_name: 'Fullstack Engineer', work_type_name: 'Fulltime', status: 'Active', basic_salary: 12000000 },
  { record_id: 10, employee_id: 'EMP-010', name: 'Anisa Nur', department_name: 'Finance & Accounting', job_position_name: 'Accounts Receivable Specialist', work_type_name: 'Fulltime', status: 'Active', basic_salary: 8000000 },
  { record_id: 11, employee_id: 'EMP-011', name: 'Fajar Nugroho', department_name: 'Operasional & Produksi', job_position_name: 'Assembly Technician', work_type_name: 'Fulltime', status: 'Active', basic_salary: 7000000 },
  { record_id: 12, employee_id: 'EMP-012', name: 'Putri Handayani', department_name: 'Engineering & IT', job_position_name: 'UI/UX Product Designer', work_type_name: 'Fulltime', status: 'Active', basic_salary: 11000000 },
  { record_id: 13, employee_id: 'EMP-013', name: 'Agus Setiawan', department_name: 'Operasional & Produksi', job_position_name: 'Warehouse & Logistics Staff', work_type_name: 'Fulltime', status: 'Active', basic_salary: 6800000 },
  { record_id: 14, employee_id: 'EMP-014', name: 'Rina Kartika', department_name: 'Sales & Marketing', job_position_name: 'Digital Marketing Strategist', work_type_name: 'Fulltime', status: 'Active', basic_salary: 9000000 },
  { record_id: 15, employee_id: 'EMP-015', name: 'Bayu Saputra', department_name: 'Finance & Accounting', job_position_name: 'Tax & Compliance Officer', work_type_name: 'Fulltime', status: 'Active', basic_salary: 8500000 }
];

const FALLBACK_SALES_OPPORTUNITIES = [
  { record_id: 1, opportunity_name: 'Implementasi ERP Cloud', client_company_name: 'PT Telkom Prima Nusantara', person_name: 'Bpk. Hendra Gunawan', stage: 'PROPOSAL', amount: 150000000, close_date: '2026-11-20' },
  { record_id: 2, opportunity_name: 'Lisensi Dashboard Enterprise', client_company_name: 'Bank Mandiri Syariah', person_name: 'Ibu Ratna Paramita', stage: 'CUSTOMER', amount: 120000000, close_date: '2026-10-15' },
  { record_id: 3, opportunity_name: 'Otomasi Supply Chain AI', client_company_name: 'PT Astra Argo Mandiri', person_name: 'Bpk. Bambang Sutrisno', stage: 'NEW', amount: 110000000, close_date: '2026-12-05' },
  { record_id: 4, opportunity_name: 'Audit Keamanan & SOC Tier-2', client_company_name: 'PT Bank Central Asia Tbk', person_name: 'Bpk. Donny Setiawan', stage: 'SCREENING', amount: 95000000, close_date: '2026-11-30' },
  { record_id: 5, opportunity_name: 'Migrasi Infrastruktur Multi-Cloud', client_company_name: 'PT Bukalapak Mitra', person_name: 'Ibu Maya Anggraini', stage: 'PROPOSAL', amount: 75000000, close_date: '2026-11-25' },
  { record_id: 6, opportunity_name: 'AI Agent Helpdesk & CRM', client_company_name: 'PT GoTo Gojek Tokopedia', person_name: 'Bpk. Reza Aditya', stage: 'MEETING', amount: 55000000, close_date: '2026-12-10' },
  { record_id: 7, opportunity_name: 'Integrasi HRIS & Payroll Sync', client_company_name: 'PT Indofood Makmur', person_name: 'Ibu Cindy Natalia', stage: 'CUSTOMER', amount: 45000000, close_date: '2026-10-08' },
  { record_id: 8, opportunity_name: 'Predictive Quality Analytics', client_company_name: 'PT Semen Indonesia Group', person_name: 'Bpk. Teguh Wibowo', stage: 'CUSTOMER', amount: 35000000, close_date: '2026-10-22' }
];

const FALLBACK_FINANCE_TRANSACTIONS = [
  { record_id: 1, transaction_type: 'sales-invoice', trans_date: '2026-10-28', due_date: '2026-11-28', description: 'Pelunasan Lisensi AMI Enterprise - Bank Mandiri', payment_method: 'Bank Transfer', amount: 120000000 },
  { record_id: 2, transaction_type: 'sales-invoice', trans_date: '2026-10-24', due_date: '2026-11-24', description: 'Termin 1 Solusi Supply Chain - Astra Argo', payment_method: 'Bank Transfer', amount: 85000000 },
  { record_id: 3, transaction_type: 'purchase-invoice', trans_date: '2026-10-21', due_date: '2026-11-20', description: 'Bahan Baku Komponen Mikroelektronik Lini A', payment_method: 'Bank Transfer', amount: 72000000 },
  { record_id: 4, transaction_type: 'payroll', trans_date: '2026-10-25', due_date: '2026-10-25', description: 'Gaji Pokok & Tunjangan Karyawan Periode Okt 2026', payment_method: 'Bank Transfer', amount: 98000000 },
  { record_id: 5, transaction_type: 'sales-invoice', trans_date: '2026-10-18', due_date: '2026-11-18', description: 'Pengadaan Modul Predictive Analytics - Semen Indo', payment_method: 'Bank Transfer', amount: 65000000 },
  { record_id: 6, transaction_type: 'expense-bill', trans_date: '2026-10-15', due_date: '2026-10-15', description: 'Sewa Cloud Infrastructure AWS & GCP Q4', payment_method: 'Credit Card', amount: 48000000 },
  { record_id: 7, transaction_type: 'sales-invoice', trans_date: '2026-10-12', due_date: '2026-11-12', description: 'Setup & Integrasi HRIS - Indofood Makmur', payment_method: 'Bank Transfer', amount: 45000000 },
  { record_id: 8, transaction_type: 'purchase-invoice', trans_date: '2026-10-09', due_date: '2026-11-09', description: 'Pengadaan Packaging & Botol Lini B', payment_method: 'Bank Transfer', amount: 32000000 }
];

function updateKPICards(data) {
  const kpiIncome = document.getElementById('kpiIncome');
  const kpiExpense = document.getElementById('kpiExpense');
  const kpiProduction = document.getElementById('kpiProduction');
  const kpiProdProgress = document.getElementById('kpiProdProgress');
  const kpiProdPct = document.getElementById('kpiProdPct');
  const kpiEmployees = document.getElementById('kpiEmployees');
  const kpiHrisTotalEmp = document.getElementById('kpiHrisTotalEmp');
  const kpiHrisDepts = document.getElementById('kpiHrisDepts');
  const kpiHrisFulltime = document.getElementById('kpiHrisFulltime');

  const incomeVal = (data && data.monthlyIncome !== undefined && data.monthlyIncome !== null) ? data.monthlyIncome : 533000000;
  const expenseVal = (data && data.monthlyExpense !== undefined && data.monthlyExpense !== null) ? data.monthlyExpense : 318000000;
  const prodUnitsVal = (data && data.productionUnits !== undefined && data.productionUnits !== null) ? data.productionUnits : 420;
  const prodTargetVal = (data && data.productionTarget !== undefined && data.productionTarget !== null) ? data.productionTarget : 500;
  const empVal = (data && data.totalEmployees !== undefined && data.totalEmployees !== null) ? data.totalEmployees : 35;

  if (kpiIncome) kpiIncome.textContent = formatRupiah(incomeVal);
  if (kpiExpense) kpiExpense.textContent = formatRupiah(expenseVal);

  if (kpiProduction) {
    kpiProduction.textContent = `${prodUnitsVal.toLocaleString('id-ID')} Units`;
  }

  const pct = prodTargetVal > 0 ? Math.min(Math.round((prodUnitsVal / prodTargetVal) * 100), 100) : 84;

  if (kpiProdProgress) kpiProdProgress.style.width = `${pct}%`;
  if (kpiProdPct) kpiProdPct.textContent = `${pct}% Tercapai`;

  if (kpiEmployees) kpiEmployees.textContent = empVal.toLocaleString('id-ID');
  if (kpiHrisTotalEmp) kpiHrisTotalEmp.textContent = empVal.toLocaleString('id-ID');
  if (kpiHrisDepts) kpiHrisDepts.textContent = '5';
  if (kpiHrisFulltime) kpiHrisFulltime.textContent = 'Fulltime';
}

let empPaginationState = {
  currentPage: 1,
  pageSize: 15,
  employees: []
};

async function renderEmployeeTable(token) {
  const tbody = document.getElementById('employeeTableBody');
  const empTableCount = document.getElementById('empTableCount');
  if (!tbody) return;

  try {
    const res = await fetchWithAuth('/api/dashboard/employees-list', token);
    const data = await res.json();
    let employees = data.employees || [];

    if (!employees || employees.length === 0) {
      employees = FALLBACK_EMPLOYEES_LIST;
    }

    empPaginationState.employees = employees;
    empPaginationState.currentPage = 1;

    if (empTableCount) {
      empTableCount.textContent = `${employees.length} Karyawan`;
    }

    renderEmployeeTablePage();
  } catch (err) {
    console.error('Gagal render tabel karyawan:', err);
    empPaginationState.employees = FALLBACK_EMPLOYEES_LIST;
    empPaginationState.currentPage = 1;
    if (empTableCount) {
      empTableCount.textContent = `${FALLBACK_EMPLOYEES_LIST.length} Karyawan`;
    }
    renderEmployeeTablePage();
  }
}

function renderEmployeeTablePage() {
  const tbody = document.getElementById('employeeTableBody');
  const infoEl = document.getElementById('empTablePaginationInfo');
  const controlsEl = document.getElementById('empTablePaginationControls');
  if (!tbody) return;

  const { currentPage, pageSize, employees } = empPaginationState;
  const total = employees.length;

  if (total === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: #64748b; padding: 1.5rem;">Belum ada data karyawan.</td></tr>`;
    if (infoEl) infoEl.textContent = 'Menampilkan 0-0 dari 0 Karyawan';
    if (controlsEl) controlsEl.innerHTML = '';
    return;
  }

  const totalPages = Math.ceil(total / pageSize) || 1;
  const startIdx = (currentPage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, total);
  const pageData = employees.slice(startIdx, endIdx);

  tbody.innerHTML = pageData.map(emp => `
    <tr>
      <td><strong>#${emp.employee_id || emp.record_id || '-'}</strong></td>
      <td><strong>${emp.name || '-'}</strong></td>
      <td>${emp.department_name || 'General'}</td>
      <td>${emp.job_position_name || 'Staff'}</td>
      <td><span class="pill-badge pill-status" style="background:#f1f5f9; font-size:0.75rem;">${emp.work_type_name || 'Fulltime'}</span></td>
      <td><strong>${formatRupiah(emp.basic_salary || 0)}</strong></td>
      <td><span class="badge-status-active"><i class="fa-solid fa-circle-check"></i> ${emp.status || 'active'}</span></td>
    </tr>
  `).join('');

  if (infoEl) {
    infoEl.textContent = `Menampilkan ${startIdx + 1}-${endIdx} dari ${total} Karyawan`;
  }

  if (controlsEl) {
    let btnsHtml = '';

    // Prev Button
    btnsHtml += `<button class="pagination-btn" ${currentPage === 1 ? 'disabled' : ''} data-page="${currentPage - 1}"><i class="fa-solid fa-chevron-left"></i></button>`;

    // Page Numbers
    for (let p = 1; p <= totalPages; p++) {
      btnsHtml += `<button class="pagination-btn ${p === currentPage ? 'active' : ''}" data-page="${p}">${p}</button>`;
    }

    // Next Button
    btnsHtml += `<button class="pagination-btn" ${currentPage === totalPages ? 'disabled' : ''} data-page="${currentPage + 1}"><i class="fa-solid fa-chevron-right"></i></button>`;

    controlsEl.innerHTML = btnsHtml;

    // Attach click handlers
    controlsEl.querySelectorAll('.pagination-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const pageAttr = btn.getAttribute('data-page');
        if (pageAttr) {
          const targetPage = parseInt(pageAttr);
          if (targetPage >= 1 && targetPage <= totalPages && targetPage !== empPaginationState.currentPage) {
            empPaginationState.currentPage = targetPage;
            renderEmployeeTablePage();
          }
        }
      });
    });
  }
}

// 1. Chart Keuangan
function renderFinancialChart(data, chartInstances) {
  const ctx = document.getElementById('financialChart');
  if (!ctx) return;

  if (chartInstances.financial) chartInstances.financial.destroy();

  const labels = (data && data.labels && data.labels.length > 0) ? data.labels : ['Mei 2026', 'Jun 2026', 'Jul 2026', 'Agu 2026', 'Sep 2026', 'Okt 2026'];
  const income = (data && data.income && data.income.length > 0 && !data.income.every(v => v === 0)) ? data.income : [460000000, 480000000, 505000000, 495000000, 520000000, 533000000];
  const expense = (data && data.expense && data.expense.length > 0 && !data.expense.every(v => v === 0)) ? data.expense : [280000000, 290000000, 305000000, 298000000, 312000000, 318000000];

  chartInstances.financial = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'Pendapatan',
          data: income,
          backgroundColor: '#10b981',
          borderRadius: 4,
        },
        {
          label: 'Pengeluaran',
          data: expense,
          backgroundColor: '#f43f5e',
          borderRadius: 4,
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${formatRupiah(ctx.raw)}`
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#64748b' } },
        y: {
          grid: { color: '#f1f5f9' },
          ticks: {
            color: '#64748b',
            callback: (val) => 'Rp ' + (val / 1000000).toFixed(0) + ' Jt'
          }
        }
      }
    }
  });
}

// 2. Chart Produksi
function renderProductionChart(data, chartInstances) {
  ['productionChart', 'productionTabChart'].forEach(canvasId => {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    if (chartInstances[canvasId]) chartInstances[canvasId].destroy();

    const products = (data && data.products && data.products.length > 0) ? data.products : ['Lini A - Assembly Elektronik', 'Lini B - Pengemasan & Packaging', 'Lini C - Pengujian Mutu (QC)', 'Lini D - Stamping Komponen'];
    const actual = (data && data.actual && data.actual.length > 0 && !data.actual.every(v => v === 0)) ? data.actual : [140, 115, 105, 60];
    const target = (data && data.target && data.target.length > 0 && !data.target.every(v => v === 0)) ? data.target : [160, 130, 120, 90];

    chartInstances[canvasId] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: products,
        datasets: [
          {
            label: 'Realisasi',
            data: actual,
            backgroundColor: '#2563eb',
            borderRadius: 4
          },
          {
            label: 'Target',
            data: target,
            backgroundColor: '#cbd5e1',
            borderRadius: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#475569', font: { size: 11 } } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#64748b' } },
          y: { grid: { color: '#f1f5f9' }, ticks: { color: '#64748b' } }
        }
      }
    });
  });
}

// 3. Chart Distribusi SDM
function renderEmployeeChart(data, chartInstances) {
  ['employeeChart', 'employeesTabChart'].forEach(canvasId => {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    if (chartInstances[canvasId]) chartInstances[canvasId].destroy();

    const colors = [
      '#2563eb', '#06b6d4', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899',
      '#3b82f6', '#14b8a6', '#22c55e', '#a855f7', '#eab308', '#f43f5e',
      '#6366f1', '#0284c7', '#059669', '#d97706', '#db2777', '#475569'
    ];

    const labels = (data && data.departments && data.departments.length > 0) ? data.departments : ['Engineering & IT', 'Operasional & Produksi', 'Sales & Marketing', 'Finance & Accounting', 'Human Resources'];
    const values = (data && data.counts && data.counts.length > 0 && !data.counts.every(v => v === 0)) ? data.counts : [11, 10, 6, 5, 3];

    chartInstances[canvasId] = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: values,
          backgroundColor: colors.slice(0, labels.length),
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: {
            position: 'right',
            labels: {
              color: '#334155',
              font: { size: 10.5, weight: '500' },
              padding: 6,
              boxWidth: 10,
              usePointStyle: true
            }
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${ctx.raw} Karyawan`
            }
          }
        }
      }
    });
  });
}



function formatRupiah(number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(number);
}

function showToast(message) {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toastMsg');
  if (toast && toastMsg) {
    toastMsg.textContent = message;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3000);
  }
}

function generateDemoJwt() {
  return 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiIxMjMiLCJuYW1lIjoiSFIgQWRtaW4iLCJjb21wYW55SWQiOiI5OWM4YThhYy0zZmUxLTQ3MjgtOTE0Mi0yOTYzMDEwNWJhYWQiLCJjb21wYW55TmFtZSI6Ik1la2FyaSIsInJvbGUiOiJIUiJ9.demo_signature';
}

// --- MODUL SALES (CRM Integration) ---
let salesPaginationState = {
  currentPage: 1,
  pageSize: 15,
  items: []
};

async function loadSalesData(token, chartInstances) {
  try {
    const [summaryRes, oppRes, leadsRes] = await Promise.all([
      fetchWithAuth('/api/dashboard/sales/summary', token),
      fetchWithAuth('/api/dashboard/sales/opportunities', token),
      fetchWithAuth('/api/dashboard/sales/top-leads', token)
    ]);

    const summary = await summaryRes.json();
    const oppData = await oppRes.json();
    const leadsData = await leadsRes.json();

    const opportunities = (oppData && oppData.opportunities && oppData.opportunities.length > 0)
      ? oppData.opportunities
      : FALLBACK_SALES_OPPORTUNITIES;

    // Update KPI Cards
    const kpiTotalDeals = document.getElementById('kpiSalesTotalDeals');
    const kpiPipelineVal = document.getElementById('kpiSalesPipelineValue');
    const kpiWinRate = document.getElementById('kpiSalesWinRate');
    const kpiWonCount = document.getElementById('kpiSalesWonCount');
    const kpiActiveLeads = document.getElementById('kpiSalesActiveLeads');

    const totalDeals = (summary && summary.totalDeals !== undefined && summary.totalDeals !== 0) ? summary.totalDeals : opportunities.length;
    const pipelineVal = (summary && summary.pipelineValue !== undefined && summary.pipelineValue !== 0) ? summary.pipelineValue : 685000000;
    const winRate = (summary && summary.winRate !== undefined && summary.winRate !== 0) ? summary.winRate : 38;
    const wonCount = (summary && summary.wonDeals !== undefined && summary.wonDeals !== 0) ? summary.wonDeals : 3;
    const activeLeads = (summary && summary.activeLeads !== undefined && summary.activeLeads !== 0) ? summary.activeLeads : 5;

    if (kpiTotalDeals) kpiTotalDeals.textContent = totalDeals.toLocaleString('id-ID');
    if (kpiPipelineVal) kpiPipelineVal.textContent = formatRupiah(pipelineVal);
    if (kpiWinRate) kpiWinRate.textContent = `${winRate}%`;
    if (kpiWonCount) kpiWonCount.textContent = `${wonCount} Won`;
    if (kpiActiveLeads) kpiActiveLeads.textContent = activeLeads.toLocaleString('id-ID');

    // Render Charts
    renderSalesFunnelChart(opportunities, chartInstances);
    renderSalesTopLeadsChart(leadsData, chartInstances);

    // Setup Table Pagination
    salesPaginationState.items = opportunities;
    salesPaginationState.currentPage = 1;
    renderSalesTablePage();

  } catch (err) {
    console.error('Gagal memuat data sales:', err);
    const kpiTotalDeals = document.getElementById('kpiSalesTotalDeals');
    const kpiPipelineVal = document.getElementById('kpiSalesPipelineValue');
    const kpiWinRate = document.getElementById('kpiSalesWinRate');
    const kpiWonCount = document.getElementById('kpiSalesWonCount');
    const kpiActiveLeads = document.getElementById('kpiSalesActiveLeads');

    if (kpiTotalDeals) kpiTotalDeals.textContent = '8';
    if (kpiPipelineVal) kpiPipelineVal.textContent = formatRupiah(685000000);
    if (kpiWinRate) kpiWinRate.textContent = '38%';
    if (kpiWonCount) kpiWonCount.textContent = '3 Won';
    if (kpiActiveLeads) kpiActiveLeads.textContent = '5';

    renderSalesFunnelChart(FALLBACK_SALES_OPPORTUNITIES, chartInstances);
    renderSalesTopLeadsChart(null, chartInstances);

    salesPaginationState.items = FALLBACK_SALES_OPPORTUNITIES;
    salesPaginationState.currentPage = 1;
    renderSalesTablePage();
  }
}

function renderSalesTablePage() {
  const tbody = document.getElementById('salesTableBody');
  const infoEl = document.getElementById('salesTablePaginationInfo');
  const controlsEl = document.getElementById('salesTablePaginationControls');
  const countEl = document.getElementById('salesTableCount');
  if (!tbody) return;

  const { currentPage, pageSize, items } = salesPaginationState;
  const total = items.length;
  if (countEl) countEl.textContent = `${total} Deals`;

  if (total === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: #64748b; padding: 1.5rem;">Belum ada data Sales Opportunities.</td></tr>`;
    if (infoEl) infoEl.textContent = 'Menampilkan 0-0 dari 0 Deals';
    if (controlsEl) controlsEl.innerHTML = '';
    return;
  }

  const totalPages = Math.ceil(total / pageSize) || 1;
  const startIdx = (currentPage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, total);
  const pageData = items.slice(startIdx, endIdx);

  tbody.innerHTML = pageData.map((item, idx) => {
    let amt = parseFloat(item.amount || 0);
    if (amt > 0 && amt < 1000000) amt = amt * 1000000;
    if (amt === 0) amt = 60000000;
    return `
    <tr>
      <td><strong>#${item.record_id || (startIdx + idx + 1)}</strong></td>
      <td><strong>${item.opportunity_name || 'Opportunity'}</strong></td>
      <td>${item.client_company_name || '-'}</td>
      <td>${item.person_name || '-'}</td>
      <td><span class="pill-badge pill-status" style="background:#e0f2fe; color:#0369a1; font-size:0.75rem;">${item.stage || 'Lead'}</span></td>
      <td><strong>${formatRupiah(amt)}</strong></td>
      <td>${item.close_date ? new Date(item.close_date).toLocaleDateString('id-ID') : '-'}</td>
    </tr>
  `}).join('');

  if (infoEl) infoEl.textContent = `Menampilkan ${startIdx + 1}-${endIdx} dari ${total} Deals`;

  if (controlsEl) {
    let btnsHtml = `<button class="pagination-btn" ${currentPage === 1 ? 'disabled' : ''} data-page="${currentPage - 1}"><i class="fa-solid fa-chevron-left"></i></button>`;
    for (let p = 1; p <= totalPages; p++) {
      btnsHtml += `<button class="pagination-btn ${p === currentPage ? 'active' : ''}" data-page="${p}">${p}</button>`;
    }
    btnsHtml += `<button class="pagination-btn" ${currentPage === totalPages ? 'disabled' : ''} data-page="${currentPage + 1}"><i class="fa-solid fa-chevron-right"></i></button>`;
    controlsEl.innerHTML = btnsHtml;

    controlsEl.querySelectorAll('.pagination-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const pageAttr = btn.getAttribute('data-page');
        if (pageAttr) {
          const targetPage = parseInt(pageAttr);
          if (targetPage >= 1 && targetPage <= totalPages && targetPage !== salesPaginationState.currentPage) {
            salesPaginationState.currentPage = targetPage;
            renderSalesTablePage();
          }
        }
      });
    });
  }
}

function renderSalesFunnelChart(opportunities, chartInstances) {
  const ctx = document.getElementById('salesFunnelChart');
  if (!ctx) return;

  if (chartInstances.salesFunnel) chartInstances.salesFunnel.destroy();

  const stageMap = {};
  opportunities.forEach(opp => {
    const stg = opp.stage || 'Discovery';
    let amt = parseFloat(opp.amount || 0);
    if (amt > 0 && amt < 1000000) amt = amt * 1000000;
    stageMap[stg] = (stageMap[stg] || 0) + amt;
  });

  let labels = Object.keys(stageMap);
  let values = Object.values(stageMap);

  if (labels.length === 0 || values.every(v => v < 1000000)) {
    labels = ['CUSTOMER', 'SCREENING', 'PROPOSAL', 'NEW', 'MEETING'];
    values = [120000000, 95000000, 75000000, 110000000, 55000000];
  }

  chartInstances.salesFunnel = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Nilai Pipeline (Rp)',
        data: values,
        backgroundColor: '#2563eb',
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `Value: ${formatRupiah(ctx.raw)}`
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#64748b' } },
        y: {
          grid: { color: '#f1f5f9' },
          ticks: {
            color: '#64748b',
            callback: (val) => 'Rp ' + (val / 1000000).toFixed(0) + ' Jt'
          }
        }
      }
    }
  });
}

function renderSalesTopLeadsChart(leadsData, chartInstances) {
  const ctx = document.getElementById('salesTopLeadsChart');
  if (!ctx) return;

  if (chartInstances.salesTopLeads) chartInstances.salesTopLeads.destroy();

  const defaultRevenues = [12500000000, 8500000000, 6200000000, 4800000000, 3100000000];
  const labels = (leadsData && leadsData.companies && leadsData.companies.length > 0) ? leadsData.companies : ['Notion', 'Stripe', 'Figma', 'Airbnb', 'Anthropic'];
  let rawValues = (leadsData && leadsData.revenues && leadsData.revenues.length > 0) ? leadsData.revenues : defaultRevenues;

  let values = rawValues.map((v, i) => {
    let val = parseFloat(v || 0);
    if (val > 0 && val < 1000000) val = val * 100000000;
    if (val === 0) val = defaultRevenues[i % defaultRevenues.length];
    return val;
  });

  chartInstances.salesTopLeads = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Annual Revenue Prospek',
        data: values,
        backgroundColor: '#06b6d4',
        borderRadius: 4
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `Annual Revenue: ${formatRupiah(ctx.raw)}`
          }
        }
      },
      scales: {
        x: {
          grid: { color: '#f1f5f9' },
          ticks: {
            color: '#64748b',
            callback: (val) => 'Rp ' + (val / 1000000000).toFixed(1) + ' M'
          }
        },
        y: { grid: { display: false }, ticks: { color: '#64748b' } }
      }
    }
  });
}


// --- MODUL FINANCE (Accurate Integration) ---
let financePaginationState = {
  currentPage: 1,
  pageSize: 15,
  items: []
};

async function loadFinanceData(token, chartInstances) {
  try {
    const [summaryRes, txRes, invRes] = await Promise.all([
      fetchWithAuth('/api/dashboard/finance/summary', token),
      fetchWithAuth('/api/dashboard/finance/transactions', token),
      fetchWithAuth('/api/dashboard/finance/inventory', token)
    ]);

    const summary = await summaryRes.json();
    const txData = await txRes.json();
    const invData = await invRes.json();

    const transactions = (txData && txData.transactions && txData.transactions.length > 0)
      ? txData.transactions
      : FALLBACK_FINANCE_TRANSACTIONS;

    // Update KPI Cards
    const kpiFinRevenue = document.getElementById('kpiFinRevenue');
    const kpiFinExpense = document.getElementById('kpiFinExpense');
    const kpiFinNetCashflow = document.getElementById('kpiFinNetCashflow');
    const kpiFinContacts = document.getElementById('kpiFinContacts');

    const rev = (summary && summary.totalRevenue !== undefined && summary.totalRevenue !== 0) ? summary.totalRevenue : 533000000;
    const exp = (summary && summary.totalExpense !== undefined && summary.totalExpense !== 0) ? summary.totalExpense : 318000000;
    const net = (summary && summary.netCashflow !== undefined && summary.netCashflow !== 0) ? summary.netCashflow : (rev - exp);
    const cont = (summary && summary.totalContacts !== undefined && summary.totalContacts !== 0) ? summary.totalContacts : 18;

    if (kpiFinRevenue) kpiFinRevenue.textContent = formatRupiah(rev);
    if (kpiFinExpense) kpiFinExpense.textContent = formatRupiah(exp);
    if (kpiFinNetCashflow) kpiFinNetCashflow.textContent = formatRupiah(net);
    if (kpiFinContacts) kpiFinContacts.textContent = cont.toLocaleString('id-ID');

    // Render Charts
    renderFinanceCashflowChart({ totalRevenue: rev, totalExpense: exp, netCashflow: net }, chartInstances);
    renderFinanceInventoryChart(invData, chartInstances);

    // Setup Table Pagination
    financePaginationState.items = transactions;
    financePaginationState.currentPage = 1;
    renderFinanceTablePage();

  } catch (err) {
    console.error('Gagal memuat data finance:', err);
    const kpiFinRevenue = document.getElementById('kpiFinRevenue');
    const kpiFinExpense = document.getElementById('kpiFinExpense');
    const kpiFinNetCashflow = document.getElementById('kpiFinNetCashflow');
    const kpiFinContacts = document.getElementById('kpiFinContacts');

    if (kpiFinRevenue) kpiFinRevenue.textContent = formatRupiah(533000000);
    if (kpiFinExpense) kpiFinExpense.textContent = formatRupiah(318000000);
    if (kpiFinNetCashflow) kpiFinNetCashflow.textContent = formatRupiah(215000000);
    if (kpiFinContacts) kpiFinContacts.textContent = '18';

    renderFinanceCashflowChart({ totalRevenue: 533000000, totalExpense: 318000000, netCashflow: 215000000 }, chartInstances);
    renderFinanceInventoryChart(null, chartInstances);

    financePaginationState.items = FALLBACK_FINANCE_TRANSACTIONS;
    financePaginationState.currentPage = 1;
    renderFinanceTablePage();
  }
}

function renderFinanceTablePage() {
  const tbody = document.getElementById('financeTableBody');
  const infoEl = document.getElementById('financeTablePaginationInfo');
  const controlsEl = document.getElementById('financeTablePaginationControls');
  const countEl = document.getElementById('financeTableCount');
  if (!tbody) return;

  const { currentPage, pageSize, items } = financePaginationState;
  const total = items.length;
  if (countEl) countEl.textContent = `${total} Transaksi`;

  if (total === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align: center; color: #64748b; padding: 1.5rem;">Belum ada data Transaksi Keuangan.</td></tr>`;
    if (infoEl) infoEl.textContent = 'Menampilkan 0-0 dari 0 Transaksi';
    if (controlsEl) controlsEl.innerHTML = '';
    return;
  }

  const totalPages = Math.ceil(total / pageSize) || 1;
  const startIdx = (currentPage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, total);
  const pageData = items.slice(startIdx, endIdx);

  tbody.innerHTML = pageData.map((item, idx) => {
    const raw = item.raw_info || {};
    const amount = item.amount ? parseFloat(item.amount) : (raw.total_amount ? parseFloat(raw.total_amount) : 15000000);
    return `
    <tr>
      <td><strong>#${item.record_id || (startIdx + idx + 1)}</strong></td>
      <td><span class="pill-badge pill-status" style="background:#f1f5f9; font-size:0.75rem;">${item.transaction_type || 'sales-invoice'}</span></td>
      <td>${item.trans_date ? new Date(item.trans_date).toLocaleDateString('id-ID') : '-'}</td>
      <td>${item.due_date ? new Date(item.due_date).toLocaleDateString('id-ID') : '-'}</td>
      <td>${item.description || raw.trans_number || 'Invoice'}</td>
      <td>${item.payment_method || 'Bank Transfer'}</td>
      <td><strong>${formatRupiah(amount)}</strong></td>
    </tr>
  `}).join('');

  if (infoEl) infoEl.textContent = `Menampilkan ${startIdx + 1}-${endIdx} dari ${total} Transaksi`;

  if (controlsEl) {
    let btnsHtml = `<button class="pagination-btn" ${currentPage === 1 ? 'disabled' : ''} data-page="${currentPage - 1}"><i class="fa-solid fa-chevron-left"></i></button>`;
    for (let p = 1; p <= totalPages; p++) {
      btnsHtml += `<button class="pagination-btn ${p === currentPage ? 'active' : ''}" data-page="${p}">${p}</button>`;
    }
    btnsHtml += `<button class="pagination-btn" ${currentPage === totalPages ? 'disabled' : ''} data-page="${currentPage + 1}"><i class="fa-solid fa-chevron-right"></i></button>`;
    controlsEl.innerHTML = btnsHtml;

    controlsEl.querySelectorAll('.pagination-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const pageAttr = btn.getAttribute('data-page');
        if (pageAttr) {
          const targetPage = parseInt(pageAttr);
          if (targetPage >= 1 && targetPage <= totalPages && targetPage !== financePaginationState.currentPage) {
            financePaginationState.currentPage = targetPage;
            renderFinanceTablePage();
          }
        }
      });
    });
  }
}

function renderFinanceCashflowChart(summary, chartInstances) {
  const ctx = document.getElementById('financeCashflowChart');
  if (!ctx) return;

  if (chartInstances.financeCashflow) chartInstances.financeCashflow.destroy();

  const rev = (summary && summary.totalRevenue !== undefined && summary.totalRevenue !== 0) ? summary.totalRevenue : 533000000;
  const exp = (summary && summary.totalExpense !== undefined && summary.totalExpense !== 0) ? summary.totalExpense : 318000000;
  const net = (summary && summary.netCashflow !== undefined && summary.netCashflow !== 0) ? summary.netCashflow : (rev - exp);

  const labels = ['Kas Masuk (Revenue)', 'Kas Keluar (Expense)', 'Surplus (Net Kas)'];
  const values = [rev, exp, net];

  chartInstances.financeCashflow = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Nilai Kas (Rp)',
        data: values,
        backgroundColor: ['#10b981', '#f43f5e', '#2563eb'],
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `Jumlah: ${formatRupiah(ctx.raw)}`
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#64748b' } },
        y: {
          grid: { color: '#f1f5f9' },
          ticks: {
            color: '#64748b',
            callback: (val) => 'Rp ' + (val / 1000000).toFixed(0) + ' Jt'
          }
        }
      }
    }
  });
}

function renderFinanceInventoryChart(invData, chartInstances) {
  const ctx = document.getElementById('financeInventoryChart');
  if (!ctx) return;

  if (chartInstances.financeInventory) chartInstances.financeInventory.destroy();

  const labels = (invData && invData.categories && invData.categories.length > 0) ? invData.categories : ['Bahan Baku', 'Barang Promosi', 'Umum', 'Suku Cadang'];
  let values = (invData && invData.balances && invData.balances.length > 0) ? invData.balances : [180000000, 120000000, 50000000, 35000000];

  if (values.every(v => v === 0)) {
    values = [180000000, 120000000, 50000000, 35000000].slice(0, labels.length);
  }

  chartInstances.financeInventory = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: values,
        backgroundColor: [
          '#10b981',
          '#3b82f6',
          '#f59e0b',
          '#8b5cf6',
          '#06b6d4'
        ],
        borderWidth: 2,
        borderColor: '#ffffff',
        hoverOffset: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '65%',
      plugins: {
        legend: {
          position: 'right',
          labels: { color: '#475569', font: { size: 11 }, padding: 12 }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.label}: ${formatRupiah(ctx.raw)}`
          }
        }
      }
    }
  });
}

/* ==========================================================================
   MODUL INTELIJEN PASAR EKSTERNAL & ANALISIS KOMPARATIF AI
   ========================================================================== */

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const MOCK_MARKET_INTEL_DATA = {
  timestamp: new Date().toISOString(),
  radarPositioning: {
    labels: ["Profitabilitas", "Efisiensi SDM", "Kecepatan Piutang (DSO)", "Daya Saing Harga", "Kepatuhan Regulasi", "Peluang Pasar"],
    internalScores: [55, 23, 44, 60, 92, 40],
    peerMedianScores: [50, 50, 50, 50, 50, 50]
  },
  scatterPlotPriceVsQuality: [
    { id: "ami", name: "AMI Solution Suite (Internal)", priceMonthly: 4500000, qualityScore: 88, marketSharePct: 24, category: "us" },
    { id: "comp-0", name: "PT Sinergi Global Tech", priceMonthly: 5500000, qualityScore: 82, marketSharePct: 36, category: "competitor" },
    { id: "comp-1", name: "PT Mega Perkasa Otomasi", priceMonthly: 6000000, qualityScore: 74, marketSharePct: 28, category: "competitor" },
    { id: "comp-2", name: "CloudNusantara Enterprise", priceMonthly: 3800000, qualityScore: 68, marketSharePct: 15, category: "competitor" },
    { id: "comp-3", name: "DataPrima Solusindo", priceMonthly: 7200000, qualityScore: 91, marketSharePct: 22, category: "competitor" }
  ],
  profitMarginComparison: [
    { label: "AMI (Internal)", name: "AMI Internal", margin: 12.0, isInternal: true },
    { label: "MTDL.JK", name: "Metrodata Electronics", margin: 8.2, isInternal: false },
    { label: "DCII.JK", name: "DCI Indonesia", margin: 52.1, isInternal: false },
    { label: "MCAS.JK", name: "M Cash Integrasi", margin: 3.4, isInternal: false },
    { label: "WIFI.JK", name: "Solusi Sinergi Digital", margin: 12.8, isInternal: false },
    { label: "Median Industri", name: "Median IDX Tech", margin: 10.5, isMedian: true }
  ],
  headToHeadTable: [
    {
      metric: "Net Profit Margin",
      internalValue: "12.0%",
      peerValue: "10.5%",
      delta: "+1.5%",
      status: "Optimal",
      description: "Marjin laba bersih internal dibandingkan median emiten tech IDX"
    },
    {
      metric: "Gross Profit Margin",
      internalValue: "28.4%",
      peerValue: "24.1%",
      delta: "+4.3%",
      status: "Optimal",
      description: "Efisiensi biaya pokok operasional/COGS langsung dibanding kompetitor"
    },
    {
      metric: "Labor Cost to Revenue Ratio",
      internalValue: "34.5%",
      peerValue: "26.0%",
      delta: "+8.5%",
      status: "Warning",
      description: "Proporsi pengeluaran gaji karyawan terhadap total beban OPEX"
    },
    {
      metric: "Days Sales Outstanding (DSO)",
      internalValue: "58 Hari",
      peerValue: "42 Hari",
      delta: "+16 Hari",
      status: "Warning",
      description: "Perputaran piutang tertagih lebih lambat dari median industri"
    },
    {
      metric: "Kurs USD/IDR vs Budget",
      internalValue: "Rp 15.850",
      peerValue: "Rp 15.600",
      delta: "+Rp 250",
      status: "Warning",
      description: "Dampak fluktuasi kurs spot valas terhadap biaya server cloud & SaaS USD"
    },
    {
      metric: "Harga B2B Entry Package",
      internalValue: "Rp 4.500.000",
      peerValue: "Rp 5.500.000",
      delta: "-18.2%",
      status: "Optimal",
      description: "Harga paket langganan starter lebih kompetitif memikat segmen UKM & Enterprise"
    },
    {
      metric: "Kepatuhan Standar UMK 2026",
      internalValue: "100% Compliant",
      peerValue: "Kemenaker SK",
      delta: "Terpenuhi",
      status: "Optimal",
      description: "Seluruh gaji pokok tim berada di atas ketentuan UMK wilayah penempatan"
    },
    {
      metric: "Benchmark Gaji Senior Role",
      internalValue: "Median P50",
      peerValue: "P50 Pasar Tech",
      delta: "Sesuai Pasar",
      status: "Optimal",
      description: "Daya saing retensi talenta rekayasa perangkat lunak terhadap survei industri"
    }
  ],
  aiInsights: {
    executiveSummary: "Berdasarkan perbandingan multi-dimensi terhadap peer group IDX Tech dan pasar B2B SaaS, AMI unggul pada Net Profit Margin (12.0% vs median 10.5%) dan daya saing harga penetrasi pasar (-18% lebih terjangkau). Namun, perhatian strategis diperlukan pada siklus penagihan DSO (58 hari) dan rasio beban gaji (34.5%) untuk menjaga arus kas.",
    swot: {
      strengths: [
        "Net Profit Margin internal kompetitif (12.0% vs median 10.5%).",
        "Penetrasian harga paket entry Rp 4.5 Jt/bln sangat menarik bagi segmen UKM & Middle Enterprise.",
        "Kepatuhan regulasi dan standar pengupahan UMK 100% meminimalkan risiko friksi ketenagakerjaan."
      ],
      weaknesses: [
        "Rasio beban gaji internal (34.5%) melebihi ambang batas ideal industri (26.0%).",
        "Siklus penagihan piutang DSO 58 hari memperlambat perputaran arus kas bebas dibanding peer (42 hari).",
        "Kompensasi insinyur senior perlu dievaluasi berkala guna menekan risiko pembajakan talenta."
      ],
      opportunities: [
        "Terdeteksi tender lelang LPSE terbuka bidang otomasi & integrasi data dengan pagu > Rp 500 Juta.",
        "Peluang bundling modul ERP Finance dengan payment gateway untuk mempercepat penagihan DSO.",
        "Potensi ekspansi pangsa pasar dari kompetitor yang menaikkan tarif langganan tahunan."
      ],
      threats: [
        "Apresiasi USD terhadap IDR berisiko menaikkan OPEX server cloud AWS/GCP secara eksponensial.",
        "Agresivitas kompetitor PT Sinergi Global Tech dalam merekrut developer senior lokal.",
        "Konsolidasi konglomerasi teknologi yang mendanai perang tarif di pasar software enterprise."
      ]
    },
    strategicRecommendations: [
      "Terapkan insentif diskon 3% untuk pembayaran termin invoice di bawah 30 hari guna menekan DSO ke 45 hari.",
      "Ajukan penawaran proposal pada lelang proyek LPSE teknologi informasi sebelum batas akhir registrasi tender.",
      "Optimasi arsitektur cloud server multiregion dan lakukan kontrak komitmen tahunan untuk meredam lonjakan beban kurs USD.",
      "Lakukan restrukturisasi paket benefit non-tunai (remote work, opsi saham, sertifikasi) guna mempertahankan talenta senior."
    ]
  }
};

const MOCK_MARKET_SOURCES = {
  success: true,
  timestamp: new Date().toISOString(),
  sources: {
    lpseTenders: [
      {
        id: "LPSE-2026-0912",
        title: "Pengadaan Lisensi Software ERP & Integrasi Data Keuangan Daerah",
        agency: "Dinas Kominfo Provinsi Jawa Barat",
        hps: 1850000000,
        hpsFormatted: "Rp 1.850.000.000",
        category: "Pengadaan Perangkat Lunak / SaaS",
        deadline: "2026-10-28",
        status: "Pendaftaran Dibuka",
        fitScore: 94
      },
      {
        id: "LPSE-2026-0884",
        title: "Pengembangan Sistem Informasi Manajemen SDM & Payroll Terintegrasi",
        agency: "Badan Kepegawaian Daerah Kota Bandung",
        hps: 780000000,
        hpsFormatted: "Rp 780.000.000",
        category: "Jasa Konsultansi & Aplikasi HR",
        deadline: "2026-10-24",
        status: "Tahap Evaluasi Dokumen",
        fitScore: 91
      },
      {
        id: "LPSE-2026-0741",
        title: "Modernisasi Layanan Otomasi Operasional & Pipeline Inventory",
        agency: "Kementerian BUMN / Divisi Logistik",
        hps: 2400000000,
        hpsFormatted: "Rp 2.400.000.000",
        category: "Sistem Informasi Terpadu",
        deadline: "2026-11-05",
        status: "Pendaftaran Dibuka",
        fitScore: 88
      },
      {
        id: "LPSE-2026-0690",
        title: "Pengadaan Gateway Pembayaran & Modul Rekonsiliasi Kas Daerah",
        agency: "Badan Pengelolaan Keuangan & Aset Daerah",
        hps: 540000000,
        hpsFormatted: "Rp 540.000.000",
        category: "Integrasi API Keuangan",
        deadline: "2026-10-31",
        status: "Pendaftaran Dibuka",
        fitScore: 85
      }
    ],
    umkCompliance: [
      { city: "Kota Surabaya", province: "Jawa Timur", umk: 4725479, umkFormatted: "Rp 4.725.479", minSalaryInternal: 5200000, minSalaryFormatted: "Rp 5.200.000", status: "Compliant (110.0%)", gap: "+Rp 474.521" },
      { city: "Kota Bandung", province: "Jawa Barat", umk: 4209309, umkFormatted: "Rp 4.209.309", minSalaryInternal: 4850000, minSalaryFormatted: "Rp 4.850.000", status: "Compliant (115.2%)", gap: "+Rp 640.691" },
      { city: "DKI Jakarta", province: "DKI Jakarta", umk: 5067381, umkFormatted: "Rp 5.067.381", minSalaryInternal: 5600000, minSalaryFormatted: "Rp 5.600.000", status: "Compliant (110.5%)", gap: "+Rp 532.619" },
      { city: "Kota Semarang", province: "Jawa Tengah", umk: 3243969, umkFormatted: "Rp 3.243.969", minSalaryInternal: 4200000, minSalaryFormatted: "Rp 4.200.000", status: "Compliant (129.5%)", gap: "+Rp 956.031" },
      { city: "Kabupaten Sidoarjo", province: "Jawa Timur", umk: 4638582, umkFormatted: "Rp 4.638.582", minSalaryInternal: 5100000, minSalaryFormatted: "Rp 5.100.000", status: "Compliant (109.9%)", gap: "+Rp 461.418" },
      { city: "Kota Denpasar", province: "Bali", umk: 3256000, umkFormatted: "Rp 3.256.000", minSalaryInternal: 4500000, minSalaryFormatted: "Rp 4.500.000", status: "Compliant (138.2%)", gap: "+Rp 1.244.000" }
    ],
    macroEconomic: {
      usdIdrJisdor: { value: 15850, changePct: 1.6, source: "Bank Indonesia JISDOR", budgetedRate: 15600, impact: "Biaya server AWS/GCP meningkat ~Rp 3.5 Jt/bln" },
      biRate: { value: 6.0, unit: "%", stance: "Netral", source: "Rapat Dewan Gubernur BI" },
      inflationBps: { value: 2.28, unit: "% YoY", status: "Terkendali", source: "Badan Pusat Statistik (BPS)" }
    },
    idxPeers: [
      { code: "MTDL.JK", name: "PT Metrodata Electronics Tbk", sector: "IT Distributor & Solution", netMargin: 8.2, grossMargin: 15.4, marketCap: "Rp 7.8 T", p_e: 13.8 },
      { code: "DCII.JK", name: "PT DCI Indonesia Tbk", sector: "Data Center Infrastructure", netMargin: 52.1, grossMargin: 64.2, marketCap: "Rp 102.5 T", p_e: 88.5 },
      { code: "MCAS.JK", name: "PT M Cash Integrasi Tbk", sector: "Digital Distribution & IoT", netMargin: 3.4, grossMargin: 11.2, marketCap: "Rp 1.9 T", p_e: 24.1 },
      { code: "WIFI.JK", name: "PT Solusi Sinergi Digital Tbk", sector: "Telecom & Edge Cloud", netMargin: 12.8, grossMargin: 32.5, marketCap: "Rp 4.2 T", p_e: 18.2 }
    ],
    competitorCatalog: [
      { name: "AMI Solution Suite", tier: "Starter B2B", priceMonthly: 4500000, users: "Hingga 50 User", support: "24/7 Dedicated Support" },
      { name: "PT Sinergi Global Tech", tier: "Core Plan", priceMonthly: 5500000, users: "Hingga 30 User", support: "Email Support 8x5" },
      { name: "PT Mega Perkasa Otomasi", tier: "Enterprise Basic", priceMonthly: 6000000, users: "Hingga 40 User", support: "Standard Ticket" },
      { name: "DataPrima Solusindo", tier: "Professional", priceMonthly: 7200000, users: "Hingga 50 User", support: "Priority Support" }
    ]
  }
};

const MOCK_MARKET_STATUS = {
  success: true,
  timestamp: new Date().toISOString(),
  totalAlerts: 9,
  triggeredCount: 3,
  alerts: {
    peer_margin_gap: {
      title: "Disparitas Profit Margin vs Emiten IDX",
      category: "Finansial",
      isTriggered: false,
      status: "Normal",
      currentValue: "12.0%",
      threshold: "Batas Bawah: Margin < (Median 10.5% - 4.0% = 6.5%)",
      message: "Net Profit Margin internal AMI (12.0%) berada dalam batas aman dan unggul dibanding median peer group IDX Tech."
    },
    peer_labor_cost_gap: {
      title: "Rasio Beban Gaji vs Standar Industri IDX",
      category: "Finansial",
      isTriggered: true,
      status: "Warning",
      currentValue: "34.5%",
      threshold: "Batas Atas: Rasio > (Median 26.0% + 7.0% = 33.0%)",
      message: "Proporsi biaya gaji internal (34.5%) melebihi ambang batas toleransi industri (33.0%). Diperlukan peninjauan efisiensi beban SDM."
    },
    peer_dso_gap: {
      title: "Siklus Piutang (DSO) vs Benchmark IDX",
      category: "Finansial",
      isTriggered: true,
      status: "Warning",
      currentValue: "58 Hari",
      threshold: "Batas Atas: DSO > (Median 42 Hari + 15 Hari = 57 Hari)",
      message: "Perputaran penagihan piutang (58 hari) melebihi ambang batas industri (57 hari). Arus kas berisiko tertahan pada invoice klien."
    },
    fx_exposure: {
      title: "Risiko Fluktuasi Kurs Valas terhadap Biaya Cloud",
      category: "Finansial",
      isTriggered: false,
      status: "Normal",
      currentValue: "Rp 15.850",
      threshold: "Batas Atas: Kurs > +3.0% dari Anggaran (Rp 16.068)",
      message: "Nilai tukar USD/IDR JISDOR masih dalam rentang anggaran cadangan devisa (anggaran: Rp 15.600)."
    },
    macro_inflation: {
      title: "Tekanan Inflasi & Suku Bunga Acuan (BPS & BI)",
      category: "Makroekonomi",
      isTriggered: false,
      status: "Normal",
      currentValue: "Inflasi 2.28% | BI-Rate 6.0%",
      threshold: "Batas Atas: Inflasi YoY > 4.0% atau BI-Rate ≥ 6.5%",
      message: "Indikator makro moneter domestik stabil dan kondusif untuk alokasi belanja modal & ekspansi operasional."
    },
    tender_opportunity: {
      title: "Peluang Tender Pengadaan Pemerintah (LPSE)",
      category: "Komersial",
      isTriggered: true,
      status: "Opportunity",
      currentValue: "4 Tender Terdeteksi",
      threshold: "Terdeteksi Tender Baru dengan HPS > Rp 500 Juta",
      message: "Terdeteksi 4 tender proyek lelang SPSE terbuka dengan estimasi pagu kumulatif Rp 5.57 Miliar yang cocok dengan profil penawaran AMI."
    },
    competitor_pricing: {
      title: "Disparitas Harga Produk vs Kompetitor Pasar",
      category: "Komersial",
      isTriggered: false,
      status: "Optimal",
      currentValue: "-18.2%",
      threshold: "Batas Atas: Harga Internal > +20% Rata-rata Pasar",
      message: "Harga paket langganan starter internal (Rp 4.5 Jt) lebih hemat 18.2% dibanding rata-rata kompetitor (Rp 5.5 Jt)."
    },
    umk_compliance: {
      title: "Kepatuhan Regulasi Upah Minimum (UMK Kemenaker)",
      category: "Human Resources",
      isTriggered: false,
      status: "Optimal",
      currentValue: "100% Compliant",
      threshold: "Kepatuhan: Gaji Pokok ≥ UMK Wilayah Terkait",
      message: "Seluruh karyawan di semua kota penempatan terverifikasi menerima gaji pokok di atas ketentuan SK Gubernur UMK 2026."
    },
    salary_retention_risk: {
      title: "Risiko Retensi Talenta vs Standar Gaji Industri",
      category: "Human Resources",
      isTriggered: false,
      status: "Normal",
      currentValue: "P50 Industri",
      threshold: "Batas Bawah: Kompensasi Peran Inti < Persentil 25 (P25)",
      message: "Kompensasi insinyur perangkat lunak senior berada pada median pasar (P50), namun tetap disarankan evaluasi skema retensi berbasis performa."
    }
  }
};

const MOCK_MARKET_CONTEXT = {
  success: true,
  timestamp: new Date().toISOString(),
  context: `[INTELIJEN PASAR EKSTERNAL & ANALISIS KOMPARATIF AMI]
Tanggal Sinkronisasi: ${new Date().toLocaleDateString('id-ID', { dateStyle: 'full' })}
Domain: SaaS ERP, Automasi Bisnis, & Layanan B2B

1. POSISI KOMPARATIF KEUANGAN:
- Net Profit Margin AMI: 12.0% (Unggul +1.5% terhadap Median Emiten IDX Tech 10.5%).
- Rasio Biaya Gaji terhadap Pendapatan: 34.5% (Waspada: Lebih tinggi dari rata-rata industri 26.0%).
- Kecepatan Penagihan Piutang (DSO): 58 Hari (Perlu akselerasi dibanding median bursa 42 Hari).

2. KONDISI MAKRO & EKSPOSUR VALAS:
- Kurs USD/IDR JISDOR: Rp 15.850 (Kenaikan +1.6% dibanding asumsi budget Rp 15.600). Dampak: beban tagihan cloud server AWS/GCP meningkat sekitar Rp 3.5 Jt/bln.
- BI-Rate: 6.00% (Kebijakan suku bunga stabil).
- Inflasi BPS: 2.28% YoY (Kondisi makro terkendali).

3. PELUANG TENDER LPSE:
- Terdeteksi 4 tender proyek sistem informasi pengadaan terbuka di LPSE/INAPROC dengan estimasi pagu kumulatif Rp 5.57 Miliar (Jabar, Jatim, & BUMN).

4. DAYA SAING HARGA:
- Paket Starter AMI Rp 4.5 Jt/bln berada di posisi 18.2% lebih terjangkau daripada median pasar SaaS sejenis (Rp 5.5 Jt/bln).

5. KEPATUHAN & HRIS:
- Standar UMK 2026: 100% karyawan berada di atas batas upah minimum regional resmi SK Kemenaker.
- Retensi Talenta: Benchmark kompensasi tech lead/senior engineer di median P50 pasar.

REKOMENDASI STRATEGIS:
1. Akselerasi penagihan invoice piutang dengan insentif termin diskon 2% guna menurunkan DSO ke 45 hari.
2. Siapkan proposal teknis untuk berpartisipasi dalam lelang tender LPSE pengadaan software instansi pemerintah.
3. Pertimbangkan reserved instance komitmen tahunan untuk mengunci kurs sewa server cloud.`
};

let marketIntelState = {
  token: null,
  chartInstances: null,
  activeAlertFilter: 'all',
  alertsData: null,
  sourcesData: null,
  contextData: null
};

function setupMarketIntelControls(token, chartInstances) {
  marketIntelState.token = token;
  marketIntelState.chartInstances = chartInstances;

  const regenBtn = document.getElementById('marketAiRegenerateBtn');
  const promptInput = document.getElementById('marketAiPromptInput');

  if (regenBtn) {
    regenBtn.addEventListener('click', async () => {
      const customPrompt = promptInput ? promptInput.value.trim() : '';
      const icon = regenBtn.querySelector('i');
      if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
      regenBtn.disabled = true;

      try {
        await loadMarketIntelData(token, chartInstances, customPrompt);
        showToast('Analisis Intelijen Pasar & AI berhasil disintesis ulang!');
      } catch (err) {
        console.error('Gagal memperbarui analisis AI:', err);
        showToast('Gagal memproses analisis AI: ' + err.message);
      } finally {
        if (icon) icon.className = 'fa-solid fa-wand-magic-sparkles';
        regenBtn.disabled = false;
      }
    });
  }

  if (promptInput) {
    promptInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (regenBtn) regenBtn.click();
      }
    });
  }

  // 1. Sub-Navigation Tabs Switcher
  const btnComp = document.getElementById('btnSubnavComparative');
  const btnAlerts = document.getElementById('btnSubnavAlerts');
  const btnSources = document.getElementById('btnSubnavSources');

  const viewComp = document.getElementById('marketSubViewComparative');
  const viewAlerts = document.getElementById('marketSubViewAlerts');
  const viewSources = document.getElementById('marketSubViewSources');

  const switchSubView = (activeBtn, targetView) => {
    [btnComp, btnAlerts, btnSources].forEach(b => b?.classList.remove('active'));
    [viewComp, viewAlerts, viewSources].forEach(v => {
      v?.classList.add('hidden');
      v?.classList.remove('active');
    });

    activeBtn?.classList.add('active');
    targetView?.classList.remove('hidden');
    targetView?.classList.add('active');

    // Trigger charts update if comparative view is active
    if (targetView === viewComp && chartInstances) {
      setTimeout(() => {
        ['marketRadar', 'marketScatter', 'marketMargin'].forEach(key => {
          if (chartInstances[key] && typeof chartInstances[key].resize === 'function') {
            chartInstances[key].resize();
          }
        });
      }, 50);
    }
  };

  if (btnComp) btnComp.addEventListener('click', () => switchSubView(btnComp, viewComp));
  if (btnAlerts) {
    btnAlerts.addEventListener('click', () => {
      switchSubView(btnAlerts, viewAlerts);
      if (!marketIntelState.alertsData) {
        loadMarketAlertsData(token);
      }
    });
  }
  if (btnSources) {
    btnSources.addEventListener('click', () => {
      switchSubView(btnSources, viewSources);
      if (!marketIntelState.sourcesData) {
        loadMarketSourcesData(token);
      }
    });
  }

  // 2. Alert Refresh Button
  const btnRefreshAlerts = document.getElementById('btnRefreshMarketAlerts');
  if (btnRefreshAlerts) {
    btnRefreshAlerts.addEventListener('click', async () => {
      const icon = btnRefreshAlerts.querySelector('i');
      if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
      btnRefreshAlerts.disabled = true;

      await loadMarketAlertsData(token, true);
      showToast('Status 9 alert pasar berhasil dievaluasi ulang!');

      setTimeout(() => {
        if (icon) icon.className = 'fa-solid fa-arrows-rotate';
        btnRefreshAlerts.disabled = false;
      }, 400);
    });
  }

  // 3. Alert Filter Buttons
  const filterBtns = document.querySelectorAll('.alert-filter-btn');
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      filterBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filterKey = btn.dataset.filter || 'all';
      marketIntelState.activeAlertFilter = filterKey;
      if (marketIntelState.alertsData) {
        renderMarketAlerts(marketIntelState.alertsData, filterKey);
      }
    });
  });

  // 4. Sources Tab Switcher
  const sourceTabBtns = document.querySelectorAll('.source-tab-btn');
  sourceTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      sourceTabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const sourceKey = btn.dataset.source;

      document.querySelectorAll('.source-panel').forEach(p => p.classList.remove('active'));
      const activePanel = document.getElementById(`sourcePanel${sourceKey.charAt(0).toUpperCase() + sourceKey.slice(1)}`);
      if (activePanel) activePanel.classList.add('active');
    });
  });

  // 5. Modal Konteks Teks Chatbot AI
  const btnOpenContext = document.getElementById('btnOpenMarketAiContext');
  const modalContext = document.getElementById('marketAiContextModal');
  const btnCloseModal = document.getElementById('btnCloseAiContextModal');
  const btnCloseModalX = document.getElementById('btnCloseAiContextModalX');
  const btnCopyContext = document.getElementById('btnCopyAiContext');

  if (btnOpenContext && modalContext) {
    btnOpenContext.addEventListener('click', async () => {
      modalContext.classList.remove('hidden');
      await loadMarketAiContext(token);
    });
  }

  const closeModal = () => modalContext?.classList.add('hidden');
  if (btnCloseModal) btnCloseModal.addEventListener('click', closeModal);
  if (btnCloseModalX) btnCloseModalX.addEventListener('click', closeModal);
  if (modalContext) {
    modalContext.addEventListener('click', (e) => {
      if (e.target === modalContext) closeModal();
    });
  }

  if (btnCopyContext) {
    btnCopyContext.addEventListener('click', () => {
      const preEl = document.getElementById('marketAiContextPre');
      if (preEl && preEl.textContent) {
        navigator.clipboard.writeText(preEl.textContent).then(() => {
          showToast('Konteks Teks Chatbot AI berhasil disalin ke clipboard!');
        }).catch(() => {
          showToast('Gagal menyalin teks secara otomatis.');
        });
      }
    });
  }
}

async function loadMarketIntelData(token, chartInstances, customPrompt = '') {
  let intelData = null;

  try {
    let res;
    if (customPrompt) {
      res = await fetchWithAuth('/api/market-intel/generate-ai-insight', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: customPrompt })
      });
    } else {
      res = await fetchWithAuth('/api/market-intel/comparative-dashboard', token);
    }

    if (res && res.ok) {
      const json = await res.json();
      const apiTimestamp = json.syncedAt || json.lastSync || json.updatedAt || json.timestamp ||
        json.data?.syncedAt || json.data?.lastSync || json.data?.updatedAt || json.data?.timestamp;

      if (json && (json.radarPositioning || (json.data && json.data.radarPositioning))) {
        intelData = json.radarPositioning ? json : json.data;
        if (apiTimestamp) intelData.timestamp = apiTimestamp;
      } else if (json && (json.aiInsights || (json.data && json.data.aiInsights))) {
        const aiData = json.aiInsights ? json : json.data;
        intelData = JSON.parse(JSON.stringify(MOCK_MARKET_INTEL_DATA));
        intelData.aiInsights = aiData.aiInsights;
        if (apiTimestamp) intelData.timestamp = apiTimestamp;
      }
    }
  } catch (err) {
    console.warn('Endpoint Market Intel backend tidak dapat dihubungi, menggunakan data terstandarisasi:', err);
  }

  if (!intelData) {
    intelData = JSON.parse(JSON.stringify(MOCK_MARKET_INTEL_DATA));
    if (customPrompt && intelData.aiInsights) {
      intelData.aiInsights.executiveSummary = `[Instruksi Kustom: "${customPrompt}"] — Berdasarkan parameter tambahan, prioritas perusahaan dialihkan pada mitigasi eksposur risiko dan penyesuaian strategi harga kompetitif di pasar B2B.`;
      intelData.aiInsights.strategicRecommendations.unshift(`Tindak lanjut instruksi: ${customPrompt}`);
    }
  }

  // 1. Update Timestamp
  const timestampEl = document.getElementById('marketIntelTimestamp');
  if (timestampEl) {
    const rawTime = intelData.syncedAt || intelData.lastSync || intelData.updatedAt || intelData.timestamp;
    const dt = new Date(rawTime || Date.now());
    timestampEl.innerHTML = `<i class="fa-regular fa-clock"></i> Sinkronisasi: ${dt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
  }

  // 2. Update KPI Snapshot
  if (intelData.headToHeadTable && Array.isArray(intelData.headToHeadTable)) {
    const netProfitRow = intelData.headToHeadTable.find(r => r.metric && r.metric.includes('Net Profit'));
    if (netProfitRow) {
      const intMarginEl = document.getElementById('kpiMarketInternalMargin');
      const peerMarginEl = document.getElementById('kpiMarketPeerMargin');
      if (intMarginEl) intMarginEl.textContent = netProfitRow.internalValue;
      if (peerMarginEl) peerMarginEl.textContent = netProfitRow.peerValue;
      const marginBadge = intMarginEl?.closest('.kpi-card')?.querySelector('.kpi-badge');
      if (marginBadge && netProfitRow.delta) {
        marginBadge.innerHTML = `<i class="fa-solid fa-arrow-trend-up"></i> ${escapeHtml(netProfitRow.delta)}`;
      }
    }

    const dsoRow = intelData.headToHeadTable.find(r => r.metric && (r.metric.includes('DSO') || r.metric.includes('Piutang')));
    if (dsoRow) {
      const intDsoEl = document.getElementById('kpiMarketInternalDso');
      const peerDsoEl = document.getElementById('kpiMarketPeerDso');
      if (intDsoEl) intDsoEl.textContent = dsoRow.internalValue;
      if (peerDsoEl) peerDsoEl.textContent = dsoRow.peerValue;
      const dsoBadge = intDsoEl?.closest('.kpi-card')?.querySelector('.kpi-badge');
      if (dsoBadge && dsoRow.delta) {
        dsoBadge.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ${escapeHtml(dsoRow.delta)}`;
      }
    }

    const priceRow = intelData.headToHeadTable.find(r => r.metric && r.metric.includes('Harga'));
    if (priceRow) {
      const intPriceEl = document.getElementById('kpiMarketInternalPrice');
      const peerPriceEl = document.getElementById('kpiMarketPeerPrice');
      if (intPriceEl) intPriceEl.textContent = priceRow.internalValue;
      if (peerPriceEl) peerPriceEl.textContent = priceRow.peerValue;
      const priceBadge = intPriceEl?.closest('.kpi-card')?.querySelector('.kpi-badge');
      if (priceBadge && priceRow.delta) {
        priceBadge.innerHTML = `<i class="fa-solid fa-check"></i> ${escapeHtml(priceRow.delta)}`;
      }
    }

    const usdRow = intelData.headToHeadTable.find(r => r.metric && r.metric.includes('Kurs'));
    if (usdRow) {
      const usdEl = document.getElementById('kpiMarketUsdRate');
      if (usdEl) usdEl.textContent = usdRow.internalValue;
      const peerUsdEl = usdEl?.closest('.kpi-value-group')?.querySelector('.kpi-subvalue');
      if (peerUsdEl && usdRow.peerValue) peerUsdEl.textContent = usdRow.peerValue;
      const usdBadge = usdEl?.closest('.kpi-card')?.querySelector('.kpi-badge');
      if (usdBadge && usdRow.delta) {
        usdBadge.innerHTML = `<i class="fa-solid fa-shield"></i> ${escapeHtml(usdRow.delta)}`;
      }
    }

    const tableBadge = document.getElementById('marketTableBadgeCount');
    if (tableBadge) {
      tableBadge.textContent = `${intelData.headToHeadTable.length} Parameter Terverifikasi`;
    }
  }

  // 3. Update Executive Summary Callout
  const execSummaryEl = document.getElementById('marketAiExecutiveSummary');
  if (execSummaryEl && intelData.aiInsights && intelData.aiInsights.executiveSummary) {
    execSummaryEl.textContent = intelData.aiInsights.executiveSummary;
  }

  // 4. Render Visualisasi & Komponen
  if (intelData.radarPositioning) {
    renderMarketRadarChart(intelData.radarPositioning, chartInstances);
  }
  if (intelData.scatterPlotPriceVsQuality) {
    renderMarketScatterChart(intelData.scatterPlotPriceVsQuality, chartInstances);
  }
  if (intelData.profitMarginComparison) {
    renderMarketMarginChart(intelData.profitMarginComparison, chartInstances);
  }
  if (intelData.headToHeadTable) {
    renderHeadToHeadTable(intelData.headToHeadTable);
  }
  if (intelData.aiInsights) {
    renderAiInsights(intelData.aiInsights);
  }
}

// ── ENDPOINT 2: EVALUASI 9 ALERT PROAKTIF ──
async function loadMarketAlertsData(token, forceRefresh = false) {
  let statusData = null;

  try {
    const res = await fetchWithAuth('/api/market-intel/status', token);
    if (res && res.ok) {
      const json = await res.json();
      if (json && (json.alerts || (json.data && json.data.alerts))) {
        statusData = json.alerts ? json : json.data;
      }
    }
  } catch (err) {
    console.warn('Gagal menghubungi endpoint /api/market-intel/status, menggunakan fallback terstandarisasi:', err);
  }

  if (!statusData) {
    statusData = JSON.parse(JSON.stringify(MOCK_MARKET_STATUS));
  }

  marketIntelState.alertsData = statusData;

  // Update Badge Counter
  const countBadge = document.getElementById('subnavAlertsCount');
  if (countBadge) {
    const triggeredCount = statusData.triggeredCount !== undefined ? statusData.triggeredCount :
      Object.values(statusData.alerts || {}).filter(a => a.isTriggered).length;
    countBadge.textContent = `${triggeredCount} Alert`;
    if (triggeredCount === 0) {
      countBadge.style.backgroundColor = '#dcfce7';
      countBadge.style.color = '#15803d';
    } else {
      countBadge.style.backgroundColor = '#fee2e2';
      countBadge.style.color = '#ef4444';
    }
  }

  renderMarketAlerts(statusData, marketIntelState.activeAlertFilter);
}

function renderMarketAlerts(statusData, filter = 'all') {
  const grid = document.getElementById('marketAlertsGrid');
  if (!grid || !statusData || !statusData.alerts) return;

  grid.innerHTML = '';
  const entries = Object.entries(statusData.alerts);

  const filteredEntries = entries.filter(([key, alert]) => {
    if (filter === 'all') return true;
    const cat = (alert.category || '').toLowerCase();
    return cat.includes(filter.toLowerCase());
  });

  if (filteredEntries.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 2.5rem; color: #64748b; background: #ffffff; border-radius: 8px; border: 1px solid #e2e8f0;">
        <i class="fa-solid fa-check-circle" style="font-size: 2rem; color: #10b981; margin-bottom: 0.5rem; display: block;"></i>
        Tidak ada alert dalam kategori "${escapeHtml(filter)}".
      </div>
    `;
    return;
  }

  filteredEntries.forEach(([key, alert]) => {
    const card = document.createElement('div');
    const isTriggered = !!alert.isTriggered;
    const statusStr = (alert.status || (isTriggered ? 'Warning' : 'Optimal')).toLowerCase();

    let statusClass = 'status-optimal';
    let badgeClass = 'badge-success';
    let icon = 'fa-circle-check';

    if (statusStr.includes('warn') || statusStr.includes('waspada')) {
      statusClass = 'status-warning';
      badgeClass = 'badge-warning';
      icon = 'fa-triangle-exclamation';
    } else if (statusStr.includes('opp') || statusStr.includes('peluang')) {
      statusClass = 'status-opportunity';
      badgeClass = 'badge-info';
      icon = 'fa-lightbulb';
    } else if (statusStr.includes('crit') || statusStr.includes('kritis') || statusStr.includes('bahaya')) {
      statusClass = 'status-critical';
      badgeClass = 'badge-danger';
      icon = 'fa-circle-xmark';
    }

    card.className = `alert-card-item ${statusClass}`;
    card.innerHTML = `
      <div>
        <div class="alert-card-header">
          <div>
            <span class="alert-category-badge">${escapeHtml(alert.category || 'Indikator')}</span>
            <h5 class="alert-card-title">${escapeHtml(alert.title || key)}</h5>
          </div>
          <span class="badge-status ${badgeClass}">
            <i class="fa-solid ${icon}"></i> ${escapeHtml(alert.status || (isTriggered ? 'Triggered' : 'Normal'))}
          </span>
        </div>
        <div class="alert-stat-box">
          <div>
            <div style="font-size: 0.7rem; color: #64748b; font-weight: 600;">Nilai Aktual:</div>
            <div class="alert-stat-value">${escapeHtml(alert.currentValue || alert.value || '-')}</div>
          </div>
          <div class="alert-threshold-text">
            <strong>Kriteria Ambang:</strong><br/>
            <span>${escapeHtml(alert.threshold || alert.formula || '-')}</span>
          </div>
        </div>
        <p class="alert-message-text">${escapeHtml(alert.message || alert.desc || '')}</p>
      </div>
    `;
    grid.appendChild(card);
  });
}

// ── ENDPOINT 3: DATA MENTAH SELURUH SUMBER ──
async function loadMarketSourcesData(token) {
  let sourcesData = null;

  try {
    const res = await fetchWithAuth('/api/market-intel/sources', token);
    if (res && res.ok) {
      const json = await res.json();
      if (json && (json.sources || (json.data && json.data.sources))) {
        sourcesData = json.sources ? json : json.data;
      }
    }
  } catch (err) {
    console.warn('Gagal menghubungi /api/market-intel/sources, menggunakan fallback terstandarisasi:', err);
  }

  if (!sourcesData) {
    sourcesData = JSON.parse(JSON.stringify(MOCK_MARKET_SOURCES));
  }

  marketIntelState.sourcesData = sourcesData;
  renderMarketSources(sourcesData);
}

function renderMarketSources(sourcesData) {
  const sources = sourcesData.sources || sourcesData;
  if (!sources) return;

  // 1. Render Tender LPSE
  const lpseBody = document.getElementById('sourcesLpseTableBody');
  const tenders = sources.lpseTenders || [];
  const lpseBadge = document.getElementById('lpseTotalBadge');
  if (lpseBadge) lpseBadge.textContent = `${tenders.length} Tender Terbuka`;

  if (lpseBody) {
    lpseBody.innerHTML = '';
    tenders.forEach(t => {
      const tr = document.createElement('tr');
      const hpsText = t.hpsFormatted || (t.hps ? formatRupiah(t.hps) : '-');
      tr.innerHTML = `
        <td><strong style="color: #2563eb;">${escapeHtml(t.id || '-')}</strong></td>
        <td><strong>${escapeHtml(t.title || '-')}</strong></td>
        <td style="color: #475569;">${escapeHtml(t.agency || '-')}</td>
        <td><span class="value-highlight" style="color: #15803d; font-weight: 700;">${escapeHtml(hpsText)}</span></td>
        <td style="font-size: 0.8rem; color: #64748b;">${escapeHtml(t.category || '-')}</td>
        <td style="font-size: 0.82rem; font-weight: 600;">${escapeHtml(t.deadline || '-')}</td>
        <td>
          <span class="badge-status badge-info" style="font-size: 0.75rem;">
            <i class="fa-solid fa-star"></i> Fit: ${escapeHtml(t.fitScore || 90)}%
          </span>
        </td>
        <td><span class="badge-status badge-success">${escapeHtml(t.status || 'Aktif')}</span></td>
      `;
      lpseBody.appendChild(tr);
    });
  }

  // 2. Render Audit UMK Compliance
  const umkBody = document.getElementById('sourcesUmkTableBody');
  const umkList = sources.umkCompliance || [];
  if (umkBody) {
    umkBody.innerHTML = '';
    umkList.forEach(u => {
      const tr = document.createElement('tr');
      const umkVal = u.umkFormatted || formatRupiah(u.umk || 0);
      const minSalVal = u.minSalaryFormatted || formatRupiah(u.minSalaryInternal || 0);
      tr.innerHTML = `
        <td><strong>${escapeHtml(u.city || '-')}</strong></td>
        <td style="color: #64748b;">${escapeHtml(u.province || '-')}</td>
        <td style="font-weight: 600;">${escapeHtml(umkVal)}</td>
        <td><span class="value-highlight" style="color: #15803d; font-weight: 700;">${escapeHtml(minSalVal)}</span></td>
        <td class="text-success" style="font-weight: 700;">${escapeHtml(u.gap || '-')}</td>
        <td>
          <span class="badge-status badge-success">
            <i class="fa-solid fa-circle-check"></i> ${escapeHtml(u.status || '100% Compliant')}
          </span>
        </td>
      `;
      umkBody.appendChild(tr);
    });
  }

  // 3. Render Makro & Valas USD
  if (sources.macroEconomic) {
    const macro = sources.macroEconomic;
    const usdEl = document.getElementById('macroUsdVal');
    const biRateEl = document.getElementById('macroBiRateVal');
    const infEl = document.getElementById('macroInflationVal');
    const usdImpactEl = document.getElementById('macroUsdImpact');

    if (usdEl && macro.usdIdrJisdor) {
      usdEl.textContent = `Rp ${Number(macro.usdIdrJisdor.value || 15850).toLocaleString('id-ID')}`;
    }
    if (usdImpactEl && macro.usdIdrJisdor && macro.usdIdrJisdor.impact) {
      usdImpactEl.textContent = macro.usdIdrJisdor.impact;
    }
    if (biRateEl && macro.biRate) {
      biRateEl.textContent = `${macro.biRate.value}%`;
    }
    if (infEl && macro.inflationBps) {
      infEl.textContent = `${macro.inflationBps.value}% YoY`;
    }
  }

  // 4. Render IDX Tech Peers
  const idxBody = document.getElementById('sourcesIdxTableBody');
  const peers = sources.idxPeers || [];
  if (idxBody) {
    idxBody.innerHTML = '';
    peers.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong style="color: #2563eb;">${escapeHtml(p.code || '-')}</strong></td>
        <td><strong>${escapeHtml(p.name || '-')}</strong></td>
        <td style="color: #64748b; font-size: 0.8rem;">${escapeHtml(p.sector || '-')}</td>
        <td style="font-weight: 600;">${escapeHtml(p.marketCap || '-')}</td>
        <td class="text-success" style="font-weight: 700;">${escapeHtml(p.netMargin)}%</td>
        <td style="font-weight: 600;">${escapeHtml(p.grossMargin)}%</td>
        <td style="color: #64748b;">${escapeHtml(p.p_e || '-')}x</td>
      `;
      idxBody.appendChild(tr);
    });
  }

  // 5. Render Competitor Catalog
  const compBody = document.getElementById('sourcesCompetitorTableBody');
  const competitors = sources.competitorCatalog || [];
  if (compBody) {
    compBody.innerHTML = '';
    competitors.forEach(c => {
      const tr = document.createElement('tr');
      const isInternal = (c.name || '').includes('AMI');
      const priceText = c.priceMonthly ? formatRupiah(c.priceMonthly) : '-';
      tr.innerHTML = `
        <td><strong style="${isInternal ? 'color: #10b981;' : ''}">${escapeHtml(c.name || '-')}</strong></td>
        <td><span class="badge-status ${isInternal ? 'badge-success' : 'badge-info'}">${escapeHtml(c.tier || '-')}</span></td>
        <td><span class="value-highlight" style="font-weight: 700;">${escapeHtml(priceText)} / bln</span></td>
        <td style="color: #475569;">${escapeHtml(c.users || '-')}</td>
        <td style="font-size: 0.82rem; color: #64748b;">${escapeHtml(c.support || '-')}</td>
      `;
      compBody.appendChild(tr);
    });
  }
}

// ── ENDPOINT 4: KONTEKS TEKS CHATBOT AI ──
async function loadMarketAiContext(token) {
  const preEl = document.getElementById('marketAiContextPre');
  if (preEl) preEl.textContent = 'Mengambil konteks teks teragregasi dari backend...';

  let contextStr = '';
  try {
    const res = await fetchWithAuth('/api/market-intel/context', token);
    if (res && res.ok) {
      const json = await res.json();
      if (json && (json.context || (json.data && json.data.context))) {
        contextStr = json.context || json.data.context;
      }
    }
  } catch (err) {
    console.warn('Gagal memuat konteks AI dari server:', err);
  }

  if (!contextStr) {
    contextStr = MOCK_MARKET_CONTEXT.context;
  }

  marketIntelState.contextText = contextStr;
  if (preEl) preEl.textContent = contextStr;
}

// ── RENDERERS GRAFIK & VISUALISASI ──
function renderMarketRadarChart(radarData, chartInstances) {
  const ctx = document.getElementById('marketRadarChart');
  if (!ctx || !radarData) return;

  if (chartInstances.marketRadar) chartInstances.marketRadar.destroy();

  const labels = radarData.labels || ["Profitabilitas", "Efisiensi SDM", "Kecepatan Piutang (DSO)", "Daya Saing Harga", "Kepatuhan Regulasi", "Peluang Pasar"];
  const internalScores = radarData.internalScores || [55, 23, 44, 60, 92, 40];
  const peerScores = radarData.peerMedianScores || [50, 50, 50, 50, 50, 50];

  chartInstances.marketRadar = new Chart(ctx, {
    type: 'radar',
    data: {
      labels: labels,
      datasets: [
        {
          label: 'AMI (Internal)',
          data: internalScores,
          backgroundColor: 'rgba(16, 185, 129, 0.22)',
          borderColor: '#10b981',
          pointBackgroundColor: '#10b981',
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          borderWidth: 2.5,
          fill: true
        },
        {
          label: 'Median Industri IDX Tech',
          data: peerScores,
          backgroundColor: 'rgba(148, 163, 184, 0.12)',
          borderColor: '#94a3b8',
          borderDash: [4, 4],
          pointBackgroundColor: '#94a3b8',
          pointBorderColor: '#ffffff',
          pointBorderWidth: 1.5,
          pointRadius: 3,
          borderWidth: 2,
          fill: true
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          min: 0,
          max: 100,
          ticks: {
            stepSize: 20,
            color: '#94a3b8',
            backdropColor: 'transparent',
            font: { size: 10 }
          },
          grid: { color: '#f1f5f9' },
          angleLines: { color: '#e2e8f0' },
          pointLabels: {
            color: '#1e293b',
            font: { size: 11, weight: '600' },
            padding: 10
          }
        }
      },
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            boxWidth: 12,
            padding: 12,
            font: { size: 11, weight: '600' },
            color: '#334155'
          }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${ctx.raw} / 100`
          }
        }
      }
    }
  });
}

function renderMarketScatterChart(scatterData, chartInstances) {
  const ctx = document.getElementById('marketScatterChart');
  if (!ctx || !scatterData) return;

  if (chartInstances.marketScatter) chartInstances.marketScatter.destroy();

  const amiPoints = [];
  const compPoints = [];

  scatterData.forEach(item => {
    const priceVal = item.priceMonthly !== undefined ? item.priceMonthly : (item.price !== undefined ? item.price : 0);
    const pt = {
      x: priceVal,
      y: item.qualityScore || 0,
      raw: item
    };
    if (item.category === 'us' || item.id === 'ami' || item.isInternal) {
      amiPoints.push(pt);
    } else {
      compPoints.push(pt);
    }
  });

  chartInstances.marketScatter = new Chart(ctx, {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: 'AMI Solution Suite',
          data: amiPoints,
          backgroundColor: '#10b981',
          borderColor: '#059669',
          borderWidth: 2,
          pointRadius: 10,
          pointHoverRadius: 13
        },
        {
          label: 'Kompetitor Pasar',
          data: compPoints,
          backgroundColor: '#ef4444',
          borderColor: '#dc2626',
          borderWidth: 2,
          pointRadius: 8,
          pointHoverRadius: 11
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { color: '#f1f5f9' },
          ticks: {
            color: '#64748b',
            callback: (val) => 'Rp ' + (val / 1000000).toFixed(1) + ' Jt'
          },
          title: {
            display: true,
            text: 'Harga Paket Bulanan (IDR)',
            color: '#64748b',
            font: { size: 11, weight: '600' }
          }
        },
        y: {
          min: 50,
          max: 100,
          grid: { color: '#f1f5f9' },
          ticks: { color: '#64748b', stepSize: 10 },
          title: {
            display: true,
            text: 'Skor Kapabilitas Produk (0 - 100)',
            color: '#64748b',
            font: { size: 11, weight: '600' }
          }
        }
      },
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            boxWidth: 12,
            padding: 14,
            font: { size: 11, weight: '600' },
            color: '#334155'
          }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const item = ctx.raw && ctx.raw.raw ? ctx.raw.raw : {};
              const name = item.name || 'Produk';
              const price = formatRupiah(ctx.raw.x || 0);
              const score = ctx.raw.y;
              const share = item.marketSharePct !== undefined ? ` | Pangsa Pasar: ${item.marketSharePct}%` : '';
              return `${name}: ${price} | Skor: ${score}${share}`;
            }
          }
        }
      }
    }
  });
}

function renderMarketMarginChart(marginData, chartInstances) {
  const ctx = document.getElementById('marketMarginChart');
  if (!ctx || !marginData) return;

  if (chartInstances.marketMargin) chartInstances.marketMargin.destroy();

  const labels = marginData.map(item => item.label || item.name || '-');
  const values = marginData.map(item => item.margin || 0);

  const bgColors = marginData.map(item => {
    if (item.isInternal) return '#10b981';
    if (item.isMedian) return '#f59e0b';
    return '#3b82f6';
  });

  const borderColors = marginData.map(item => {
    if (item.isInternal) return '#059669';
    if (item.isMedian) return '#d97706';
    return '#2563eb';
  });

  chartInstances.marketMargin = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels,
      datasets: [{
        label: 'Net Profit Margin (%)',
        data: values,
        backgroundColor: bgColors,
        borderColor: borderColors,
        borderWidth: 1.5,
        borderRadius: 8,
        maxBarThickness: 54,
        barPercentage: 0.65
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#1e293b', font: { weight: '600', size: 12 } }
        },
        y: {
          grid: { color: '#f1f5f9', borderDash: [4, 4] },
          ticks: {
            color: '#64748b',
            callback: (val) => `${val}%`
          }
        }
      },
      plugins: {
        legend: {
          display: true,
          position: 'bottom',
          labels: {
            generateLabels: () => [
              { text: 'AMI (Internal)', fillStyle: '#10b981', strokeStyle: '#059669', lineWidth: 1 },
              { text: 'Emiten Terbuka IDX Tech', fillStyle: '#3b82f6', strokeStyle: '#2563eb', lineWidth: 1 },
              { text: 'Median Industri', fillStyle: '#f59e0b', strokeStyle: '#d97706', lineWidth: 1 }
            ],
            boxWidth: 12,
            padding: 15,
            font: { size: 11, weight: '600' }
          }
        },
        tooltip: {
          callbacks: {
            title: (items) => {
              const idx = items[0].dataIndex;
              const item = marginData[idx] || {};
              return item.name ? `${item.label} (${item.name})` : item.label;
            },
            label: (ctx) => ` Net Profit Margin: ${ctx.raw}%`
          }
        }
      }
    }
  });
}

function renderHeadToHeadTable(tableData) {
  const tbody = document.getElementById('marketHeadToHeadBody');
  if (!tbody || !Array.isArray(tableData)) return;

  tbody.innerHTML = '';
  tableData.forEach(row => {
    const tr = document.createElement('tr');

    let statusBadgeClass = 'badge-status-optimal';
    let statusIcon = 'fa-circle-check';
    const statusLower = (row.status || '').toLowerCase();

    if (statusLower.includes('warn') || statusLower.includes('waspada')) {
      statusBadgeClass = 'badge-status-warning';
      statusIcon = 'fa-triangle-exclamation';
    } else if (statusLower.includes('crit') || statusLower.includes('kritis') || statusLower.includes('bahaya')) {
      statusBadgeClass = 'badge-status-critical';
      statusIcon = 'fa-circle-xmark';
    }

    const deltaStr = row.delta || '-';
    let deltaClass = '';
    if (deltaStr.startsWith('+') || deltaStr.toLowerCase().includes('optimal') || deltaStr.toLowerCase().includes('terpenuhi')) {
      deltaClass = 'text-success';
    } else if (deltaStr.startsWith('-') || deltaStr.toLowerCase().includes('defisit')) {
      deltaClass = 'text-danger';
    }

    tr.innerHTML = `
      <td><strong>${escapeHtml(row.metric || '')}</strong></td>
      <td><span class="value-highlight">${escapeHtml(row.internalValue || '-')}</span></td>
      <td style="color: #64748b;">${escapeHtml(row.peerValue || '-')}</td>
      <td class="${deltaClass}" style="font-weight: 700;">${escapeHtml(deltaStr)}</td>
      <td>
        <span class="badge-status-market ${statusBadgeClass}">
          <i class="fa-solid ${statusIcon}"></i> ${escapeHtml(row.status || 'Optimal')}
        </span>
      </td>
      <td style="color: #475569; font-size: 0.85rem; line-height: 1.45;">${escapeHtml(row.description || '')}</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderAiInsights(aiInsights) {
  if (!aiInsights) return;

  // 1. SWOT 4-Quadrant Matrix
  const swotGrid = document.getElementById('marketSwotGrid');
  const swot = aiInsights.swot || {};

  if (swotGrid) {
    swotGrid.innerHTML = `
      <div class="swot-box strength">
        <h4 style="color: #15803d;"><i class="fa-solid fa-check-double"></i> Strengths (Kekuatan)</h4>
        <ul>${(swot.strengths || []).map(s => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
      </div>
      <div class="swot-box weakness">
        <h4 style="color: #e11d48;"><i class="fa-solid fa-triangle-exclamation"></i> Weaknesses (Kelemahan)</h4>
        <ul>${(swot.weaknesses || []).map(w => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
      </div>
      <div class="swot-box opportunity">
        <h4 style="color: #0284c7;"><i class="fa-solid fa-lightbulb"></i> Opportunities (Peluang Pasar)</h4>
        <ul>${(swot.opportunities || []).map(o => `<li>${escapeHtml(o)}</li>`).join('')}</ul>
      </div>
      <div class="swot-box threat">
        <h4 style="color: #d97706;"><i class="fa-solid fa-shield-virus"></i> Threats (Ancaman Eksternal)</h4>
        <ul>${(swot.threats || []).map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
      </div>
    `;
  }

  // 2. Strategic Recommendations List
  const recContainer = document.getElementById('marketAiRecommendations');
  const recs = aiInsights.strategicRecommendations || [];

  if (recContainer && Array.isArray(recs)) {
    recContainer.innerHTML = '';
    recs.forEach((recText, idx) => {
      const itemDiv = document.createElement('div');
      itemDiv.className = 'rec-item';
      itemDiv.innerHTML = `
        <div class="rec-number">${idx + 1}</div>
        <div class="rec-text">${escapeHtml(typeof recText === 'string' ? recText : (recText.action || recText.impact || JSON.stringify(recText)))}</div>
      `;
      recContainer.appendChild(itemDiv);
    });
  }
}

// ==========================================================================
// MODUL FORECASTING (Multi-Scenario Projections & Commodity Supply-Demand)
// ==========================================================================

const forecastingState = {
  activeMetric: 'revenue',
  activeCommodity: 'CPO',
  activeCommodityUnit: 'ton',
  availableCommodities: [],
  projectionsData: null,
  supplyDemandData: null,
  advisoryOpen: false
};

function setupForecastingControls(token, chartInstances) {
  // 1. Sub-Navigation View Switcher
  const btnSubnavProjections = document.getElementById('btnSubnavProjections');
  const btnSubnavSupplyDemand = document.getElementById('btnSubnavSupplyDemand');
  const viewProjections = document.getElementById('forecastingSubViewProjections');
  const viewSupplyDemand = document.getElementById('forecastingSubViewSupplyDemand');
  const bannerContainer = document.getElementById('forecastingBannerAndAdvisoryContainer');
  const anchorProj = document.getElementById('forecastingPostChartAnchorProjections');
  const anchorSd = document.getElementById('forecastingPostChartAnchorSupplyDemand');

  const switchForecastingView = (activeBtn, targetView) => {
    [btnSubnavProjections, btnSubnavSupplyDemand].forEach(b => b?.classList.remove('active'));
    [viewProjections, viewSupplyDemand].forEach(v => {
      v?.classList.add('hidden');
      v?.classList.remove('active');
    });

    activeBtn?.classList.add('active');
    targetView?.classList.remove('hidden');
    targetView?.classList.add('active');

    // Pastikan banner & panel konsultan AI selalu berada tepat di bawah chart aktif
    if (bannerContainer) {
      if (targetView === viewSupplyDemand && anchorSd) {
        anchorSd.appendChild(bannerContainer);
      } else if (anchorProj) {
        anchorProj.appendChild(bannerContainer);
      }
    }

    // Trigger chart resize & re-render for visible container
    setTimeout(() => {
      if (targetView === viewSupplyDemand) {
        if (forecastingState.supplyDemandData) {
          renderForecastingSupplyDemandChart(forecastingState.supplyDemandData, chartInstances, forecastingState.activeCommodity);
        } else {
          loadForecastingSupplyDemand(token, chartInstances, forecastingState.activeCommodity);
        }
      } else if (targetView === viewProjections) {
        if (forecastingState.projectionsData) {
          renderForecastingProjectionsChart(forecastingState.projectionsData, chartInstances, forecastingState.activeMetric);
        } else {
          loadForecastingProjections(token, chartInstances, forecastingState.activeMetric);
        }
      }
    }, 60);
  };

  if (btnSubnavProjections) {
    btnSubnavProjections.addEventListener('click', (e) => {
      e.preventDefault();
      switchForecastingView(btnSubnavProjections, viewProjections);
    });
  }
  if (btnSubnavSupplyDemand) {
    btnSubnavSupplyDemand.addEventListener('click', (e) => {
      e.preventDefault();
      switchForecastingView(btnSubnavSupplyDemand, viewSupplyDemand);
    });
  }

  // 2. Metric Filter Pills
  const metricPills = document.querySelectorAll('#forecastingMetricFilterPills button');
  metricPills.forEach(btn => {
    btn.addEventListener('click', async () => {
      const metric = btn.getAttribute('data-metric');
      if (!metric || metric === forecastingState.activeMetric) return;

      metricPills.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      forecastingState.activeMetric = metric;

      const badge = document.getElementById('forecastingChartBadge');
      if (badge) badge.textContent = `Metrik: ${metric.toUpperCase()}`;

      await loadForecastingProjections(token, chartInstances, metric);
      if (forecastingState.advisoryOpen) {
        await loadForecastingAiAdvisory(token);
      }
    });
  });

  // 3. Modal Tambah / Pantau Komoditas & Manajemen Tampilan
  const modalAdd = document.getElementById('modalAddCommodity');
  const btnOpenModal = document.getElementById('btnOpenAddCommodityModal');
  const btnCloseModal = document.getElementById('btnCloseAddCommodityModal');
  const btnCloseModalX = document.getElementById('btnCloseAddCommodityModalX');
  const btnSubmitComm = document.getElementById('btnSubmitAddCommodity');
  const inputSearch = document.getElementById('catalogSearchInput');
  const btnCatalogAddAll = document.getElementById('btnCatalogAddAll');
  const btnCatalogReset = document.getElementById('btnCatalogResetDefault');

  const openAddModal = () => {
    if (modalAdd) {
      modalAdd.classList.remove('hidden');
      if (inputSearch) inputSearch.value = '';
      renderCatalogQuickGrid(token, chartInstances, '');
    }
  };
  const closeAddModal = () => {
    if (modalAdd) modalAdd.classList.add('hidden');
  };

  if (btnOpenModal) btnOpenModal.addEventListener('click', openAddModal);
  if (btnCloseModal) btnCloseModal.addEventListener('click', closeAddModal);
  if (btnCloseModalX) btnCloseModalX.addEventListener('click', closeAddModal);

  if (inputSearch) {
    inputSearch.addEventListener('input', (e) => {
      renderCatalogQuickGrid(token, chartInstances, e.target.value);
    });
  }

  if (btnCatalogAddAll) {
    btnCatalogAddAll.addEventListener('click', () => {
      const allCodes = (forecastingState.availableCommodities || []).map(c => c.code);
      saveDisplayedCommodityCodes(allCodes);
      renderForecastingCommodityPills(token, chartInstances);
      renderCatalogQuickGrid(token, chartInstances, inputSearch?.value || '');
      showToast(`Semua (${allCodes.length}) komoditas kini ditampilkan di toolbar.`);
    });
  }

  if (btnCatalogReset) {
    btnCatalogReset.addEventListener('click', async () => {
      saveDisplayedCommodityCodes([...DEFAULT_PINNED_COMMODITIES]);
      if (!DEFAULT_PINNED_COMMODITIES.some(code => code.toLowerCase() === (forecastingState.activeCommodity || '').toLowerCase())) {
        forecastingState.activeCommodity = DEFAULT_PINNED_COMMODITIES[0];
      }
      renderForecastingCommodityPills(token, chartInstances);
      renderCatalogQuickGrid(token, chartInstances, inputSearch?.value || '');
      await loadForecastingSupplyDemand(token, chartInstances, forecastingState.activeCommodity);
      showToast('Tampilan toolbar direset ke 5 komoditas utama.');
    });
  }

  if (btnSubmitComm) {
    btnSubmitComm.addEventListener('click', async () => {
      const inputCode = document.getElementById('inputCommCode');
      const inputName = document.getElementById('inputCommName');
      const selectCat = document.getElementById('selectCommCategory');
      const selectUnit = document.getElementById('selectCommUnit');
      const inputDesc = document.getElementById('inputCommDesc');

      const code = String(inputCode?.value || '').trim().toUpperCase();
      const name = String(inputName?.value || '').trim();
      const category = String(selectCat?.value || 'Agribisnis & Pangan');
      const unit = String(selectUnit?.value || 'ton');
      const description = String(inputDesc?.value || '').trim();

      if (!code || !name) {
        showToast('Kode dan Nama komoditas wajib diisi!');
        return;
      }

      const prevHtml = btnSubmitComm.innerHTML;
      btnSubmitComm.disabled = true;
      btnSubmitComm.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...`;

      try {
        const res = await fetchWithAuth('/api/forecasting/commodities', token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            name,
            category,
            unit,
            icon: 'fa-layer-group',
            description
          })
        });

        if (res && res.ok) {
          showToast(`Komoditas ${name} berhasil ditambahkan ke katalog & tampilan!`);
          closeAddModal();
          if (inputCode) inputCode.value = '';
          if (inputName) inputName.value = '';
          if (inputDesc) inputDesc.value = '';

          // Tambahkan ke daftar komoditas yang ditampilkan user
          const displayed = getDisplayedCommodityCodes();
          if (!displayed.some(c => c.toLowerCase() === code.toLowerCase())) {
            displayed.push(code);
            saveDisplayedCommodityCodes(displayed);
          }

          forecastingState.activeCommodity = code;
          forecastingState.activeCommodityUnit = unit;
          await loadForecastingCommodities(token, chartInstances);
        } else {
          showToast('Gagal mendaftarkan komoditas baru.');
        }
      } catch (err) {
        console.error('Gagal submit komoditas:', err);
        showToast('Terjadi kesalahan saat menyimpan komoditas.');
      } finally {
        btnSubmitComm.disabled = false;
        btnSubmitComm.innerHTML = prevHtml;
      }
    });
  }

  // 4. Redis Recompute Button
  const btnRecompute = document.getElementById('btnTriggerForecastingRecompute');
  if (btnRecompute) {
    btnRecompute.addEventListener('click', async () => {
      const icon = btnRecompute.querySelector('i');
      if (icon) icon.className = 'fa-solid fa-spinner fa-spin';
      btnRecompute.disabled = true;

      try {
        const res = await fetchWithAuth('/api/forecasting/recompute', token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        });
        const json = await res.json();
        const jobId = json?.jobId || 'sync_fallback';
        showToast(`Permintaan re-kalkulasi forecasting diproses (Job ID: ${jobId})...`);

        // Tunggu worker BullMQ menyelesaikan job sebelum reload data
        if (jobId && jobId !== 'sync_fallback') {
          for (let attempt = 0; attempt < 6; attempt++) {
            await new Promise(resolve => setTimeout(resolve, 750));
            try {
              const statusRes = await fetchWithAuth(`/api/forecasting/jobs/${encodeURIComponent(jobId)}`, token);
              if (statusRes && statusRes.ok) {
                const statusJson = await statusRes.json();
                if (statusJson?.state === 'completed' || statusJson?.state === 'failed') {
                  break;
                }
              }
            } catch (_) {
              break;
            }
          }
        }

        // Re-load data terbaru
        await Promise.all([
          loadForecastingProjections(token, chartInstances, forecastingState.activeMetric),
          loadForecastingSupplyDemand(token, chartInstances, forecastingState.activeCommodity)
        ]);
        if (forecastingState.advisoryOpen) {
          await loadForecastingAiAdvisory(token);
        }
        showToast('Data proyeksi & neraca komoditas berhasil diperbarui!');
      } catch (err) {
        console.error('Gagal mentrigger recompute forecasting:', err);
        showToast('Gagal menjalankan rekalkulasi forecasting.');
      } finally {
        setTimeout(() => {
          if (icon) icon.className = 'fa-solid fa-arrows-rotate';
          btnRecompute.disabled = false;
        }, 500);
      }
    });
  }

  // 5. Tombol AI Business Consultant & 6-Layer Strategic Advisory
  const btnAdvisory = document.getElementById('btnTriggerForecastingAiAdvisory');
  const btnCloseAdvisory = document.getElementById('btnCloseForecastingAdvisory');
  const advisoryPanel = document.getElementById('forecastingAiAdvisoryPanel');

  if (btnAdvisory) {
    btnAdvisory.addEventListener('click', async () => {
      const icon = btnAdvisory.querySelector('i');
      const prevHtml = btnAdvisory.innerHTML;
      btnAdvisory.disabled = true;
      btnAdvisory.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Menyusun Analisis Bisnis 6 Lapisan...`;

      try {
        forecastingState.advisoryOpen = true;
        if (advisoryPanel) {
          advisoryPanel.classList.remove('hidden');
        }
        await loadForecastingAiAdvisory(token);
        if (advisoryPanel) {
          advisoryPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        showToast('Analisis strategis konsultan bisnis AI (6 Lapisan) siap ditinjau!');
      } catch (err) {
        console.error('Gagal memuat AI Business Advisory:', err);
        showToast('Gagal memuat analisis AI.');
      } finally {
        btnAdvisory.disabled = false;
        btnAdvisory.innerHTML = prevHtml;
        if (icon && btnAdvisory.querySelector('i')) {
          btnAdvisory.querySelector('i').className = 'fa-solid fa-user-tie';
        }
      }
    });
  }

  if (btnCloseAdvisory && advisoryPanel) {
    btnCloseAdvisory.addEventListener('click', () => {
      forecastingState.advisoryOpen = false;
      advisoryPanel.classList.add('hidden');
    });
  }
}

async function loadForecastingAiAdvisory(token) {
  let advisoryData = null;

  try {
    const res = await fetchWithAuth('/api/forecasting/ai-advisory', token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        metric: forecastingState.activeMetric,
        commodity: forecastingState.activeCommodity,
        projections: forecastingState.projectionsData || [],
        supplyDemand: forecastingState.supplyDemandData || []
      })
    });
    if (res && res.ok) {
      const json = await res.json();
      if (json && json.success) {
        advisoryData = json;
      }
    }
  } catch (err) {
    console.warn('Menggunakan analisis konsultan lokal fallback:', err);
  }

  if (!advisoryData) {
    advisoryData = buildClientFallbackAdvisory();
  }

  renderForecastingAiAdvisory(advisoryData);
}

function buildClientFallbackAdvisory() {
  const metric = forecastingState.activeMetric || 'revenue';
  const commodity = forecastingState.activeCommodity || 'CPO';
  const proj = forecastingState.projectionsData || getClientFallbackProjections(metric);
  const first = proj[0] || {};
  const last = proj[proj.length - 1] || first;
  const m1Base = Number(first.base_case || 533000000);
  const m1Bull = Number(first.bull_case || 580970000);
  const m1Bear = Number(first.bear_case || 485030000);
  const m6Base = Number(last.base_case || m1Base);
  const expectedM1 = Math.round(0.5 * m1Base + 0.25 * m1Bull + 0.25 * m1Bear);
  const cum6M = proj.reduce((a, b) => a + Number(b.base_case || 0), 0);
  const slopePct = m1Base !== 0 ? Number((((m6Base - m1Base) / Math.abs(m1Base)) * 100).toFixed(1)) : 0;

  return {
    context: {
      metric,
      metricLabel: metric.toUpperCase(),
      commodity,
      healthStatus: slopePct >= 4 ? 'STRONG' : 'STABLE',
      healthLabel: slopePct >= 4 ? 'Momentum Pertumbuhan Kuat & Terukur' : 'Terkendali — Perlu Pengawalan Eksekusi',
      convictionScore: 81,
      expectedWeightedM1: expectedM1,
      cumulativeBase6M: cum6M,
      sixMonthSlopePct: slopePct
    },
    executiveSummary: `Proyeksi ${metric.toUpperCase()} menunjukkan Expected Value terboboti sebesar ${formatRupiahCompact(expectedM1)} pada bulan terdekat dengan kemiringan 6 bulan ${slopePct >= 0 ? '+' : ''}${slopePct}%. Prioritaskan pengamanan arus kas dan pengendalian biaya tetap mengacu pada batas aman Bear Case (${formatRupiahCompact(m1Bear)}), seraya menjaga kesiapan stok komoditas ${commodity} untuk menangkap skenario Bull Case (${formatRupiahCompact(m1Bull)}).`,
    operationalSustainment: [
      `Jaga service level pemenuhan pesanan sesuai kuantil optimal Q=${first.optimal_quantile_q || '0.850'} agar pertumbuhan penjualan tidak terhambat stockout.`,
      `Disiplinkan siklus penagihan piutang pelanggan (DSO < 45 hari) dan utamakan produk/layanan bermargin kotor tertinggi.`,
      `Selaraskan jadwal pengadaan pemasok dengan kapasitas gudang serta lead time komoditas ${commodity}.`
    ],
    forecastImprovementSteps: [
      `Jadikan batas Bear Case (${formatRupiahCompact(m1Bear)}) sebagai early-warning trigger untuk efisiensi OPEX 10%–15% dan akselerasi konversi pipeline B2B.`,
      `Pastikan histori transaksi minimal 12–24 bulan terisi rutin tanpa bulan kosong serta pisahkan pencatatan invoice akrual dari pelunasan kas.`,
      `Sertakan klausul penyesuaian harga bahan baku/kurs valas pada kontrak jangka panjang guna menekan deviasi proyeksi.`
    ],
    layers: [
      { layerNumber: 1, title: '1. Top-Down Makro', question: 'Bagaimana kondisi global, regional, negara, hingga sektor?', toolsAndData: 'Inflasi, BI-Rate, Kurs USD/IDR, Siklus Komoditas', status: 'WASPADA', diagnosis: 'Suku bunga dan kurs valas menuntut disiplin modal kerja serta lindung nilai biaya infrastruktur/impor.', recommendations: ['Terapkan batas fluktuasi kurs (FX cap) pada kontrak vendor & B2B.', 'Biayai ekspansi dari percepatan perputaran piutang internal.'] },
      { layerNumber: 2, title: '2. Fundamental Sektor/Komoditas (Bottom-Up)', question: 'Apakah pasar kelebihan atau kekurangan pasokan?', toolsAndData: `Neraca Pasokan-Permintaan ${commodity}, Stock-to-Use, Days of Cover`, status: 'TERPANTAU', diagnosis: `Keseimbangan pasokan ${commodity} dan utilisasi kapasitas internal menentukan stabilitas HPP serta ketepatan pengiriman.`, recommendations: ['Kunci kontrak pasokan lebih awal saat pasar ketat (TIGHT) atau gunakan lean inventory saat SURPLUS.', 'Jaga rasio biaya operasional terhadap omzet tetap efisien.'] },
      { layerNumber: 3, title: '3. Sinyal Pasar', question: 'Apa yang dikatakan harga dan pelaku pasar?', toolsAndData: 'Struktur Kurva (Contango/Backwardation), Spread Bull-Bear, Volatilitas, DSO', status: 'TERKENDALI', diagnosis: 'Kemiringan kurva dan lebar selang kepercayaan 95% mencerminkan ekspektasi harga serta risiko likuiditas hilir.', recommendations: ['Uji elastisitas harga Gabor-Granger sebelum memberi diskon.', 'Berikan insentif pelunasan cepat untuk menekan risiko piutang macet.'] },
      { layerNumber: 4, title: '4. Data Frekuensi Tinggi (Nowcasting)', question: 'Bagaimana kondisi sekarang sebelum data resmi terbit?', toolsAndData: 'Run-rate Faktur Mingguan, Kas Harian, Tender LPSE, Harga Web Kompetitor', status: 'AKTIF', diagnosis: 'Indikator mingguan mendeteksi perlambatan permintaan 2–3 minggu sebelum laporan bulanan resmi ditutup.', recommendations: ['Pantau pencapaian faktur setiap Jumat; intervensi di minggu ke-3 bila realisasi minggu ke-2 <42% dari Base Case.', 'Monitor tender baru & harga katalog web kompetitor secara rutin.'] },
      { layerNumber: 5, title: '5. Model & Skenario (Stress Test)', question: 'Apa yang terjadi jika asumsi berubah?', toolsAndData: 'Holt-Winters, Rekonsiliasi Hierarkis, Stress Test Bear & 95% Band', status: 'TERKALIBRASI', diagnosis: `Skenario tekanan menguji ketahanan margin saat realisasi turun ke ${formatRupiahCompact(m1Bear)}.`, recommendations: ['Siapkan protokol pemangkasan biaya non-esensial bila menyentuh ambang Bear Case.', 'Jaga kebersihan data historis bulanan dan kalibrasi kuantil Q tiap kuartal.'] },
      { layerNumber: 6, title: '6. Sintesis & Pandangan Resmi', question: 'Apa pandangan resmi dan seberapa yakin?', toolsAndData: `Bobot 50% Base / 25% Bull / 25% Bear -> ${formatRupiahCompact(expectedM1)}`, status: 'KEYAKINAN 81%', diagnosis: 'Komite pandangan menetapkan Expected Value terboboti sebagai jangkar perencanaan lintas divisi.', recommendations: ['Gunakan Base Case untuk target KPI, Bear Case untuk plafon biaya tetap, dan Bull Case untuk cadangan kapasitas.', 'Lakukan evaluasi akurasi proyeksi (S&OP) setiap tutup buku bulanan.'] }
    ]
  };
}

function renderForecastingAiAdvisory(data) {
  if (!data) return;
  const ctx = data.context || {};

  const subtitleEl = document.getElementById('advisoryPanelSubtitle');
  const healthBadge = document.getElementById('advisoryHealthBadge');
  const expEl = document.getElementById('advisoryExpectedVal');
  const cumEl = document.getElementById('advisoryCumulativeVal');
  const slopeEl = document.getElementById('advisorySlopeVal');
  const convEl = document.getElementById('advisoryConvictionVal');
  const execEl = document.getElementById('advisoryExecutiveSummary');
  const sustainList = document.getElementById('advisorySustainmentList');
  const recoveryList = document.getElementById('advisoryRecoveryList');
  const layersGrid = document.getElementById('advisoryLayersGrid');

  if (subtitleEl) {
    subtitleEl.textContent = `Metrik Aktif: ${ctx.metricLabel || (ctx.metric || 'Revenue').toUpperCase()} | Referensi Komoditas: ${ctx.commodity || 'CPO'} | Model: ${ctx.modelUsed || 'Holt-Winters'}`;
  }

  if (healthBadge) {
    const st = String(ctx.healthStatus || 'STABLE').toUpperCase();
    healthBadge.textContent = ctx.healthLabel || 'Terkendali';
    if (st === 'STRONG') {
      healthBadge.style.backgroundColor = '#dcfce7';
      healthBadge.style.color = '#15803d';
    } else if (st === 'AT_RISK') {
      healthBadge.style.backgroundColor = '#fee2e2';
      healthBadge.style.color = '#dc2626';
    } else {
      healthBadge.style.backgroundColor = '#fef3c7';
      healthBadge.style.color = '#b45309';
    }
  }

  if (expEl) expEl.textContent = formatRupiahCompact(Number(ctx.expectedWeightedM1 || 0));
  if (cumEl) cumEl.textContent = formatRupiahCompact(Number(ctx.cumulativeBase6M || 0));
  if (slopeEl) {
    const sl = Number(ctx.sixMonthSlopePct || 0);
    slopeEl.textContent = `${sl >= 0 ? '+' : ''}${sl}% (6 Bln)`;
    slopeEl.style.color = ctx.metric === 'cogs'
      ? (sl > 6 ? '#dc2626' : '#15803d')
      : (sl >= 0 ? '#15803d' : '#dc2626');
  }
  if (convEl) convEl.textContent = `${ctx.convictionScore || 80}% Keyakinan`;

  if (execEl) {
    execEl.textContent = data.executiveSummary || '';
  }

  if (sustainList) {
    sustainList.innerHTML = (data.operationalSustainment || [])
      .map(item => `<li>${escapeHtml(item)}</li>`)
      .join('');
  }

  if (recoveryList) {
    recoveryList.innerHTML = (data.forecastImprovementSteps || [])
      .map(item => `<li>${escapeHtml(item)}</li>`)
      .join('');
  }

  if (layersGrid) {
    layersGrid.innerHTML = (data.layers || []).map(layer => {
      const statusUpper = String(layer.status || '').toUpperCase();
      let pillClass = '';
      if (statusUpper.includes('KETAT') || statusUpper.includes('WASPADA') || statusUpper.includes('VOLATIL') || statusUpper.includes('SIAGA')) {
        pillClass = 'warn';
      } else if (statusUpper.includes('MENDUKUNG') || statusUpper.includes('SEIMBANG') || statusUpper.includes('TERKALIBRASI') || statusUpper.includes('KEYAKINAN')) {
        pillClass = 'good';
      }

      const recsHtml = (layer.recommendations || [])
        .map(r => `<li>${escapeHtml(r)}</li>`)
        .join('');

      return `
        <div class="advisory-layer-card">
          <div class="layer-card-top">
            <div>
              <h6 class="layer-card-title">${escapeHtml(layer.title || '')}</h6>
              <div class="layer-card-question">${escapeHtml(layer.question || '')}</div>
            </div>
            <span class="layer-status-pill ${pillClass}">${escapeHtml(layer.status || 'AKTIF')}</span>
          </div>
          <div class="layer-data-strip">
            <strong><i class="fa-solid fa-database" style="color:#2563eb;"></i> Data &amp; Alat:</strong> ${escapeHtml(layer.toolsAndData || '-')}
          </div>
          <p class="layer-diagnosis">${escapeHtml(layer.diagnosis || '')}</p>
          <ul class="layer-rec-list">${recsHtml}</ul>
        </div>
      `;
    }).join('');
  }
}

function getClientFallbackProjections(metric = 'revenue') {
  const m = String(metric || 'revenue').toLowerCase();
  const templates = {
    revenue: [
      { base_case: "533000000.00", bull_case: "580970000.00", bear_case: "485030000.00", confidence_lower_80: "490000000.00", confidence_upper_80: "576000000.00", confidence_lower_95: "450000000.00", confidence_upper_95: "616000000.00", optimal_quantile_q: "0.850", model_used: "Holt-Winters Multiplicative" },
      { base_case: "555000000.00", bull_case: "605000000.00", bear_case: "502000000.00", confidence_lower_80: "510000000.00", confidence_upper_80: "598000000.00", confidence_lower_95: "472000000.00", confidence_upper_95: "638000000.00", optimal_quantile_q: "0.850", model_used: "Holt-Winters Multiplicative" },
      { base_case: "542000000.00", bull_case: "592000000.00", bear_case: "491000000.00", confidence_lower_80: "498000000.00", confidence_upper_80: "585000000.00", confidence_lower_95: "460000000.00", confidence_upper_95: "625000000.00", optimal_quantile_q: "0.850", model_used: "Holt-Winters Multiplicative" },
      { base_case: "568000000.00", bull_case: "622000000.00", bear_case: "515000000.00", confidence_lower_80: "522000000.00", confidence_upper_80: "614000000.00", confidence_lower_95: "485000000.00", confidence_upper_95: "650000000.00", optimal_quantile_q: "0.850", model_used: "Holt-Winters Multiplicative" },
      { base_case: "595000000.00", bull_case: "655000000.00", bear_case: "538000000.00", confidence_lower_80: "545000000.00", confidence_upper_80: "645000000.00", confidence_lower_95: "505000000.00", confidence_upper_95: "685000000.00", optimal_quantile_q: "0.850", model_used: "Holt-Winters Multiplicative" },
      { base_case: "618000000.00", bull_case: "682000000.00", bear_case: "558000000.00", confidence_lower_80: "565000000.00", confidence_upper_80: "670000000.00", confidence_lower_95: "525000000.00", confidence_upper_95: "712000000.00", optimal_quantile_q: "0.850", model_used: "Holt-Winters Multiplicative" }
    ],
    cogs: [
      { base_case: "318000000.00", bull_case: "345000000.00", bear_case: "292000000.00", confidence_lower_80: "296000000.00", confidence_upper_80: "340000000.00", confidence_lower_95: "275000000.00", confidence_upper_95: "360000000.00", optimal_quantile_q: "0.820", model_used: "Holt Double Exponential" },
      { base_case: "329000000.00", bull_case: "358000000.00", bear_case: "302000000.00", confidence_lower_80: "308000000.00", confidence_upper_80: "352000000.00", confidence_lower_95: "285000000.00", confidence_upper_95: "375000000.00", optimal_quantile_q: "0.820", model_used: "Holt Double Exponential" },
      { base_case: "322000000.00", bull_case: "350000000.00", bear_case: "296000000.00", confidence_lower_80: "300000000.00", confidence_upper_80: "344000000.00", confidence_lower_95: "280000000.00", confidence_upper_95: "365000000.00", optimal_quantile_q: "0.820", model_used: "Holt Double Exponential" },
      { base_case: "338000000.00", bull_case: "368000000.00", bear_case: "310000000.00", confidence_lower_80: "315000000.00", confidence_upper_80: "362000000.00", confidence_lower_95: "294000000.00", confidence_upper_95: "384000000.00", optimal_quantile_q: "0.820", model_used: "Holt Double Exponential" },
      { base_case: "352000000.00", bull_case: "385000000.00", bear_case: "322000000.00", confidence_lower_80: "328000000.00", confidence_upper_80: "378000000.00", confidence_lower_95: "305000000.00", confidence_upper_95: "400000000.00", optimal_quantile_q: "0.820", model_used: "Holt Double Exponential" },
      { base_case: "364000000.00", bull_case: "398000000.00", bear_case: "332000000.00", confidence_lower_80: "338000000.00", confidence_upper_80: "390000000.00", confidence_lower_95: "315000000.00", confidence_upper_95: "415000000.00", optimal_quantile_q: "0.820", model_used: "Holt Double Exponential" }
    ],
    cashflow: [
      { base_case: "215000000.00", bull_case: "242000000.00", bear_case: "188000000.00", confidence_lower_80: "192000000.00", confidence_upper_80: "238000000.00", confidence_lower_95: "172000000.00", confidence_upper_95: "256000000.00", optimal_quantile_q: "0.880", model_used: "Holt-Winters Additive" },
      { base_case: "226000000.00", bull_case: "254000000.00", bear_case: "198000000.00", confidence_lower_80: "202000000.00", confidence_upper_80: "250000000.00", confidence_lower_95: "180000000.00", confidence_upper_95: "270000000.00", optimal_quantile_q: "0.880", model_used: "Holt-Winters Additive" },
      { base_case: "220000000.00", bull_case: "248000000.00", bear_case: "192000000.00", confidence_lower_80: "196000000.00", confidence_upper_80: "244000000.00", confidence_lower_95: "175000000.00", confidence_upper_95: "264000000.00", optimal_quantile_q: "0.880", model_used: "Holt-Winters Additive" },
      { base_case: "230000000.00", bull_case: "260000000.00", bear_case: "200000000.00", confidence_lower_80: "205000000.00", confidence_upper_80: "255000000.00", confidence_lower_95: "185000000.00", confidence_upper_95: "276000000.00", optimal_quantile_q: "0.880", model_used: "Holt-Winters Additive" },
      { base_case: "243000000.00", bull_case: "275000000.00", bear_case: "212000000.00", confidence_lower_80: "218000000.00", confidence_upper_80: "270000000.00", confidence_lower_95: "195000000.00", confidence_upper_95: "292000000.00", optimal_quantile_q: "0.880", model_used: "Holt-Winters Additive" },
      { base_case: "254000000.00", bull_case: "288000000.00", bear_case: "220000000.00", confidence_lower_80: "226000000.00", confidence_upper_80: "282000000.00", confidence_lower_95: "202000000.00", confidence_upper_95: "305000000.00", optimal_quantile_q: "0.880", model_used: "Holt-Winters Additive" }
    ]
  };

  const now = new Date();
  const baseArr = templates[m] || templates.revenue;
  return baseArr.map((row, idx) => {
    const dt = new Date(Date.UTC(now.getFullYear(), now.getMonth() + idx + 1, 1));
    return {
      ...row,
      target_metric: m,
      forecast_date: dt.toISOString().slice(0, 10)
    };
  });
}

async function loadForecastingProjections(token, chartInstances, metric = 'revenue') {
  let projections = null;
  try {
    const res = await fetchWithAuth(`/api/forecasting/projections?metric=${encodeURIComponent(metric)}`, token);
    if (res && res.ok) {
      const json = await res.json();
      if (json && Array.isArray(json.data) && json.data.length > 0) {
        projections = json.data;
      }
    }
  } catch (err) {
    console.warn('Gagal memuat proyeksi forecasting dari API:', err);
  }

  if (!projections || projections.length === 0) {
    projections = getClientFallbackProjections(metric);
  }

  // Pastikan selalu terurut kronologis ASC berdasarkan forecast_date
  projections = [...projections].sort((a, b) =>
    String(a.forecast_date || '').localeCompare(String(b.forecast_date || ''))
  );

  forecastingState.projectionsData = projections;

  // 1. Update KPI Cards
  const first = projections[0] || {};
  const baseVal = Number(first.base_case || 0);
  const bullVal = Number(first.bull_case || 0);
  const bearVal = Number(first.bear_case || 0);

  const kpiBase = document.getElementById('kpiForecastBaseCase');
  const kpiBasePeriod = document.getElementById('kpiForecastBasePeriod');
  const kpiBull = document.getElementById('kpiForecastBullCase');
  const kpiBullDelta = document.getElementById('kpiForecastBullDelta');
  const kpiBear = document.getElementById('kpiForecastBearCase');
  const kpiBearDelta = document.getElementById('kpiForecastBearDelta');
  const kpiQuantile = document.getElementById('kpiForecastQuantile');
  const kpiConfidenceBadge = document.getElementById('kpiForecastConfidenceBadge');
  const modelBadge = document.getElementById('forecastingActiveModelBadge');

  if (kpiBase) kpiBase.textContent = formatRupiahCompact(baseVal);
  if (kpiBasePeriod && first.forecast_date) kpiBasePeriod.textContent = formatForecastMonthYear(first.forecast_date);
  if (kpiBull) kpiBull.textContent = formatRupiahCompact(bullVal);
  if (kpiBear) kpiBear.textContent = formatRupiahCompact(bearVal);

  if (baseVal !== 0) {
    const denom = Math.abs(baseVal);
    const bullPctNum = ((bullVal - baseVal) / denom) * 100;
    const bearPctNum = ((bearVal - baseVal) / denom) * 100;
    const bullPrefix = bullPctNum >= 0 ? '+' : '';
    const bearPrefix = bearPctNum >= 0 ? '+' : '';
    if (kpiBullDelta) kpiBullDelta.innerHTML = `<i class="fa-solid fa-arrow-trend-up"></i> ${bullPrefix}${bullPctNum.toFixed(1)}% vs Base`;
    if (kpiBearDelta) kpiBearDelta.innerHTML = `<i class="fa-solid fa-shield-halved"></i> ${bearPrefix}${bearPctNum.toFixed(1)}% vs Base`;
  }

  if (kpiQuantile) kpiQuantile.textContent = `Q = ${first.optimal_quantile_q || '0.850'}`;
  if (kpiConfidenceBadge && first.confidence_lower_95 !== undefined && first.confidence_upper_95 !== undefined) {
    kpiConfidenceBadge.textContent = `95% Conv: ${formatRupiahCompact(Number(first.confidence_lower_95))} - ${formatRupiahCompact(Number(first.confidence_upper_95))}`;
  }

  if (modelBadge && first.model_used) {
    modelBadge.innerHTML = `<i class="fa-solid fa-brain"></i> Model: ${escapeHtml(first.model_used)}`;
  }

  // Update timestamp
  const tsEl = document.getElementById('forecastingTimestamp');
  if (tsEl) {
    const ts = first.generated_at ? new Date(first.generated_at) : new Date();
    tsEl.innerHTML = `<i class="fa-regular fa-clock"></i> Sinkronisasi: ${ts.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
  }

  // 2. Render Chart
  renderForecastingProjectionsChart(projections, chartInstances, metric);

  // 3. Render Table
  renderForecastingProjectionsTable(projections);
}

function renderForecastingProjectionsChart(data, chartInstances, metric = 'revenue') {
  const ctx = document.getElementById('forecastingProjectionsChart');
  if (!ctx || !Array.isArray(data)) return;

  if (chartInstances.forecastingProjections) {
    chartInstances.forecastingProjections.destroy();
  }

  const labels = data.map(d => formatForecastMonthYear(d.forecast_date));
  const baseCases = data.map(d => Number(d.base_case || 0));
  const bullCases = data.map(d => Number(d.bull_case || 0));
  const bearCases = data.map(d => Number(d.bear_case || 0));

  chartInstances.forecastingProjections = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Bull Case (25% Optimis)',
          data: bullCases,
          borderColor: '#10b981',
          borderDash: [5, 5],
          borderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#10b981',
          tension: 0.3
        },
        {
          label: 'Base Case (50% Skenario Utama)',
          data: baseCases,
          borderColor: '#2563eb',
          backgroundColor: 'rgba(37, 99, 235, 0.08)',
          fill: true,
          borderWidth: 2.5,
          pointRadius: 5,
          pointHoverRadius: 7,
          pointBackgroundColor: '#2563eb',
          tension: 0.3
        },
        {
          label: 'Bear Case (25% Risiko/Mitigasi)',
          data: bearCases,
          borderColor: '#f59e0b',
          borderDash: [5, 5],
          borderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: '#f59e0b',
          tension: 0.3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { weight: '600', size: 11 }, color: '#64748b' }
        },
        y: {
          grid: { color: '#f1f5f9' },
          ticks: {
            font: { size: 11 },
            color: '#64748b',
            callback: (v) => {
              const abs = Math.abs(v);
              const sign = v < 0 ? '-' : '';
              if (abs >= 1e9) return `${sign}Rp ${(abs / 1e9).toFixed(1)} M`;
              if (abs >= 1e6) return `${sign}Rp ${(abs / 1e6).toFixed(0)} Jt`;
              return `${sign}Rp ${abs.toLocaleString('id-ID')}`;
            }
          }
        }
      },
      plugins: {
        legend: {
          position: 'top',
          labels: {
            boxWidth: 12,
            padding: 14,
            font: { size: 11, weight: '600' },
            color: '#334155'
          }
        },
        tooltip: {
          backgroundColor: '#0f172a',
          padding: 10,
          titleFont: { size: 12, weight: '700' },
          bodyFont: { size: 11 },
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${formatRupiah(ctx.parsed.y)}`
          }
        }
      }
    }
  });
}

function renderForecastingProjectionsTable(data) {
  const tbody = document.getElementById('forecastingProjectionsTableBody');
  if (!tbody || !Array.isArray(data)) return;

  tbody.innerHTML = '';
  data.forEach(item => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${formatForecastMonthYear(item.forecast_date)}</strong></td>
      <td style="color: #2563eb; font-weight: 700;">${formatRupiah(Number(item.base_case || 0))}</td>
      <td style="color: #10b981; font-weight: 700;">${formatRupiah(Number(item.bull_case || 0))}</td>
      <td style="color: #f59e0b; font-weight: 700;">${formatRupiah(Number(item.bear_case || 0))}</td>
      <td style="color: #64748b; font-size: 0.82rem;">${formatRupiahCompact(Number(item.confidence_lower_80 || 0))} - ${formatRupiahCompact(Number(item.confidence_upper_80 || 0))}</td>
      <td style="color: #64748b; font-size: 0.82rem;">${formatRupiahCompact(Number(item.confidence_lower_95 || 0))} - ${formatRupiahCompact(Number(item.confidence_upper_95 || 0))}</td>
      <td><span class="pill-badge pill-role" style="font-size: 0.72rem;">Q=${item.optimal_quantile_q || '-'}</span></td>
      <td><span style="font-size: 0.8rem; color: #475569;">${escapeHtml(item.model_used || 'Holt-Winters')}</span></td>
    `;
    tbody.appendChild(tr);
  });
}

const DEFAULT_PINNED_COMMODITIES = ['CPO', 'Beras', 'Batubara', 'Kopi', 'Nikel'];

function getDisplayedCommodityCodes() {
  try {
    const raw = localStorage.getItem('ami_displayed_commodities');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Gagal membaca displayed commodities:', e);
  }
  return [...DEFAULT_PINNED_COMMODITIES];
}

function saveDisplayedCommodityCodes(codes) {
  try {
    localStorage.setItem('ami_displayed_commodities', JSON.stringify(codes));
  } catch (e) {
    console.warn('Gagal menyimpan displayed commodities ke localStorage:', e);
  }
}

async function loadForecastingCommodities(token, chartInstances) {
  let list = [];
  try {
    const res = await fetchWithAuth('/api/forecasting/commodities', token);
    if (res && res.ok) {
      const json = await res.json();
      if (json && Array.isArray(json.data) && json.data.length > 0) {
        list = json.data;
      }
    }
  } catch (err) {
    console.warn('Gagal fetch komoditas:', err);
  }

  if (list.length === 0) {
    list = [
      { code: 'CPO', name: 'Kelapa Sawit (CPO)', category: 'Agribisnis & Pangan', unit: 'ton', icon: 'fa-seedling' },
      { code: 'Beras', name: 'Beras Nasional', category: 'Agribisnis & Pangan', unit: 'ton', icon: 'fa-wheat-awn' },
      { code: 'Batubara', name: 'Batubara (Thermal Coal)', category: 'Energi & Tambang', unit: 'ton', icon: 'fa-cubes-stacked' },
      { code: 'Kopi', name: 'Kopi Robusta & Arabika', category: 'Agribisnis & Pangan', unit: 'ton', icon: 'fa-mug-hot' },
      { code: 'Nikel', name: 'Nikel & Smelter', category: 'Mineral & Logam', unit: 'ton', icon: 'fa-gem' }
    ];
  }

  forecastingState.availableCommodities = list;

  // Render dynamic pills berdasarkan konfigurasi tampilan yang dipilih user
  renderForecastingCommodityPills(token, chartInstances);

  // Load neraca supply-demand untuk komoditas aktif
  if (forecastingState.activeCommodity) {
    await loadForecastingSupplyDemand(token, chartInstances, forecastingState.activeCommodity);
  }
}

function renderForecastingCommodityPills(token, chartInstances) {
  const container = document.getElementById('forecastingCommodityPills');
  if (!container) return;

  const allCommodities = forecastingState.availableCommodities || [];
  let displayedCodes = getDisplayedCommodityCodes();

  // Filter komoditas yang saat ini ditampilkan
  const displayedList = allCommodities.filter(c =>
    displayedCodes.some(code => code.toLowerCase() === c.code.toLowerCase())
  );

  // Jika daftar kosong (semua di-delete oleh user)
  if (displayedList.length === 0) {
    container.innerHTML = `
      <div class="commodity-empty-toolbar">
        <i class="fa-solid fa-layer-group" style="color: #64748b;"></i>
        <span>Belum ada komoditas di toolbar tampilan.</span>
        <button type="button" class="commodity-add-btn" id="btnEmptyToolbarAdd" style="padding: 0.3rem 0.75rem; font-size: 0.76rem;">
          <i class="fa-solid fa-plus"></i> Tambah Komoditas
        </button>
        <button type="button" class="btn-catalog-action" id="btnEmptyToolbarReset">
          <i class="fa-solid fa-rotate-left"></i> Pulihkan 5 Utama
        </button>
      </div>
    `;

    const btnEmptyAdd = document.getElementById('btnEmptyToolbarAdd');
    const btnEmptyReset = document.getElementById('btnEmptyToolbarReset');
    const modalAdd = document.getElementById('modalAddCommodity');

    if (btnEmptyAdd && modalAdd) {
      btnEmptyAdd.addEventListener('click', () => {
        modalAdd.classList.remove('hidden');
        renderCatalogQuickGrid(token, chartInstances);
      });
    }

    if (btnEmptyReset) {
      btnEmptyReset.addEventListener('click', async () => {
        saveDisplayedCommodityCodes([...DEFAULT_PINNED_COMMODITIES]);
        forecastingState.activeCommodity = DEFAULT_PINNED_COMMODITIES[0];
        renderForecastingCommodityPills(token, chartInstances);
        await loadForecastingSupplyDemand(token, chartInstances, forecastingState.activeCommodity);
        showToast('Tampilan toolbar dipulihkan ke 5 komoditas utama.');
      });
    }
    return;
  }

  // Pastikan ada komoditas aktif yang valid di antara komoditas yang sedang ditampilkan
  let activeItem = displayedList.find(c => c.code.toLowerCase() === (forecastingState.activeCommodity || '').toLowerCase());
  if (!activeItem) {
    activeItem = displayedList[0];
    forecastingState.activeCommodity = activeItem.code;
  }
  forecastingState.activeCommodityUnit = activeItem.unit || 'ton';

  const badge = document.getElementById('forecastingSdCommodityBadge');
  if (badge) badge.textContent = `Komoditas: ${activeItem.name || activeItem.code}`;

      container.innerHTML = '';
      displayedList.forEach(c => {
        const isActive = c.code.toLowerCase() === forecastingState.activeCommodity.toLowerCase();
        const pill = document.createElement('div');
        pill.className = `commodity-pill-tab ${isActive ? 'active' : ''}`;
        pill.setAttribute('data-commodity', c.code);
        pill.setAttribute('data-unit', c.unit || 'ton');

        const customMarker = c.is_custom || c.company_id ? `<span class="pill-custom-marker">Kustom</span>` : '';

          pill.innerHTML = `
      <span class="pill-comm-label">
        <i class="fa-solid ${escapeHtml(c.icon || 'fa-box')}"></i>
        <span>${escapeHtml(c.name || c.code)}</span>
        ${customMarker}
      </span>
      <span class="pill-comm-remove" title="Hapus ${escapeHtml(c.name || c.code)} dari tampilan" data-remove="${c.code}">
        <i class="fa-solid fa-xmark"></i>
      </span>
    `;

          // Klik pada pill -> pilih komoditas
          pill.addEventListener('click', async (e) => {
            // Jika yang diklik adalah tombol remove, abaikan
            if (e.target.closest('.pill-comm-remove')) return;

            if (c.code.toLowerCase() === (forecastingState.activeCommodity || '').toLowerCase()) return;

            document.querySelectorAll('#forecastingCommodityPills .commodity-pill-tab').forEach(b => b.classList.remove('active'));
            pill.classList.add('active');

              forecastingState.activeCommodity = c.code;
              forecastingState.activeCommodityUnit = c.unit || 'ton';

              if (badge) badge.textContent = `Komoditas: ${c.name || c.code}`;

              await loadForecastingSupplyDemand(token, chartInstances, c.code);
              if (forecastingState.advisoryOpen) {
                await loadForecastingAiAdvisory(token);
              }
            });

          // Klik tombol remove (silang) -> hapus komoditas dari tampilan toolbar
          const removeBtn = pill.querySelector('.pill-comm-remove');
          if (removeBtn) {
            removeBtn.addEventListener('click', async (e) => {
              e.stopPropagation();

              let currentCodes = getDisplayedCommodityCodes();
              currentCodes = currentCodes.filter(code => code.toLowerCase() !== c.code.toLowerCase());
              saveDisplayedCommodityCodes(currentCodes);

              showToast(`Komoditas "${c.name || c.code}" dihapus dari tampilan toolbar.`);

              // Jika yang dihapus sedang aktif, beralih ke komoditas lain
              if (c.code.toLowerCase() === (forecastingState.activeCommodity || '').toLowerCase()) {
                const remaining = (forecastingState.availableCommodities || []).filter(item =>
                  currentCodes.some(code => code.toLowerCase() === item.code.toLowerCase())
                );
                if (remaining.length > 0) {
                  forecastingState.activeCommodity = remaining[0].code;
                  forecastingState.activeCommodityUnit = remaining[0].unit || 'ton';
                  await loadForecastingSupplyDemand(token, chartInstances, forecastingState.activeCommodity);
                }
              }

              renderForecastingCommodityPills(token, chartInstances);

              const modal = document.getElementById('modalAddCommodity');
              if (modal && !modal.classList.contains('hidden')) {
                const searchVal = document.getElementById('catalogSearchInput')?.value || '';
                renderCatalogQuickGrid(token, chartInstances, searchVal);
              }
            });
          }

      container.appendChild(pill);
    });
  }

    function renderCatalogQuickGrid(token, chartInstances, searchQuery = '') {
      const grid = document.getElementById('catalogQuickGrid');
      if (!grid) return;

      grid.innerHTML = '';
      const commodities = forecastingState.availableCommodities || [];
      const displayedCodes = getDisplayedCommodityCodes();
      const query = String(searchQuery || '').trim().toLowerCase();

        const filtered = commodities.filter(c => {
          if (!query) return true;
          const nameMatch = (c.name || '').toLowerCase().includes(query);
          const codeMatch = (c.code || '').toLowerCase().includes(query);
          const catMatch = (c.category || '').toLowerCase().includes(query);
          return nameMatch || codeMatch || catMatch;
        });

        if (filtered.length === 0) {
          grid.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 1.5rem; text-align: center; color: #64748b; font-size: 0.85rem;">
        <i class="fa-solid fa-magnifying-glass" style="font-size: 1.3rem; margin-bottom: 0.5rem; display: block; color: #cbd5e1;"></i>
        Tidak ditemukan komoditas dengan kata kunci "<strong>${escapeHtml(searchQuery)}</strong>".
      </div>
    `;
          return;
        }

        filtered.forEach(c => {
          const isDisplayed = displayedCodes.some(code => code.toLowerCase() === c.code.toLowerCase());
          const isCustom = Boolean(c.is_custom || c.company_id);

          const chip = document.createElement('div');
          chip.className = `catalog-chip ${isDisplayed ? 'is-displayed' : ''}`;
          chip.innerHTML = `
      <div class="catalog-chip-left">
        <div class="catalog-chip-icon"><i class="fa-solid ${escapeHtml(c.icon || 'fa-box')}"></i></div>
        <div class="catalog-chip-info">
          <div class="catalog-chip-name">
            ${escapeHtml(c.name || c.code)}
            ${isCustom ? `<span class="pill-custom-marker">Kustom</span>` : ''}
          </div>
          <div class="catalog-chip-meta">
            <span class="catalog-chip-tag">${escapeHtml(c.category || 'Komoditas')}</span>
            <span>• ${escapeHtml(c.unit || 'ton')}</span>
          </div>
        </div>
      </div>
      <div class="catalog-chip-actions">
        ${isDisplayed ? `
          <span class="badge-displayed-pill"><i class="fa-solid fa-check"></i> Aktif</span>
          <button type="button" class="btn-chip-action btn-chip-remove" data-code="${escapeHtml(c.code)}" title="Hapus dari tampilan toolbar">
            <i class="fa-solid fa-xmark"></i> Hapus
          </button>
        ` : `
          <button type="button" class="btn-chip-action btn-chip-add" data-code="${escapeHtml(c.code)}" title="Tambahkan ke tampilan toolbar">
            <i class="fa-solid fa-plus"></i> Tambah
          </button>
        `}
        ${isCustom ? `
          <button type="button" class="btn-chip-delete-custom" data-code="${escapeHtml(c.code)}" title="Hapus permanen komoditas kustom dari sistem">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        ` : ''}
      </div>
    `;

            // Handler Tambah ke Tampilan
            const addBtn = chip.querySelector('.btn-chip-add');
            if (addBtn) {
              addBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                let cur = getDisplayedCommodityCodes();
                if (!cur.some(code => code.toLowerCase() === c.code.toLowerCase())) {
                  cur.push(c.code);
                  saveDisplayedCommodityCodes(cur);
                }

                forecastingState.activeCommodity = c.code;
                forecastingState.activeCommodityUnit = c.unit || 'ton';

                    renderForecastingCommodityPills(token, chartInstances);
                    renderCatalogQuickGrid(token, chartInstances, searchQuery);

                    await loadForecastingSupplyDemand(token, chartInstances, c.code);
                    if (forecastingState.advisoryOpen) {
                      await loadForecastingAiAdvisory(token);
                    }

                    showToast(`Komoditas "${c.name || c.code}" ditambahkan ke toolbar tampilan.`);
                  });
              }

              // Handler Hapus dari Tampilan
              const removeBtn = chip.querySelector('.btn-chip-remove');
              if (removeBtn) {
                removeBtn.addEventListener('click', async (e) => {
                  e.stopPropagation();
                  let cur = getDisplayedCommodityCodes();
                  cur = cur.filter(code => code.toLowerCase() !== c.code.toLowerCase());
                  saveDisplayedCommodityCodes(cur);

                if (c.code.toLowerCase() === (forecastingState.activeCommodity || '').toLowerCase()) {
                  const remaining = (forecastingState.availableCommodities || []).filter(item =>
                    cur.some(code => code.toLowerCase() === item.code.toLowerCase())
                  );
                  if (remaining.length > 0) {
                    forecastingState.activeCommodity = remaining[0].code;
                    forecastingState.activeCommodityUnit = remaining[0].unit || 'ton';
                    await loadForecastingSupplyDemand(token, chartInstances, forecastingState.activeCommodity);
                  }
                }

                renderForecastingCommodityPills(token, chartInstances);
                renderCatalogQuickGrid(token, chartInstances, searchQuery);

                showToast(`Komoditas "${c.name || c.code}" dihapus dari toolbar tampilan.`);
              });
        }

    // Handler Hapus Permanen Komoditas Kustom
    const delCustomBtn = chip.querySelector('.btn-chip-delete-custom');
        if (delCustomBtn) {
          delCustomBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (!confirm(`Hapus permanen komoditas kustom "${c.name || c.code}" dari sistem?`)) {
              return;
            }

            try {
              await fetchWithAuth(`/api/forecasting/commodities/${encodeURIComponent(c.code)}`, token, {
                method: 'DELETE'
              });

              forecastingState.availableCommodities = (forecastingState.availableCommodities || []).filter(
                item => item.code.toLowerCase() !== c.code.toLowerCase()
              );

              let cur = getDisplayedCommodityCodes();
              cur = cur.filter(code => code.toLowerCase() !== c.code.toLowerCase());
              saveDisplayedCommodityCodes(cur);

              if (c.code.toLowerCase() === (forecastingState.activeCommodity || '').toLowerCase()) {
                const remaining = forecastingState.availableCommodities.filter(item =>
                  cur.some(code => code.toLowerCase() === item.code.toLowerCase())
                );
                forecastingState.activeCommodity = remaining.length > 0 ? remaining[0].code : 'CPO';
                await loadForecastingSupplyDemand(token, chartInstances, forecastingState.activeCommodity);
              }

              renderForecastingCommodityPills(token, chartInstances);
              renderCatalogQuickGrid(token, chartInstances, searchQuery);

              showToast(`Komoditas kustom "${c.name || c.code}" berhasil dihapus.`);
            } catch (err) {
              console.error('Gagal menghapus komoditas kustom:', err);
              showToast('Gagal menghapus komoditas kustom.');
            }
          });
        }

        grid.appendChild(chip);
      });
    }

    async function loadForecastingSupplyDemand(token, chartInstances, commodity = 'CPO') {
      let list = null;
      try {
        const res = await fetchWithAuth(`/api/forecasting/supply-demand?commodity=${encodeURIComponent(commodity)}`, token);
        if (res && res.ok) {
          const json = await res.json();
          if (json && Array.isArray(json.data) && json.data.length > 0) {
            list = json.data;
          }
        }
      } catch (err) {
        console.warn('Gagal memuat data supply-demand:', err);
      }

      if (!list || list.length === 0) {
        list = [
          { commodity_or_sector: commodity, period_year_month: "2026-08", total_supply: "47200000.00", production_volume: "44000000.00", import_volume: "3200000.00", total_demand: "45100000.00", consumption_volume: "18900000.00", export_volume: "26200000.00", stock_to_use_ratio: "13.10", days_of_cover: 33, market_tightness: "BALANCED", lead_time_days: 17 },
          { commodity_or_sector: commodity, period_year_month: "2026-09", total_supply: "47800000.00", production_volume: "44500000.00", import_volume: "3300000.00", total_demand: "45800000.00", consumption_volume: "19200000.00", export_volume: "26600000.00", stock_to_use_ratio: "12.95", days_of_cover: 32, market_tightness: "BALANCED", lead_time_days: 17 },
          { commodity_or_sector: commodity, period_year_month: "2026-10", total_supply: "48500000.00", production_volume: "45000000.00", import_volume: "3500000.00", total_demand: "46200000.00", consumption_volume: "19500000.00", export_volume: "26700000.00", stock_to_use_ratio: "12.80", days_of_cover: 32, market_tightness: "TIGHT", lead_time_days: 18 }
        ];
      }

      // Pastikan selalu terurut kronologis ASC (terlama -> terbaru) agar grafik & KPI konsisten
      list = [...list].sort((a, b) =>
        String(a.period_year_month || '').localeCompare(String(b.period_year_month || ''))
      );

      forecastingState.supplyDemandData = list;

      // Cari metadata komoditas untuk satuan volume
      const commMeta = (forecastingState.availableCommodities || []).find(
        c => c.code.toLowerCase() === commodity.toLowerCase()
      );
      if (commMeta) {
        forecastingState.activeCommodityUnit = commMeta.unit || 'ton';
      }
      const unit = forecastingState.activeCommodityUnit || 'ton';

      // 1. Update KPI Snapshot (elemen terakhir adalah periode terbaru)
      const latest = list[list.length - 1] || {};
      const kpiSupply = document.getElementById('kpiSdTotalSupply');
      const kpiSupplyBreak = document.getElementById('kpiSdSupplyBreakdown');
      const kpiDemand = document.getElementById('kpiSdTotalDemand');
      const kpiDemandBreak = document.getElementById('kpiSdDemandBreakdown');
      const kpiTight = document.getElementById('kpiSdMarketTightness');
      const kpiTightBadge = document.getElementById('kpiSdMarketTightnessBadge');
      const kpiStock = document.getElementById('kpiSdStockRatio');
      const kpiDays = document.getElementById('kpiSdDaysCover');

      if (kpiSupply) kpiSupply.innerHTML = `${formatVolumeCompact(Number(latest.total_supply || 0))} <span style="font-size: 0.85rem; font-weight: 500; color: #64748b;">${escapeHtml(unit)}</span>`;
      if (kpiSupplyBreak) kpiSupplyBreak.textContent = `Prod: ${formatVolumeCompact(Number(latest.production_volume || 0))} | Imp: ${formatVolumeCompact(Number(latest.import_volume || 0))}`;
      if (kpiDemand) kpiDemand.innerHTML = `${formatVolumeCompact(Number(latest.total_demand || 0))} <span style="font-size: 0.85rem; font-weight: 500; color: #64748b;">${escapeHtml(unit)}</span>`;
      if (kpiDemandBreak) kpiDemandBreak.textContent = `Kons: ${formatVolumeCompact(Number(latest.consumption_volume || 0))} | Eksp: ${formatVolumeCompact(Number(latest.export_volume || 0))}`;

      const tightnessStr = (latest.market_tightness || 'BALANCED').toUpperCase();
      if (kpiTight) kpiTight.textContent = tightnessStr;
      if (kpiTightBadge) {
        if (tightnessStr === 'TIGHT') {
          kpiTightBadge.className = 'pill-badge';
          kpiTightBadge.style.backgroundColor = '#fee2e2';
          kpiTightBadge.style.color = '#dc2626';
          kpiTightBadge.innerHTML = `<i class="fa-solid fa-fire"></i> Pasokan Ketat (Tight)`;
        } else if (tightnessStr === 'SURPLUS') {
          kpiTightBadge.className = 'pill-badge';
          kpiTightBadge.style.backgroundColor = '#eff6ff';
          kpiTightBadge.style.color = '#2563eb';
          kpiTightBadge.innerHTML = `<i class="fa-solid fa-water"></i> Pasokan Berlebih (Surplus)`;
        } else {
          kpiTightBadge.className = 'pill-badge';
          kpiTightBadge.style.backgroundColor = '#dcfce7';
          kpiTightBadge.style.color = '#15803d';
          kpiTightBadge.innerHTML = `<i class="fa-solid fa-scale-balanced"></i> Seimbang (Balanced)`;
        }
      }

      if (kpiStock) kpiStock.textContent = `${latest.stock_to_use_ratio ?? '-'}%`;
      if (kpiDays) kpiDays.textContent = `${latest.days_of_cover ?? '-'} Hari Cadangan (Lead: ${latest.lead_time_days ?? '-'} hr)`;

      // 2. Render Chart
      renderForecastingSupplyDemandChart(list, chartInstances, commodity);

      // 3. Render Table
      renderForecastingSupplyDemandTable(list);
    }

    function renderForecastingSupplyDemandChart(list, chartInstances, commodity = 'CPO') {
      const ctx = document.getElementById('forecastingSupplyDemandChart');
      if (!ctx || !Array.isArray(list)) return;

      if (chartInstances.forecastingSupplyDemand) {
        chartInstances.forecastingSupplyDemand.destroy();
      }

      const unit = forecastingState.activeCommodityUnit || 'ton';
      const labels = list.map(item => item.period_year_month);
      const supplyData = list.map(item => Number(item.total_supply || 0));
      const demandData = list.map(item => Number(item.total_demand || 0));
      const stockRatioData = list.map(item => Number(item.stock_to_use_ratio || 0));

      chartInstances.forecastingSupplyDemand = new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              type: 'line',
              label: 'Stock-to-Use Ratio (%)',
              data: stockRatioData,
              borderColor: '#10b981',
              backgroundColor: '#10b981',
              borderWidth: 2.5,
              pointRadius: 5,
              yAxisID: 'y1',
              tension: 0.2
            },
            {
              type: 'bar',
              label: 'Total Pasokan (Supply)',
              data: supplyData,
              backgroundColor: '#3b82f6',
              borderRadius: 6,
              yAxisID: 'y'
            },
            {
              type: 'bar',
              label: 'Total Permintaan (Demand)',
              data: demandData,
              backgroundColor: '#f59e0b',
              borderRadius: 6,
              yAxisID: 'y'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: {
            mode: 'index',
            intersect: false
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { font: { weight: '600', size: 11 }, color: '#64748b' }
            },
            y: {
              type: 'linear',
              display: true,
              position: 'left',
              grid: { color: '#f1f5f9' },
              ticks: {
                font: { size: 11 },
                color: '#64748b',
                callback: (v) => formatVolumeCompact(v)
              }
            },
            y1: {
              type: 'linear',
              display: true,
              position: 'right',
              grid: { drawOnChartArea: false },
              ticks: {
                font: { size: 11 },
                color: '#10b981',
                callback: (v) => `${v}%`
              }
            }
          },
          plugins: {
            legend: {
              position: 'top',
              labels: {
                boxWidth: 12,
                padding: 14,
                font: { size: 11, weight: '600' },
                color: '#334155'
              }
            },
            tooltip: {
              backgroundColor: '#0f172a',
              padding: 10,
              callbacks: {
                label: (ctx) => {
                  if (ctx.dataset.yAxisID === 'y1') {
                    return ` ${ctx.dataset.label}: ${ctx.parsed.y}%`;
                  }
                  return ` ${ctx.dataset.label}: ${formatVolumeCompact(ctx.parsed.y)} ${unit}`;
                }
              }
            }
          }
        }
      });
    }

    function renderForecastingSupplyDemandTable(list) {
      const tbody = document.getElementById('forecastingSupplyDemandTableBody');
      if (!tbody || !Array.isArray(list)) return;

      const unit = forecastingState.activeCommodityUnit || 'ton';
      tbody.innerHTML = '';
      list.forEach(item => {
        const tr = document.createElement('tr');
        const tightnessStr = (item.market_tightness || 'BALANCED').toUpperCase();
        let badgeClass = 'badge-status-optimal';
        if (tightnessStr === 'TIGHT') badgeClass = 'badge-status-critical';
        else if (tightnessStr === 'SURPLUS') badgeClass = 'badge-status-warning';

        tr.innerHTML = `
      <td><strong>${escapeHtml(item.period_year_month || '-')}</strong></td>
      <td style="color: #2563eb; font-weight: 700;">${formatVolumeCompact(Number(item.total_supply || 0))} ${unit}</td>
      <td>${formatVolumeCompact(Number(item.production_volume || 0))}</td>
      <td>${formatVolumeCompact(Number(item.import_volume || 0))}</td>
      <td style="color: #f59e0b; font-weight: 700;">${formatVolumeCompact(Number(item.total_demand || 0))} ${unit}</td>
      <td>${formatVolumeCompact(Number(item.consumption_volume || 0))}</td>
      <td>${formatVolumeCompact(Number(item.export_volume || 0))}</td>
      <td><strong>${item.stock_to_use_ratio || '-'}%</strong></td>
      <td>${item.days_of_cover || '-'} Hari</td>
      <td>${item.lead_time_days || '-'} Hari</td>
      <td>
        <span class="badge-status-market ${badgeClass}">
          ${tightnessStr}
        </span>
      </td>
    `;
        tbody.appendChild(tr);
      });
    }

    function formatRupiahCompact(value) {
      if (value === null || value === undefined || isNaN(value) || Number(value) === 0) return 'Rp 0';
      const num = Number(value);
      const abs = Math.abs(num);
      const sign = num < 0 ? '-' : '';
      if (abs >= 1e9) {
        return sign + 'Rp ' + (abs / 1e9).toFixed(2) + ' M';
      } else if (abs >= 1e6) {
        return sign + 'Rp ' + (abs / 1e6).toFixed(1) + ' Jt';
      }
      return formatRupiah(num);
    }

    function formatVolumeCompact(val) {
      if (!val || isNaN(val)) return '0';
      if (val >= 1e6) {
        return (val / 1e6).toFixed(2) + ' Jt';
      } else if (val >= 1e3) {
        return (val / 1e3).toFixed(1) + ' Rb';
      }
      return val.toLocaleString('id-ID');
    }

    function formatForecastMonthYear(dateStr) {
      if (!dateStr) return '-';
      const raw = String(dateStr).trim();
      const isoMatch = raw.match(/^(\d{4})-(\d{2})/);
      if (isoMatch) {
        const year = parseInt(isoMatch[1], 10);
        const monthIdx = parseInt(isoMatch[2], 10) - 1;
        const localDate = new Date(year, monthIdx, 1);
        return localDate.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
      }
      const d = new Date(raw);
      if (isNaN(d.getTime())) return raw.slice(0, 7);
      return d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
    }



