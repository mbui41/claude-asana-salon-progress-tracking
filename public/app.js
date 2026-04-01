/* ─── State ───────────────────────────────────────────────────────────────── */
let currentReport = null;

/* ─── API helpers ─────────────────────────────────────────────────────────── */
async function api(path, opts = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || res.statusText);
  }
  return res.json();
}

/* ─── Toast ───────────────────────────────────────────────────────────────── */
function toast(msg, type = 'info') {
  const c = document.getElementById('toastContainer');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  c.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

/* ─── Navigation ──────────────────────────────────────────────────────────── */
function setView(name) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
  document.getElementById(`view-${name}`).classList.add('active');
  document.querySelector(`.nav-item[data-view="${name}"]`).classList.add('active');
}

document.querySelectorAll('.nav-item').forEach((item) => {
  item.addEventListener('click', (e) => {
    e.preventDefault();
    const view = item.dataset.view;
    setView(view);
    if (view === 'dashboard') loadDashboard();
    if (view === 'projects') loadProjects();
    if (view === 'reports') loadReportsList();
  });
});

/* ─── Dashboard ───────────────────────────────────────────────────────────── */
async function loadDashboard() {
  const container = document.getElementById('dashboardContent');
  const subtitle = document.getElementById('dashboardSubtitle');

  // Try to load the most recent report
  try {
    const { reports } = await api('/reports');
    if (reports.length === 0) {
      subtitle.textContent = 'No reports yet — generate one to get started';
      container.innerHTML = `<div class="empty-state">No reports generated yet.<br>Add clients, then click <strong>Generate Report Now</strong>.</div>`;
      return;
    }

    const latest = reports[0];
    const report = await api(`/reports/${latest}`);
    subtitle.textContent = `Last report: ${formatDate(latest)} · ${report.clientCount} client(s)`;
    renderDashboard(report, container);
  } catch (err) {
    subtitle.textContent = 'Could not load report';
    container.innerHTML = `<div class="empty-state">Error: ${err.message}</div>`;
  }
}

function renderDashboard(report, container) {
  if (!report.clients || report.clients.length === 0) {
    container.innerHTML = `<div class="empty-state">No clients in this report.<br>Add clients and generate a report.</div>`;
    return;
  }

  const html = `<div class="clients-grid">${report.clients.map(renderClientCard).join('')}</div>`;
  container.innerHTML = html;
}

function trackingIcon(status) {
  if (!status || !status.found) return '⬜';
  if (status.completed) return '✅';
  if (status.anyCompleted) return '🔄';
  return '⏳';
}

function renderClientCard(client) {
  const { tracking, overallStatus, completionPct, completedTasks, totalTasks, overdueTasks } = client;
  const badgeClass = overallStatus === 'On Track' ? 'badge-green' :
                     overallStatus === 'Minor Delays' ? 'badge-yellow' : 'badge-red';

  const { softOpening, grandOpening } = tracking.opening;
  const softDateStr = softOpening && softOpening.date ? `Soft: ${formatDate(softOpening.date)}` : '';
  const grandDateStr = grandOpening && grandOpening.date ? `Grand: ${formatDate(grandOpening.date)}` : '';
  const openingStr = [softDateStr, grandDateStr].filter(Boolean).join(' · ') || 'Opening dates: TBD';

  const overdueHtml = overdueTasks && overdueTasks.length > 0
    ? `<div class="overdue-list">${overdueTasks.slice(0,3).map(t =>
        `<div class="overdue-item">⚠ ${t.name}</div>`).join('')}
       ${overdueTasks.length > 3 ? `<div class="overdue-item">+${overdueTasks.length - 3} more overdue</div>` : ''}
       </div>`
    : '';

  return `
  <div class="client-card">
    <div class="client-card-header">
      <span class="client-name">${escHtml(client.projectName)}</span>
      <span class="client-status-badge ${badgeClass}">${overallStatus}</span>
    </div>
    <div class="client-card-body">
      <div class="progress-bar-wrap">
        <div class="progress-bar-label">
          <span>Progress</span>
          <span>${completedTasks}/${totalTasks} tasks (${completionPct}%)</span>
        </div>
        <div class="progress-bar">
          <div class="progress-bar-fill" style="width:${completionPct}%"></div>
        </div>
      </div>
      <div class="tracking-grid">
        <div class="tracking-item"><span class="t-icon">${trackingIcon(tracking.textOwner)}</span> Text Owner</div>
        <div class="tracking-item"><span class="t-icon">${trackingIcon(tracking.website)}</span> Website</div>
        <div class="tracking-item"><span class="t-icon">${trackingIcon(tracking.socialMedia.facebook)}</span> Facebook</div>
        <div class="tracking-item"><span class="t-icon">${trackingIcon(tracking.socialMedia.instagram)}</span> Instagram</div>
        <div class="tracking-item"><span class="t-icon">${trackingIcon(tracking.socialMedia.googleBusiness)}</span> Google Biz</div>
        <div class="tracking-item"><span class="t-icon">${trackingIcon(tracking.socialMedia.yelp)}</span> Yelp</div>
        ${tracking.ads.signedUp
          ? `<div class="tracking-item"><span class="t-icon">${trackingIcon(tracking.ads)}</span> Ads</div>`
          : `<div class="tracking-item"><span class="t-icon">➖</span> No Ads</div>`}
        <div class="tracking-item"><span class="t-icon">${trackingIcon(tracking.opening.grandOpening)}</span> Grand Open</div>
      </div>
      ${overdueHtml}
    </div>
    <div class="client-card-footer">
      <span class="opening-dates">🏪 ${openingStr}</span>
      <a href="${escHtml(client.asanaUrl)}" target="_blank" rel="noopener" class="btn btn-outline" style="font-size:11px;padding:5px 10px;">View in Asana ↗</a>
    </div>
  </div>`;
}

document.getElementById('refreshDashboard').addEventListener('click', loadDashboard);

/* ─── Projects (Clients) management ──────────────────────────────────────── */
async function loadProjects() {
  const container = document.getElementById('projectsList');
  container.innerHTML = '<div class="loading">Loading...</div>';
  try {
    const { projects } = await api('/projects');
    if (projects.length === 0) {
      container.innerHTML = `<div class="empty-state">No clients yet. Click <strong>+ Add Client</strong> to get started.</div>`;
      return;
    }
    container.innerHTML = `<div class="project-list">${projects.map(renderProjectRow).join('')}</div>`;
    // Attach delete handlers
    container.querySelectorAll('[data-delete-id]').forEach((btn) => {
      btn.addEventListener('click', () => deleteProject(btn.dataset.deleteId, btn.dataset.deleteName));
    });
    // Attach report handlers
    container.querySelectorAll('[data-report-id]').forEach((btn) => {
      btn.addEventListener('click', () => runSingleReport(btn.dataset.reportId, btn.dataset.reportName));
    });
  } catch (err) {
    container.innerHTML = `<div class="empty-state">Error: ${err.message}</div>`;
  }
}

function renderProjectRow(p) {
  const added = new Date(p.addedAt).toLocaleDateString();
  return `
  <div class="project-row">
    <div class="project-row-info">
      <div class="project-row-name">${escHtml(p.name || '(Name will load from Asana)')}</div>
      <div class="project-row-url">${escHtml(p.url)}</div>
      ${p.notes ? `<div class="project-row-notes">${escHtml(p.notes)}</div>` : ''}
      <div style="font-size:11px;color:var(--gray-400);margin-top:4px;">Added ${added}</div>
    </div>
    <div class="project-row-actions">
      <button class="btn btn-outline" data-report-id="${p.id}" data-report-name="${escHtml(p.name || p.url)}" style="font-size:12px;">📊 Report</button>
      <button class="btn btn-danger" data-delete-id="${p.id}" data-delete-name="${escHtml(p.name || p.url)}" style="font-size:12px;">Remove</button>
    </div>
  </div>`;
}

async function deleteProject(id, name) {
  if (!confirm(`Remove "${name}" from tracking? (This won't delete the Asana project.)`)) return;
  try {
    await api(`/projects/${id}`, { method: 'DELETE' });
    toast(`Removed: ${name}`, 'success');
    loadProjects();
  } catch (err) {
    toast(`Error: ${err.message}`, 'error');
  }
}

async function runSingleReport(id, name) {
  toast(`Fetching report for ${name}...`);
  try {
    const result = await api(`/projects/${id}/report`, { method: 'POST' });
    toast(`Report for ${name} generated!`, 'success');
    // Refresh reports list and switch to reports view
    setView('reports');
    loadReportsList();
  } catch (err) {
    toast(`Error: ${err.message}`, 'error');
  }
}

/* ─── Add project form ────────────────────────────────────────────────────── */
document.getElementById('showAddProjectForm').addEventListener('click', () => {
  document.getElementById('addProjectCard').style.display = 'block';
});
document.getElementById('cancelAddProject').addEventListener('click', () => {
  document.getElementById('addProjectCard').style.display = 'none';
  clearAddForm();
});
document.getElementById('submitAddProject').addEventListener('click', async () => {
  const url = document.getElementById('projectUrl').value.trim();
  const name = document.getElementById('projectName').value.trim();
  const notes = document.getElementById('projectNotes').value.trim();
  if (!url) { toast('Please enter an Asana project URL', 'error'); return; }

  const btn = document.getElementById('submitAddProject');
  btn.disabled = true; btn.textContent = 'Adding...';
  try {
    await api('/projects', { method: 'POST', body: { url, name, notes } });
    toast('Client added!', 'success');
    document.getElementById('addProjectCard').style.display = 'none';
    clearAddForm();
    loadProjects();
  } catch (err) {
    toast(`Error: ${err.message}`, 'error');
  } finally {
    btn.disabled = false; btn.textContent = 'Add Client';
  }
});

function clearAddForm() {
  document.getElementById('projectUrl').value = '';
  document.getElementById('projectName').value = '';
  document.getElementById('projectNotes').value = '';
}

/* ─── Generate report (global) ────────────────────────────────────────────── */
document.getElementById('generateReportBtn').addEventListener('click', async () => {
  const btn = document.getElementById('generateReportBtn');
  btn.disabled = true;
  btn.textContent = '⏳ Generating...';
  toast('Fetching all Asana projects... this may take a moment.');

  try {
    const result = await api('/reports/generate', { method: 'POST' });
    const count = result.analyzedCount;
    const errs = result.errors ? result.errors.length : 0;
    toast(`Report ready! ${count} client(s) analyzed${errs > 0 ? `, ${errs} error(s)` : ''}.`, 'success');
    setView('dashboard');
    loadDashboard();
  } catch (err) {
    toast(`Error: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '⚡ Generate Report Now';
  }
});

/* ─── Reports list ────────────────────────────────────────────────────────── */
async function loadReportsList() {
  const list = document.getElementById('reportDateList');
  list.innerHTML = '<li class="loading">Loading...</li>';
  try {
    const { reports } = await api('/reports');
    if (reports.length === 0) {
      list.innerHTML = '<li style="color:var(--gray-400);font-size:13px;padding:8px 12px;">No reports yet</li>';
      return;
    }
    list.innerHTML = reports.map((date) =>
      `<li data-report-date="${date}">${formatDate(date)}</li>`
    ).join('');
    list.querySelectorAll('li[data-report-date]').forEach((li) => {
      li.addEventListener('click', () => {
        list.querySelectorAll('li').forEach((l) => l.classList.remove('selected'));
        li.classList.add('selected');
        loadReportDetail(li.dataset.reportDate);
      });
    });
    // Auto-select latest
    const first = list.querySelector('li[data-report-date]');
    if (first) first.click();
  } catch (err) {
    list.innerHTML = `<li style="color:var(--danger)">Error: ${err.message}</li>`;
  }
}

async function loadReportDetail(date) {
  const detail = document.getElementById('reportDetail');
  detail.innerHTML = '<div class="loading">Loading report...</div>';
  try {
    const res = await fetch(`/api/reports/${date}/text`);
    const text = await res.text();
    detail.innerHTML = `<div class="report-text">${escHtml(text)}</div>`;
  } catch (err) {
    detail.innerHTML = `<div class="report-placeholder">Error loading report: ${err.message}</div>`;
  }
}

/* ─── Utilities ───────────────────────────────────────────────────────────── */
function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00' : ''));
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function escHtml(str) {
  return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

/* ─── Init ────────────────────────────────────────────────────────────────── */
(async () => {
  // Check if Asana is configured
  try {
    const health = await api('/health');
    if (!health.asanaConfigured) {
      document.getElementById('dashboardSubtitle').textContent =
        '⚠ ASANA_PAT not set — add it to your .env file';
    }
  } catch {}
  loadDashboard();
})();
