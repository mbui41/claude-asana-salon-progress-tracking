/**
 * Cloudflare Pages Advanced Worker
 *
 * Handles:
 *   - All /api/* routes (REST API)
 *   - Static asset serving via env.ASSETS
 *   - Scheduled cron event (daily report generation)
 *
 * KV bindings required (set in wrangler.toml / Pages dashboard):
 *   SALON_KV    — stores projects list and reports
 *
 * Secrets (set in Pages dashboard → Settings → Environment Variables):
 *   ASANA_PAT   — Asana Personal Access Token
 */

import {
  loadProjects,
  getActiveProjects,
  addProject,
  removeProject,
  updateProject,
} from '../src/projects.js';

import { generateReport, listReports, loadReport } from '../src/reporter.js';

// ─── Response helpers ─────────────────────────────────────────────────────────

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

function plainText(data, status = 200) {
  return new Response(data, {
    status,
    headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

// ─── Router ───────────────────────────────────────────────────────────────────

async function handleApi(request, env) {
  const url = new URL(request.url);
  const { pathname } = url;
  const method = request.method;

  // ── GET /api/health ──────────────────────────────────────────────────────
  if (pathname === '/api/health' && method === 'GET') {
    return json({
      status: 'ok',
      time: new Date().toISOString(),
      asanaConfigured: !!env.ASANA_PAT,
    });
  }

  // ── GET /api/projects ────────────────────────────────────────────────────
  if (pathname === '/api/projects' && method === 'GET') {
    const projects = await loadProjects(env);
    return json({ projects });
  }

  // ── POST /api/projects ───────────────────────────────────────────────────
  if (pathname === '/api/projects' && method === 'POST') {
    const body = await request.json();
    if (!body.url) return json({ error: 'url is required' }, 400);
    const project = await addProject(env, body);
    return json({ project }, 201);
  }

  // ── PATCH /api/projects/:id ──────────────────────────────────────────────
  const projectIdMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
  if (projectIdMatch) {
    const id = projectIdMatch[1];
    if (method === 'PATCH') {
      const body = await request.json();
      const project = await updateProject(env, id, body);
      return json({ project });
    }
    if (method === 'DELETE') {
      const removed = await removeProject(env, id);
      return json({ removed });
    }
  }

  // ── POST /api/projects/:id/report ────────────────────────────────────────
  const singleReportMatch = pathname.match(/^\/api\/projects\/([^/]+)\/report$/);
  if (singleReportMatch && method === 'POST') {
    const id = singleReportMatch[1];
    const projects = await loadProjects(env);
    const project = projects.find((p) => p.id === id);
    if (!project) return json({ error: 'Project not found' }, 404);
    const result = await generateReport([project], env);
    return json({ success: true, report: result.json });
  }

  // ── GET /api/reports ─────────────────────────────────────────────────────
  if (pathname === '/api/reports' && method === 'GET') {
    const reports = await listReports(env);
    return json({ reports });
  }

  // ── POST /api/reports/generate ───────────────────────────────────────────
  if (pathname === '/api/reports/generate' && method === 'POST') {
    const projects = await getActiveProjects(env);
    if (projects.length === 0) {
      return json({ error: 'No active projects to report on. Add projects first.' }, 400);
    }
    const result = await generateReport(projects, env);
    return json({
      success: true,
      analyzedCount: result.analyses.length,
      errors: result.errors || [],
      report: result.json,
    });
  }

  // ── GET /api/reports/:date ───────────────────────────────────────────────
  const reportJsonMatch = pathname.match(/^\/api\/reports\/(\d{4}-\d{2}-\d{2})$/);
  if (reportJsonMatch && method === 'GET') {
    const report = await loadReport(env, reportJsonMatch[1]);
    if (!report) return json({ error: 'Report not found' }, 404);
    return json(report.json);
  }

  // ── GET /api/reports/:date/text ──────────────────────────────────────────
  const reportTextMatch = pathname.match(/^\/api\/reports\/(\d{4}-\d{2}-\d{2})\/text$/);
  if (reportTextMatch && method === 'GET') {
    const report = await loadReport(env, reportTextMatch[1]);
    if (!report) return json({ error: 'Report not found' }, 404);
    return plainText(report.text);
  }

  return json({ error: 'Not found' }, 404);
}

// ─── Worker entry ─────────────────────────────────────────────────────────────

export default {
  /**
   * HTTP handler — routes API calls, serves static assets for everything else.
   */
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS });
    }

    // API routes
    if (pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env);
      } catch (err) {
        console.error('[Worker] API error:', err);
        return json({ error: err.message }, 500);
      }
    }

    // Static assets (public/ folder served by Pages)
    return env.ASSETS.fetch(request);
  },

  /**
   * Cron handler — runs daily at the time configured in wrangler.toml.
   */
  async scheduled(event, env, ctx) {
    console.log(`[Cron] Daily report triggered at ${new Date().toISOString()}`);
    const projects = await getActiveProjects(env);
    if (projects.length === 0) {
      console.log('[Cron] No active projects — skipping.');
      return;
    }
    try {
      const result = await generateReport(projects, env);
      console.log(`[Cron] Done. ${result.analyses.length} client(s) analyzed, ${result.errors.length} error(s).`);
    } catch (err) {
      console.error('[Cron] Report failed:', err.message);
    }
  },
};
