const axios = require('axios');

const BASE_URL = 'https://app.asana.com/api/1.0';

function getClient() {
  const pat = process.env.ASANA_PAT;
  if (!pat) throw new Error('ASANA_PAT is not set in environment variables');
  return axios.create({
    baseURL: BASE_URL,
    headers: {
      Authorization: `Bearer ${pat}`,
      'Content-Type': 'application/json',
    },
  });
}

/**
 * Extract project GID from an Asana project URL.
 * Supports formats like:
 *   https://app.asana.com/0/1234567890/list
 *   https://app.asana.com/0/1234567890/board
 */
function extractProjectGid(url) {
  const match = url.match(/app\.asana\.com\/0\/(\d+)/);
  if (!match) throw new Error(`Could not parse project GID from URL: ${url}`);
  return match[1];
}

/**
 * Fetch project details (name, etc.)
 */
async function getProject(projectGid) {
  const client = getClient();
  const res = await client.get(`/projects/${projectGid}`, {
    params: { opt_fields: 'gid,name,notes,color,created_at,modified_at,due_on,public,workspace' },
  });
  return res.data.data;
}

/**
 * Fetch all tasks in a project (top-level only, with key fields).
 */
async function getProjectTasks(projectGid) {
  const client = getClient();
  const tasks = [];
  let offset = null;

  do {
    const params = {
      project: projectGid,
      opt_fields:
        'gid,name,completed,completed_at,due_on,due_at,notes,assignee.name,assignee.email,tags.name,memberships.section.name,custom_fields,subtasks.gid,subtasks.name,subtasks.completed,subtasks.due_on,subtasks.notes',
      limit: 100,
    };
    if (offset) params.offset = offset;

    const res = await client.get('/tasks', { params });
    tasks.push(...res.data.data);
    offset = res.data.next_page ? res.data.next_page.offset : null;
  } while (offset);

  return tasks;
}

/**
 * Fetch all subtasks for a task.
 */
async function getSubtasks(taskGid) {
  const client = getClient();
  const res = await client.get(`/tasks/${taskGid}/subtasks`, {
    params: {
      opt_fields: 'gid,name,completed,completed_at,due_on,due_at,notes,assignee.name',
    },
  });
  return res.data.data;
}

/**
 * Fetch project sections (columns in board view)
 */
async function getProjectSections(projectGid) {
  const client = getClient();
  const res = await client.get(`/projects/${projectGid}/sections`, {
    params: { opt_fields: 'gid,name' },
  });
  return res.data.data;
}

/**
 * Get all tasks with their full subtask trees for a project.
 */
async function getFullProjectData(projectUrl) {
  const gid = extractProjectGid(projectUrl);

  const [project, tasks, sections] = await Promise.all([
    getProject(gid),
    getProjectTasks(gid),
    getProjectSections(gid),
  ]);

  // Fetch subtasks for each task that has them
  const tasksWithSubtasks = await Promise.all(
    tasks.map(async (task) => {
      if (task.subtasks && task.subtasks.length > 0) {
        try {
          const subtasks = await getSubtasks(task.gid);
          return { ...task, subtasks };
        } catch {
          return task;
        }
      }
      return task;
    })
  );

  return { project, tasks: tasksWithSubtasks, sections, projectGid: gid };
}

module.exports = { extractProjectGid, getProject, getProjectTasks, getSubtasks, getProjectSections, getFullProjectData };
