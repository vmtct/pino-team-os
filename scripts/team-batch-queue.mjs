// PAP-2964. Read-only. The controller verifies the serving receipt and compatibility.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function plan(commits, run, now = Date.now()) {
  if (!commits.length) return { state: 'EMPTY' };
  const head = commits.at(-1).sha;
  const ageMinutes = Math.floor((now - Date.parse(commits[0].date)) / 60000);
  const valid = run?.head_sha === head && run.head_branch === 'main' &&
    run.path === '.github/workflows/pr-validation.yml' &&
    ['push', 'workflow_dispatch'].includes(run.event) &&
    run.status === 'completed' && run.conclusion === 'success' && Number.isSafeInteger(run.id);
  const due = commits.length >= 3 || ageMinutes >= 60;
  const hold = !valid || !Number.isFinite(ageMinutes) || ageMinutes < 0 || commits.length > 5;
  return { state: hold ? 'HOLD' : due ? 'REVIEW_DUE' : 'COLLECTING',
    head, ageMinutes, count: commits.length, validationRun: valid ? run.id : null, commits };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = process.argv[2];
  if (!/^[a-f0-9]{40}$/.test(base ?? '')) throw Error('Expected full verified serving SHA');
  const read = (file, ...args) => execFileSync(file, args, { encoding: 'utf8' }).trim();
  const api = path => JSON.parse(read('gh','api','repos/vmtct/pino-team-os/' + path));
  const head = api('commits/main').sha;
  const range = base + '..' + head;
  const log = read('git','log','--first-parent','--reverse','--format=%H %cI',range);
  const commits = log ? log.split(/\r?\n/).map(line => {
    const [sha,date] = line.split(' ');
    return {sha,date};
  }) : [];
  if (head !== base && (!commits.length || read('git','rev-parse',commits[0].sha+'^1') !== base))
    throw Error('Fetch full main history and verify first-parent serving baseline');
  const runs = api('actions/workflows/pr-validation.yml/runs?branch=main&head_sha='+head).workflow_runs;
  const run = runs.filter(r => ['push','workflow_dispatch'].includes(r.event)).sort((a,b)=>b.id-a.id)[0];
  const result = plan(commits,run);
  console.log(JSON.stringify({base,...result},null,2));
  if (result.state === 'HOLD') process.exitCode = 1;
}
