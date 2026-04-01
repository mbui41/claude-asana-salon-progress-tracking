require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const { addProject, removeProject, updateProject, loadProjects, getActiveProjects } = require('./src/projects');
const { generateReport, listReports, loadReport } = require('./src/reporter');
const { startScheduler } = require('./src/scheduler');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Projects API ─────────────────────────────────────────────────────────────

// GET all projects
app.get('/api/projects', (req, res) => {
  try {
    res.json({ projects: loadProjects() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST add a project
app.post('/api/projects', (req, res) => {
  try {
    const { url, name, notes } = req.body;
    if (!url) return res.status(400).json({ error: 'url is required' });
    const project = addProject({ url, name, notes });
    res.status(201).json({ project });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH update a project (name, notes, active)
app.patch('/api/projects/:id', (req, res) => {
  try {
    const project = updateProject(req.params.id, req.body);
    res.json({ project });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// DELETE remove a project
app.delete('/api/projects/:id', (req, res) => {
  try {
    const removed = removeProject(req.params.id);
    res.json({ removed });
  } catch (err) {
    res.status(404).json({ error: err.message });
  }
});

// ─── Reports API ──────────────────────────────────────────────────────────────

// GET list of all saved report dates
app.get('/api/reports', (req, res) => {
  try {
    const dates = listReports();
    res.json({ reports: dates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET a specific report by date (YYYY-MM-DD)
app.get('/api/reports/:date', (req, res) => {
  try {
    const report = loadReport(req.params.date);
    if (!report) return res.status(404).json({ error: 'Report not found' });
    res.json(report.json);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET plain-text version of a report
app.get('/api/reports/:date/text', (req, res) => {
  try {
    const report = loadReport(req.params.date);
    if (!report) return res.status(404).json({ error: 'Report not found' });
    res.set('Content-Type', 'text/plain');
    res.send(report.text);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST generate a report now (on-demand)
app.post('/api/reports/generate', async (req, res) => {
  try {
    const projects = getActiveProjects();
    if (projects.length === 0) {
      return res.status(400).json({ error: 'No active projects to report on. Add projects first.' });
    }

    // Start generation async — respond with a progress marker quickly
    res.setHeader('Content-Type', 'application/json');

    const result = await generateReport(projects);
    res.json({
      success: true,
      analyzedCount: result.analyses.length,
      errors: result.errors || [],
      report: result.json,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST generate report for a single project (preview / test)
app.post('/api/projects/:id/report', async (req, res) => {
  try {
    const projects = loadProjects();
    const project = projects.find((p) => p.id === req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { generateReport } = require('./src/reporter');
    const result = await generateReport([project]);
    res.json({ success: true, report: result.json });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Health check ─────────────────────────────────────────────────────────────

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    time: new Date().toISOString(),
    reportTime: process.env.REPORT_TIME || '08:00',
    timezone: process.env.TIMEZONE || 'America/Los_Angeles',
    asanaConfigured: !!process.env.ASANA_PAT,
  });
});

// ─── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n🏪 Salon Progress Tracker running at http://localhost:${PORT}`);
  console.log(`   Asana PAT: ${process.env.ASANA_PAT ? '✅ Set' : '❌ Missing — set ASANA_PAT in .env'}`);

  if (process.env.ASANA_PAT) {
    startScheduler();
  } else {
    console.warn('[Server] Daily scheduler not started — ASANA_PAT is missing.');
  }
});

module.exports = app;
