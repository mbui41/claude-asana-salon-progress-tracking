/**
 * Tracker logic — analyses Asana tasks and determines progress
 * across 5 key areas for each salon client. Pure logic, no I/O.
 */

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

function normalize(str) {
  return (str || '').toLowerCase();
}

function matchesAny(text, keywords) {
  const n = normalize(text);
  return keywords.some((kw) => n.includes(kw));
}

function taskMatchesAny(task, keywords) {
  return matchesAny(task.name, keywords) || matchesAny(task.notes, keywords);
}

function extractDate(task) {
  if (task.due_on) return task.due_on;
  if (task.due_at) return task.due_at.split('T')[0];

  const text = `${task.name} ${task.notes || ''}`;
  const patterns = [
    /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/,
    /(\w+ \d{1,2},?\s*\d{4})/,
    /(\d{4}[\/\-]\d{2}[\/\-]\d{2})/,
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
    if (taskMatchesAny(task, keywords)) results.push(task);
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

export function analyzeProject({ project, tasks, sections }) {
  const textOwner = getTaskStatus(findMatchingTasks(tasks, KEYWORDS.textOwner));
  const website = getTaskStatus(findMatchingTasks(tasks, KEYWORDS.website));

  const socialMedia = {
    facebook: getTaskStatus(findMatchingTasks(tasks, KEYWORDS.facebook)),
    instagram: getTaskStatus(findMatchingTasks(tasks, KEYWORDS.instagram)),
    googleBusiness: getTaskStatus(findMatchingTasks(tasks, KEYWORDS.googleBusiness)),
    yelp: getTaskStatus(findMatchingTasks(tasks, KEYWORDS.yelp)),
  };

  const adsTasks = findMatchingTasks(tasks, KEYWORDS.ads);
  const ads = { ...getTaskStatus(adsTasks), signedUp: adsTasks.length > 0 };

  const softOpeningTasks = findMatchingTasks(tasks, KEYWORDS.softOpening);
  const grandOpeningTasks = findMatchingTasks(tasks, KEYWORDS.grandOpening);
  const softOpening = {
    ...getTaskStatus(softOpeningTasks),
    date: softOpeningTasks.length > 0 ? extractDate(softOpeningTasks[0]) : null,
  };
  const grandOpening = {
    ...getTaskStatus(grandOpeningTasks),
    date: grandOpeningTasks.length > 0 ? extractDate(grandOpeningTasks[0]) : null,
  };

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.completed).length;
  const completionPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const overdueTasks = tasks.filter((t) => {
    if (t.completed) return false;
    const due = t.due_on ? new Date(t.due_on) : null;
    return due && due < today;
  });

  let overallStatus = 'On Track';
  if (overdueTasks.length > 3) overallStatus = 'Needs Attention';
  else if (overdueTasks.length > 0) overallStatus = 'Minor Delays';

  const sectionSummary = sections.map((s) => ({
    name: s.name,
    totalTasks: tasks.filter(
      (t) => t.memberships && t.memberships.some((m) => m.section && m.section.name === s.name)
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
