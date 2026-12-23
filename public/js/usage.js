export function summarizeUsage(missions) {
  const rows = [];
  for (const mission of missions) {
    for (const task of [...mission.tasks, ...(mission.collaborations || [])]) {
      for (const run of task.runs) {
        const usage = run.usage;
        const measured =
          Number.isFinite(usage?.input_tokens) && Number.isFinite(usage?.output_tokens);
        const input = measured ? usage.input_tokens : 0;
        const cached = measured ? Math.min(input, usage.cached_input_tokens || 0) : 0;
        const output = measured ? usage.output_tokens : 0;
        const rates = run.profile?.rates;
        const reportedCost = Number.isFinite(run.providerCost) ? run.providerCost : null;
        const cost =
          reportedCost ??
          (measured && rates
            ? ((input - cached) * rates.input +
                cached * rates.cachedInput +
                output * rates.output) /
              1_000_000
            : null);
        const seconds =
          run.finished && run.started
            ? Math.max(0, (Date.parse(run.finished) - Date.parse(run.started)) / 1000)
            : null;
        rows.push({
          missionId: mission.id,
          goal: mission.goal,
          role: task.role,
          profile: run.profile?.name || task.role,
          model: run.profile?.model || '',
          runtime: run.profile?.runtime || 'codex',
          input,
          cached,
          output,
          cost,
          reportedCost,
          measured,
          seconds,
          status: run.status
        });
      }
    }
  }
  return rows;
}
