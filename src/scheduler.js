const cron = require('node-cron');
const { generateReport } = require('./reporter');
const { getActiveProjects } = require('./projects');

let scheduledTask = null;

/**
 * Parse REPORT_TIME env var (e.g., "08:00") into cron expression.
 */
function timeToCron(timeStr) {
  const [hour, minute] = (timeStr || '08:00').split(':').map(Number);
  return `${minute || 0} ${hour || 8} * * *`;
}

function startScheduler() {
  const reportTime = process.env.REPORT_TIME || '08:00';
  const timezone = process.env.TIMEZONE || 'America/Los_Angeles';
  const cronExpr = timeToCron(reportTime);

  console.log(`[Scheduler] Daily report scheduled at ${reportTime} (${timezone}) → cron: "${cronExpr}"`);

  scheduledTask = cron.schedule(
    cronExpr,
    async () => {
      console.log(`[Scheduler] Running daily report at ${new Date().toISOString()}`);
      const projects = getActiveProjects();
      if (projects.length === 0) {
        console.log('[Scheduler] No projects to report on.');
        return;
      }
      try {
        const result = await generateReport(projects);
        console.log(`[Scheduler] Daily report complete. ${result.analyses.length} client(s) analyzed.`);
        if (result.errors && result.errors.length > 0) {
          console.warn(`[Scheduler] ${result.errors.length} project(s) had errors:`, result.errors);
        }
      } catch (err) {
        console.error('[Scheduler] Report generation failed:', err.message);
      }
    },
    { timezone }
  );

  return scheduledTask;
}

function stopScheduler() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    console.log('[Scheduler] Stopped.');
  }
}

module.exports = { startScheduler, stopScheduler };
