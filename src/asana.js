/**
 * Asana API client — uses native fetch (Workers compatible, no axios).
 * PAT is passed explicitly so it comes from env.ASANA_PAT.
 */

const BASE_URL = 'https://app.asana.com/api/1.0';

async function asanaGet(path, pat, params = {}) {
  const url = new URL(`${BASE_URL}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${pat}` },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Asana API ${res.status} on ${path}: ${body}`);
  }

  return res.json();
}

export function extractProjectGid(url) {
  const match = url.match(/app\.asana\.com\/0\/(\d+)/);
  if (!match) throw new Error(`Could not parse project GID from URL: ${url}`);
  return match[1];
}

export async function getProject(projectGid, pat) {
  const data = await asanaGet(`/projects/${projectGid}`, pat, {
    opt_fields: 'gid,name,notes,color,created_at,modified_at,due_on',
  });
  return data.data;
}

export async function getProjectTasks(projectGid, pat) {
  const tasks = [];
  let offset = null;

  do {
    const params = {
      project: projectGid,
      opt_fields: [
        'gid,name,completed,completed_at,due_on,due_at,notes',
        'assignee.name,memberships.section.name',
        'subtasks.gid,subtasks.name,subtasks.completed,subtasks.due_on,subtasks.notes',
      ].join(','),
      limit: 100,
    };
    if (offset) params.offset = offset;

    const data = await asanaGet('/tasks', pat, params);
    tasks.push(...data.data);
    offset = data.next_page ? data.next_page.offset : null;
  } while (offset);

  return tasks;
}

export async function getSubtasks(taskGid, pat) {
  const data = await asanaGet(`/tasks/${taskGid}/subtasks`, pat, {
    opt_fields: 'gid,name,completed,completed_at,due_on,due_at,notes,assignee.name',
  });
  return data.data;
}

export async function getProjectSections(projectGid, pat) {
  const data = await asanaGet(`/projects/${projectGid}/sections`, pat, {
    opt_fields: 'gid,name',
  });
  return data.data;
}

export async function getFullProjectData(projectUrl, pat) {
  const gid = extractProjectGid(projectUrl);

  const [project, tasks, sections] = await Promise.all([
    getProject(gid, pat),
    getProjectTasks(gid, pat),
    getProjectSections(gid, pat),
  ]);

  // Fetch full subtask list for tasks that have any
  const tasksWithSubtasks = await Promise.all(
    tasks.map(async (task) => {
      if (task.subtasks && task.subtasks.length > 0) {
        try {
          const subtasks = await getSubtasks(task.gid, pat);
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
