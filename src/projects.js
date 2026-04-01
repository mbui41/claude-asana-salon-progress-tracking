/**
 * Manages the persisted list of tracked Asana projects.
 */
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data', 'projects.json');

function ensureDataDir() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function loadProjects() {
  ensureDataDir();
  if (!fs.existsSync(DATA_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveProjects(projects) {
  ensureDataDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(projects, null, 2));
}

function addProject({ url, name, notes }) {
  const projects = loadProjects();

  // Validate URL format
  if (!url || !url.includes('app.asana.com')) {
    throw new Error('Invalid Asana URL. Must be an app.asana.com project link.');
  }

  // Deduplicate by URL
  if (projects.some((p) => p.url === url)) {
    throw new Error('This project is already being tracked.');
  }

  const project = {
    id: Date.now().toString(),
    url: url.trim(),
    name: name ? name.trim() : '',
    notes: notes ? notes.trim() : '',
    addedAt: new Date().toISOString(),
    active: true,
  };

  projects.push(project);
  saveProjects(projects);
  return project;
}

function removeProject(id) {
  const projects = loadProjects();
  const idx = projects.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error('Project not found.');
  const removed = projects.splice(idx, 1)[0];
  saveProjects(projects);
  return removed;
}

function updateProject(id, updates) {
  const projects = loadProjects();
  const idx = projects.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error('Project not found.');
  projects[idx] = { ...projects[idx], ...updates, updatedAt: new Date().toISOString() };
  saveProjects(projects);
  return projects[idx];
}

function getActiveProjects() {
  return loadProjects().filter((p) => p.active !== false);
}

module.exports = { loadProjects, saveProjects, addProject, removeProject, updateProject, getActiveProjects };
