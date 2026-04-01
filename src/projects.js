/**
 * Project store backed by Cloudflare KV.
 * All functions receive `env` (the Worker env binding) as the first argument.
 */

const KV_KEY = 'projects';

export async function loadProjects(env) {
  const data = await env.SALON_KV.get(KV_KEY);
  return data ? JSON.parse(data) : [];
}

export async function saveProjects(env, projects) {
  await env.SALON_KV.put(KV_KEY, JSON.stringify(projects));
}

export async function addProject(env, { url, name, notes }) {
  if (!url || !url.includes('app.asana.com')) {
    throw new Error('Invalid Asana URL. Must be an app.asana.com project link.');
  }

  const projects = await loadProjects(env);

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
  await saveProjects(env, projects);
  return project;
}

export async function removeProject(env, id) {
  const projects = await loadProjects(env);
  const idx = projects.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error('Project not found.');
  const [removed] = projects.splice(idx, 1);
  await saveProjects(env, projects);
  return removed;
}

export async function updateProject(env, id, updates) {
  const projects = await loadProjects(env);
  const idx = projects.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error('Project not found.');
  projects[idx] = { ...projects[idx], ...updates, updatedAt: new Date().toISOString() };
  await saveProjects(env, projects);
  return projects[idx];
}

export async function getActiveProjects(env) {
  const projects = await loadProjects(env);
  return projects.filter((p) => p.active !== false);
}
