/**
 * Tracker logic — analyses Asana tasks and determines progress
 * across 5 key areas for each salon client.
 */

// ─── Keyword banks ────────────────────────────────────────────────────────────

const KEYWORDS = {
  textOwner: [
    'text owner', 'text business owner', 'text client', 'text the owner',
    'intro text', 'introduction text', 'reach out', 'outreach', 'initial text',
    'contact owner', 'send info', 'gather info', 'collect info',
    'text them', 'text the client', 'first text', 'onboarding text',
  ],
  website: [
    'website', 'web design', 'web development', 'build site', 'create site',
    'site design', 'landing page', 'web page', 'domain', 'hosting',
    'go live', 'launch site', 'publish site', 'website live',
  ],
  facebook: [
    'facebook page', 'fb page', 'facebook business', 'facebook account',
    'fb account', 'facebook access', 'fb access', 'facebook',
  ],
  instagram: [
    'instagram', 'instagram account', 'ig account', 'ig page',
    'instagram access', 'ig access', 'instagram business',
  ],
  googleBusiness: [
    'google business', 'google my business', 'gmb', 'google profile',
    'google business profile', 'gbp', 'google listing',
  ],
  yelp: [
    'yelp', 'yelp page', 'yelp listing', 'yelp account', 'yelp profile',
  ],
  ads: [
    'ads', 'advertising', 'ad campaign', 'facebook ads', 'meta ads',
    'google ads', 'paid ads', 'run ads', 'paid advertising',
    'ad account', 'ads manager', 'boosted post',
  ],
  softOpening: [
    'soft open', 'soft launch', 'soft opening', 'preview opening',
    'pre-opening', 'friends and family', 'friends & family',
  ],
  grandOpening: [
    'grand open', 'grand opening', 'grand launch', 'official opening',
    'official open', 'opening day', 'open for business',
  ],
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normalize(str) {
  return (str || '').toLowerCase();
}

function matchesAny(text, keywords) {
  const n = normalize(text);
  return keywords.some((kw) => n.includes(kw));
}

function taskMatchesAny(task, keywords) {
  return (
    matchesAny(task.name, keywords) ||
    matchesAny(task.notes, keywords)
  );
}

/**
 * Try to extract a date string from task name or notes.
 * Returns ISO date string or null.
 */
function extractDate(task) {
  if (task.due_on) return task.due_on;
  if (task.due_at) return task.due_at.split('T')[0];

  // Try to find date patterns in notes
  const text = `${task.name} ${task.notes || ''}`;
  const patterns = [
    /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/,  // MM/DD/YYYY or MM-DD-YYYY
    /(\w+ \d{1,2},?\s*\d{4})/,                   // January 15, 2025
    /(\d{4}[\/\-]\d{2}[\/\-]\d{2})/,             // YYYY-MM-DD
  ];
  for (const pat of patterns) {
    const m = text.match(pat);
    if (m) {
      const parsed = new Date(m[0]);
      if (!isNaN(parsed)) return parsed.toISOString().split('T')[0];
    }
  }
  return null;
}

function findMatchingTasks(tasks, keywords) {
  const results = [];
  for (const task of tasks) {
    if (taskMatchesAny(task, keywords)) {
      results.push(task);
    }
    // Also check subtasks
    if (task.subtasks) {
      for (const sub of task.subtasks) {
        if (taskMatchesAny(sub, keywords)) {
          results.push({ ...sub, _parentTask: task.name });
        }
      }
    }
  }
  return results;
}

function getTaskStatus(matchedTasks) {
  if (matchedTasks.length === 0) return { found: false, completed: false, tasks: [] };
  const completed = matchedTasks.every((t) => t.completed);
  const anyCompleted = matchedTasks.some((t) => t.completed);
  return {
    found: true,
    completed,
    anyCompleted,
    tasks: matchedTasks.map((t) => ({
      name: t.name,
      completed: t.completed,
      completedAt: t.completed_at || null,
      dueOn: t.due_on || null,
      parent: t._parentTask || null,
    })),
  };
}

// ─── Main tracker ─────────────────────────────────────────────────────────────

/**
 * Analyse all tasks in a project and return a structured progress object.
 */
function analyzeProject({ project, tasks, sections }) {
  const allTasks = tasks; // flat list + subtasks already attached

  // ── 1. Text Owner ──
  const textOwnerTasks = findMatchingTasks(allTasks, KEYWORDS.textOwner);
  const textOwner = getTaskStatus(textOwnerTasks);

  // ── 2. Website ──
  const websiteTasks = findMatchingTasks(allTasks, KEYWORDS.website);
  const website = getTaskStatus(websiteTasks);

  // ── 3. Social Media ──
  const socialMedia = {
    facebook: getTaskStatus(findMatchingTasks(allTasks, KEYWORDS.facebook)),
    instagram: getTaskStatus(findMatchingTasks(allTasks, KEYWORDS.instagram)),
    googleBusiness: getTaskStatus(findMatchingTasks(allTasks, KEYWORDS.googleBusiness)),
    yelp: getTaskStatus(findMatchingTasks(allTasks, KEYWORDS.yelp)),
  };

  // ── 4. Ads ──
  const adsTasks = findMatchingTasks(allTasks, KEYWORDS.ads);
  const ads = getTaskStatus(adsTasks);
  ads.signedUp = ads.found; // if there's an ads task, they signed up for ads

  // ── 5. Opening Status ──
  const softOpeningTasks = findMatchingTasks(allTasks, KEYWORDS.softOpening);
  const grandOpeningTasks = findMatchingTasks(allTasks, KEYWORDS.grandOpening);

  const softOpening = {
    ...getTaskStatus(softOpeningTasks),
    date: softOpeningTasks.length > 0 ? extractDate(softOpeningTasks[0]) : null,
  };
  const grandOpening = {
    ...getTaskStatus(grandOpeningTasks),
    date: grandOpeningTasks.length > 0 ? extractDate(grandOpeningTasks[0]) : null,
  };

  // ── Overall stats ──
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter((t) => t.completed).length;
  const completionPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // ── Determine overall status ──
  let overallStatus = 'On Track';
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const overdueTasks = allTasks.filter((t) => {
    if (t.completed) return false;
    const due = t.due_on ? new Date(t.due_on) : null;
    return due && due < today;
  });

  if (overdueTasks.length > 3) overallStatus = 'Needs Attention';
  else if (overdueTasks.length > 0) overallStatus = 'Minor Delays';

  // ── Sections summary ──
  const sectionSummary = sections.map((s) => ({
    name: s.name,
    totalTasks: allTasks.filter((t) =>
      t.memberships && t.memberships.some((m) => m.section && m.section.name === s.name)
    ).length,
  }));

  return {
    projectGid: project.gid,
    projectName: project.name,
    analyzedAt: new Date().toISOString(),
    overallStatus,
    completionPct,
    totalTasks,
    completedTasks,
    overdueTasks: overdueTasks.map((t) => ({ name: t.name, dueOn: t.due_on })),
    tracking: {
      textOwner,
      website,
      socialMedia,
      ads,
      opening: { softOpening, grandOpening },
    },
    sections: sectionSummary,
  };
}

module.exports = { analyzeProject };
