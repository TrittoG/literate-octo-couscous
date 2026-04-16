// ===== CATEGORIES =====
const CATS = [
  { id: 'comida',       label: 'Comida',       emoji: '🍔', color: '#F59E0B' },
  { id: 'transporte',   label: 'Transporte',   emoji: '🚗', color: '#3B82F6' },
  { id: 'entrete',      label: 'Entrete.',     emoji: '🎉', color: '#EC4899' },
  { id: 'salud',        label: 'Salud',        emoji: '🏥', color: '#10B981' },
  { id: 'hogar',        label: 'Hogar',        emoji: '🏠', color: '#8B5CF6' },
  { id: 'ropa',         label: 'Ropa',         emoji: '👔', color: '#F97316' },
  { id: 'servicios',    label: 'Servicios',    emoji: '💡', color: '#06B6D4' },
  { id: 'educacion',    label: 'Educación',    emoji: '📚', color: '#6366F1' },
  { id: 'otros',        label: 'Otros',        emoji: '❓', color: '#9CA3AF' },
];

// ===== STATE =====
const S = {
  token:    (localStorage.getItem('gastro_token')    || '').trim(),
  owner:    localStorage.getItem('gastro_owner')    || '',
  repo:     localStorage.getItem('gastro_repo')     || '',
  currency: localStorage.getItem('gastro_currency') || '$',
  budget:   parseFloat(localStorage.getItem('gastro_budget')) || 0,
  expenses: [],
  view:     'dashboard',
  month:    new Date().toISOString().slice(0, 7),  // YYYY-MM
  filter:   'all',
  selCat:   'comida',
};

let chartInst = null;

// ===== GITHUB API =====
async function api(method, path, body = null) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${S.token}`,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : null,
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(`[${res.status}] ${e.message || res.statusText}`);
  }
  return res.status === 204 ? null : res.json();
}

async function fetchExpenses() {
  // Paginate: grab up to 3 pages of 100 (300 issues = enough for years of use)
  let all = [];
  for (let page = 1; page <= 3; page++) {
    const issues = await api('GET',
      `/repos/${S.owner}/${S.repo}/issues?labels=gasto&state=open&per_page=100&page=${page}`
    );
    all = all.concat(issues);
    if (issues.length < 100) break;
  }

  S.expenses = all.map(issue => {
    let d = {};
    try { d = JSON.parse(issue.body); } catch {}
    const catLabel = issue.labels.find(l => l.name.startsWith('cat:'));
    return {
      id:       issue.number,
      title:    issue.title,
      amount:   parseFloat(d.amount) || 0,
      date:     d.date || issue.created_at.slice(0, 10),
      category: catLabel ? catLabel.name.replace('cat:', '') : 'otros',
      notes:    d.notes || '',
    };
  }).sort((a, b) => new Date(b.date) - new Date(a.date));
}

async function saveExpense(title, amount, category, date, notes) {
  // Create issue first (without labels to isolate failures)
  const issue = await api('POST', `/repos/${S.owner}/${S.repo}/issues`, {
    title,
    body: JSON.stringify({ amount, date, notes }),
  });
  // Apply labels separately so a label error doesn't kill the whole save
  await api('POST', `/repos/${S.owner}/${S.repo}/issues/${issue.number}/labels`, {
    labels: ['gasto', `cat:${category}`],
  }).catch(err => console.warn('Labels no aplicados:', err.message));
}

async function closeExpense(number) {
  await api('PATCH', `/repos/${S.owner}/${S.repo}/issues/${number}`, { state: 'closed' });
  S.expenses = S.expenses.filter(e => e.id !== number);
}

async function ensureLabels() {
  const existing = await api('GET', `/repos/${S.owner}/${S.repo}/labels?per_page=100`);
  const names = existing.map(l => l.name);

  const needed = [
    { name: 'gasto', color: '7C3AED', description: 'Gasto registrado' },
    ...CATS.map(c => ({ name: `cat:${c.id}`, color: c.color.replace('#', ''), description: c.label })),
  ];

  for (const label of needed) {
    if (!names.includes(label.name)) {
      await api('POST', `/repos/${S.owner}/${S.repo}/labels`, label).catch(() => {});
    }
  }
}

// ===== HELPERS =====
function monthExpenses() {
  return S.expenses.filter(e => e.date.startsWith(S.month));
}

function fmt(n) {
  return `${S.currency}${n.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function fmtDate(str) {
  const [, m, d] = str.split('-');
  const names = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
  return `${parseInt(d)} ${names[parseInt(m) - 1]}`;
}

function monthName(ym) {
  const [y, m] = ym.split('-');
  const names = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
                 'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  return `${names[parseInt(m) - 1]} ${y}`;
}

function cat(id) {
  return CATS.find(c => c.id === id) || CATS.at(-1);
}

function loading(on) {
  document.getElementById('loading-overlay').classList.toggle('hidden', !on);
}

function toast(msg, type = '') {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

// ===== RENDER =====
function render() {
  document.getElementById('current-month-label').textContent = monthName(S.month);
  ({ dashboard: renderDashboard, add: renderAdd, history: renderHistory, settings: renderSettings }[S.view] || renderDashboard)();
}

// --- DASHBOARD ---
function renderDashboard() {
  const exps  = monthExpenses();
  const total = exps.reduce((s, e) => s + e.amount, 0);

  // aggregate by category
  const bycat = {};
  for (const e of exps) bycat[e.category] = (bycat[e.category] || 0) + e.amount;
  const catData = Object.entries(bycat)
    .map(([id, amount]) => ({ ...cat(id), amount }))
    .sort((a, b) => b.amount - a.amount);

  const budgetHtml = S.budget > 0 ? (() => {
    const pct = Math.min(100, (total / S.budget) * 100).toFixed(1);
    const remaining = Math.max(0, S.budget - total);
    return `
      <div class="budget-bar-wrap">
        <div class="budget-bar"><div class="budget-fill" style="width:${pct}%"></div></div>
        <div class="budget-text">Presupuesto: ${fmt(S.budget)} — ${fmt(remaining)} restante</div>
      </div>`;
  })() : '';

  const legendHtml = catData.map(c =>
    `<div class="legend-item">
       <div class="legend-dot" style="background:${c.color}"></div>
       <span class="legend-label">${c.emoji} ${c.label}</span>
       <span class="legend-amount">${fmt(c.amount)}</span>
     </div>`
  ).join('');

  const recentHtml = exps.length
    ? exps.slice(0, 5).map(expHtml).join('')
    : `<div class="empty-state">
         <div class="ei">🎉</div>
         <h3>Sin gastos este mes</h3>
         <p>Tocá "Agregar" para registrar el primero</p>
       </div>`;

  document.getElementById('content').innerHTML = `
    <div class="total-card">
      <div class="total-label">Total ${monthName(S.month)}</div>
      <div class="total-amount">${fmt(total)}</div>
      <div class="total-count">${exps.length} gasto${exps.length !== 1 ? 's' : ''}</div>
      ${budgetHtml}
    </div>

    ${catData.length ? `
    <div class="chart-card">
      <h3>Por categoría</h3>
      <div class="chart-wrapper"><canvas id="cat-chart"></canvas></div>
      <div class="cat-legend">${legendHtml}</div>
    </div>` : ''}

    <div class="section-title">Últimos gastos</div>
    ${recentHtml}
  `;

  if (catData.length) {
    requestAnimationFrame(() => {
      const ctx = document.getElementById('cat-chart');
      if (!ctx) return;
      chartInst?.destroy();
      chartInst = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: catData.map(c => c.label),
          datasets: [{
            data: catData.map(c => c.amount),
            backgroundColor: catData.map(c => c.color),
            borderWidth: 2,
            borderColor: '#fff',
          }],
        },
        options: {
          cutout: '65%',
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: ctx => ` ${fmt(ctx.raw)}` } },
          },
          responsive: true,
          maintainAspectRatio: true,
        },
      });
    });
  }
}

// --- ADD ---
function renderAdd() {
  const today = new Date().toISOString().slice(0, 10);

  document.getElementById('content').innerHTML = `
    <div class="add-form">
      <div class="form-group">
        <label>Monto</label>
        <div class="amount-wrap">
          <span class="currency-sym">${S.currency}</span>
          <input type="number" id="add-amount" placeholder="0" min="0" step="0.01"
                 inputmode="decimal" autocomplete="off">
        </div>
      </div>

      <div class="form-group">
        <label>Descripción</label>
        <input type="text" id="add-title" placeholder="¿En qué gastaste?">
      </div>

      <div class="form-group">
        <label>Categoría</label>
        <div class="cat-picker">
          ${CATS.map(c => `
            <button type="button" class="cat-opt ${c.id === S.selCat ? 'selected' : ''}"
                    data-cat="${c.id}">
              <span class="cat-em">${c.emoji}</span>${c.label}
            </button>`).join('')}
        </div>
      </div>

      <div class="form-group">
        <label>Fecha</label>
        <input type="date" id="add-date" value="${today}">
      </div>

      <div class="form-group">
        <label>Notas (opcional)</label>
        <input type="text" id="add-notes" placeholder="Detalles adicionales...">
      </div>

      <button class="btn btn-primary btn-full" id="add-btn">Guardar gasto</button>
    </div>
  `;

  document.getElementById('add-amount').focus();

  // Category selection
  document.querySelectorAll('.cat-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      S.selCat = btn.dataset.cat;
      document.querySelectorAll('.cat-opt').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });

  document.getElementById('add-btn').addEventListener('click', handleAdd);
}

// --- HISTORY ---
function renderHistory() {
  const exps = monthExpenses();
  const filtered = S.filter === 'all' ? exps : exps.filter(e => e.category === S.filter);

  const usedCats = CATS.filter(c => exps.some(e => e.category === c.id));
  const chips = [{ id: 'all', label: 'Todos', emoji: '' }, ...usedCats]
    .map(c => `<button class="chip ${S.filter === c.id ? 'active' : ''}" data-f="${c.id}">
                 ${c.emoji ? c.emoji + ' ' : ''}${c.label}
               </button>`)
    .join('');

  const listHtml = filtered.length
    ? filtered.map(expHtml).join('')
    : `<div class="empty-state">
         <div class="ei">🔍</div>
         <h3>Sin resultados</h3>
         <p>No hay gastos en esta categoría</p>
       </div>`;

  document.getElementById('content').innerHTML = `
    <div class="filter-bar">${chips}</div>
    ${listHtml}
  `;

  document.querySelectorAll('.chip').forEach(c => {
    c.addEventListener('click', () => { S.filter = c.dataset.f; renderHistory(); });
  });
}

// --- SETTINGS ---
function renderSettings() {
  document.getElementById('content').innerHTML = `
    <div class="settings-block">
      <div class="settings-head">Preferencias</div>
      <div class="settings-row">
        <span class="settings-row-label">Moneda</span>
        <input type="text" value="${S.currency}" maxlength="5" id="set-currency">
      </div>
      <div class="settings-row">
        <span class="settings-row-label">Presupuesto mensual</span>
        <input type="number" value="${S.budget || ''}" placeholder="Sin límite" min="0" id="set-budget">
      </div>
    </div>

    <div class="settings-block">
      <div class="settings-head">Repositorio</div>
      <div class="settings-row">
        <span class="settings-row-label">Usuario</span>
        <span class="settings-row-value">${S.owner}</span>
      </div>
      <div class="settings-row">
        <span class="settings-row-label">Repo</span>
        <span class="settings-row-value">${S.repo}</span>
      </div>
      <div class="settings-row">
        <span class="settings-row-label">Token</span>
        <span class="settings-row-value">••••••••</span>
      </div>
    </div>

    <button class="btn btn-ghost btn-full" id="logout-btn" style="margin-top:8px">
      Cerrar sesión
    </button>
  `;

  document.getElementById('set-currency').addEventListener('change', e => {
    S.currency = e.target.value.trim() || '$';
    localStorage.setItem('gastro_currency', S.currency);
  });
  document.getElementById('set-budget').addEventListener('change', e => {
    S.budget = parseFloat(e.target.value) || 0;
    localStorage.setItem('gastro_budget', S.budget);
  });
  document.getElementById('logout-btn').addEventListener('click', handleLogout);
}

// ===== EXPENSE ITEM HTML =====
function expHtml(e) {
  const c = cat(e.category);
  return `
    <div class="expense-item">
      <div class="exp-icon" style="background:${c.color}22">${c.emoji}</div>
      <div class="exp-info">
        <div class="exp-title">${e.title}</div>
        <div class="exp-date">${fmtDate(e.date)}${e.notes ? ' · ' + e.notes : ''}</div>
      </div>
      <div class="exp-amount">${fmt(e.amount)}</div>
      <button class="exp-del" data-id="${e.id}" title="Eliminar">✕</button>
    </div>`;
}

// ===== HANDLERS =====
async function handleAdd() {
  const amount = parseFloat(document.getElementById('add-amount').value);
  const title  = document.getElementById('add-title').value.trim();
  const date   = document.getElementById('add-date').value;
  const notes  = document.getElementById('add-notes').value.trim();

  if (!amount || amount <= 0) { toast('Ingresá un monto válido', 'error'); return; }
  if (!title)                  { toast('Ingresá una descripción',  'error'); return; }

  const btn = document.getElementById('add-btn');
  btn.disabled = true;
  btn.textContent = 'Guardando...';

  try {
    loading(true);
    await saveExpense(title, amount, S.selCat, date, notes);
    await fetchExpenses();
    toast('Gasto guardado ✓', 'success');
    switchView('dashboard');
  } catch (err) {
    toast('Error: ' + err.message, 'error');
    btn.disabled = false;
    btn.textContent = 'Guardar gasto';
  } finally {
    loading(false);
  }
}

async function handleDelete(id) {
  if (!confirm('¿Eliminar este gasto?')) return;
  try {
    loading(true);
    await closeExpense(id);
    render();
    toast('Gasto eliminado');
  } catch {
    toast('Error al eliminar', 'error');
  } finally {
    loading(false);
  }
}

function handleLogout() {
  if (!confirm('¿Cerrar sesión? Se borrarán los datos locales guardados en este navegador.')) return;
  localStorage.clear();
  location.reload();
}

// ===== NAVIGATION =====
function switchView(view) {
  S.view = view;
  S.filter = 'all';
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  render();
}

function changeMonth(delta) {
  const [y, m] = S.month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  S.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  S.filter = 'all';
  render();
}

// ===== SETUP =====
async function handleSetup() {
  const token    = document.getElementById('setup-token').value.trim();
  const owner    = document.getElementById('setup-owner').value.trim();
  const repo     = document.getElementById('setup-repo').value.trim();
  const currency = document.getElementById('setup-currency').value.trim() || '$';

  const errEl = document.getElementById('setup-error');
  errEl.classList.add('hidden');

  if (!token || !owner || !repo) {
    errEl.textContent = 'Completá todos los campos.';
    errEl.classList.remove('hidden');
    return;
  }

  const btn = document.getElementById('setup-submit');
  btn.disabled = true;
  btn.textContent = 'Verificando...';
  S.token = token; S.owner = owner; S.repo = repo; S.currency = currency;

  try {
    loading(true);
    await api('GET', `/repos/${owner}/${repo}`);         // verify access
    btn.textContent = 'Creando etiquetas...';
    await ensureLabels();                                // init labels
    localStorage.setItem('gastro_token',    token);
    localStorage.setItem('gastro_owner',    owner);
    localStorage.setItem('gastro_repo',     repo);
    localStorage.setItem('gastro_currency', currency);
    await bootApp();
  } catch (err) {
    errEl.textContent = 'Error: ' + err.message;
    errEl.classList.remove('hidden');
    btn.disabled = false;
    btn.textContent = 'Comenzar';
  } finally {
    loading(false);
  }
}

// ===== BOOT =====
async function bootApp() {
  document.getElementById('setup-screen').classList.add('hidden');
  document.getElementById('main-app').classList.remove('hidden');

  loading(true);
  try {
    await fetchExpenses();
  } catch {
    toast('Error al cargar los gastos', 'error');
  } finally {
    loading(false);
  }
  render();
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', async () => {
  // Nav buttons
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Month navigation
  document.getElementById('prev-month').addEventListener('click', () => changeMonth(-1));
  document.getElementById('next-month').addEventListener('click', () => changeMonth(1));

  // Delete (delegated — content re-renders so must be on a stable parent)
  document.getElementById('content').addEventListener('click', e => {
    const btn = e.target.closest('.exp-del');
    if (btn) handleDelete(Number(btn.dataset.id));
  });

  // Setup form
  document.getElementById('setup-submit').addEventListener('click', handleSetup);

  if (S.token && S.owner && S.repo) {
    await bootApp();
  } else {
    // Pre-fill known defaults
    document.getElementById('setup-owner').value    = 'TrittoG';
    document.getElementById('setup-repo').value     = 'literate-octo-couscous';
    document.getElementById('setup-currency').value = '$';
    document.getElementById('setup-screen').classList.remove('hidden');
  }
});
