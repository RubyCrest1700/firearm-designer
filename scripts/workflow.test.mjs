import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** The prices job's text, from its name to the next job. */
const prices = workflow.slice(workflow.indexOf('\n  prices:\n'), workflow.indexOf('\n  build:\n'));
const build = workflow.slice(workflow.indexOf('\n  build:\n'), workflow.indexOf('\n  deploy:\n'));
const deploy = workflow.slice(workflow.indexOf('\n  deploy:\n'));
const GUARD = '- name: Refuse to run from a branch';
/** A job's own `if`, not a step's: job keys sit at four spaces, step keys deeper. */
const jobIf = (job) => job.match(/^ {4}if: (.*)$/m)?.[1];

const workerWorkflow = readFileSync(new URL('../.github/workflows/deploy-worker.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const workerJobs = workerWorkflow.slice(workerWorkflow.indexOf('\njobs:\n') + 1);

test('the workflow text has the parts these tests look for', () => {
  for (const text of ['\n  prices:\n', '\n  build:\n', '\n  deploy:\n']) assert.ok(workflow.includes(text), text);
  for (const text of ['    steps:\n', 'actions/checkout', 'git push origin HEAD:main']) assert.ok(prices.includes(text), text);
});

test('the prices job stops first thing when run from a branch', () => {
  const start = prices.indexOf(GUARD);
  assert.notEqual(start, -1, 'the guard step is gone');
  assert.ok(start < prices.indexOf('actions/checkout'), 'before the first checkout');
  assert.ok(start < prices.indexOf('npm run update-prices'), 'before any retailer is fetched');
  assert.ok(start < prices.indexOf('git push origin HEAD:main'), 'before the push to main');
  // First in the list, with nothing but comments ahead of it.
  const ahead = prices.slice(prices.indexOf('    steps:\n') + '    steps:\n'.length, start);
  assert.match(ahead, /^(\s*#.*\n)*\s*$/);

  const step = prices.slice(start, prices.indexOf('\n      - ', start));
  assert.ok(step.includes("if: github.ref != 'refs/heads/main'"));
  assert.ok(step.includes('exit 1'));
  assert.ok(!step.includes('continue-on-error'));
});

test('a branch run fails the prices job instead of skipping it', () => {
  // build treats a skipped prices job as fine and would run from the branch; a failed one stops it.
  assert.equal(jobIf(prices), "github.event_name == 'schedule' || inputs.update_prices");
  assert.match(workflow, /needs\.prices\.result == 'success' \|\| needs\.prices\.result == 'skipped'/);
});

test('the guard tells you to run from main and nothing else', () => {
  const start = prices.indexOf(GUARD);
  const step = prices.slice(start, prices.indexOf('\n      - ', start));
  assert.ok(step.includes('echo "::error::Prices can only be refreshed from main. Run this from main."'));
  // Unticking only skips the job, and the point is that a branch run stops.
  assert.doesNotMatch(step, /untick/i);
});

test('a failed guard stops the rest of the prices job', () => {
  // Only a job-level continue-on-error is forbidden: it would pass a failed guard on to build as a success.
  // "Refresh retailer list" has its own at step level, deeper in, and that one is fine.
  assert.doesNotMatch(prices, /^ {4}continue-on-error:/m);
  // Either of these would run a step, like the push to main, after the guard failed.
  const code = prices.replace(/^\s*#.*$/gm, '');
  assert.doesNotMatch(code, /\b(always|failure)\s*\(/i);
});

test('a failed prices job stops build, and a failed build stops deploy', () => {
  assert.equal(jobIf(build), "${{ !cancelled() && (needs.prices.result == 'success' || needs.prices.result == 'skipped') }}");
  assert.equal(jobIf(deploy), "${{ !cancelled() && needs.build.result == 'success' && github.event_name != 'pull_request' }}");
});

/** A step's whole text, from its name to the next step or the end of the job. */
const stepNamed = (name) => {
  const start = prices.indexOf(`- name: ${name}\n`);
  assert.notEqual(start, -1, name);
  const end = prices.indexOf('\n      - ', start);
  return prices.slice(start, end === -1 ? undefined : end);
};
const updatePrices = readFileSync(new URL('update-prices.mjs', import.meta.url), 'utf8');

test('every tracked data file update-prices writes is committed by the "Commit updated prices" step', () => {
  // A written file left out of these lines stays dirty, the rebase refuses to run, and the night's prices are lost.
  const written = [...updatePrices.matchAll(/writeFileSync\('([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(written)].sort(), ['data/price-history.json', 'data/price-holds.json', 'data/prices.json']);
  assert.equal(updatePrices.match(/writeFileSync\(/g).length, written.length, 'every write names its file where the test can see it');
  const step = stepNamed('Commit updated prices');
  const porcelain = step.match(/git status --porcelain ([^)]*)\)/)[1].split(' ');
  const added = step.match(/git add (.*)$/m)[1].split(' ');
  assert.deepEqual([...porcelain].sort(), [...new Set(written)].sort());
  assert.deepEqual([...added].sort(), [...new Set(written)].sort());
});

test('data/estimates.json is generated, ignored by git and never committed', () => {
  assert.ok(readFileSync(new URL('../.gitignore', import.meta.url), 'utf8').split(/\r?\n/).includes('data/estimates.json'));
  for (const text of [workflow, ...prices.match(/git add .*/g)]) assert.doesNotMatch(text.replace(/^\s*#.*$/gm, ''), /git add[^\n]*estimates/);
  // Made in the prices job right before the price run, which is the only thing that reads it.
  assert.ok(prices.indexOf('- name: Generate estimates') < prices.indexOf('- name: Refresh prices'));
  assert.equal(prices.match(/npm run estimates/g).length, 1);
  assert.doesNotMatch(build, /estimates/);
  assert.doesNotMatch(readFileSync(new URL('check-presets.ts', import.meta.url), 'utf8'), /estimates\.json/);
});

test('a failed estimates generator warns and never fails the job', () => {
  const step = stepNamed('Generate estimates');
  assert.match(step, /^ {8}continue-on-error: true$/m);
  assert.match(step, /^ {8}timeout-minutes: \d+$/m);
  assert.match(step, /if ! timeout \d+ npm run estimates; then/);
  assert.match(step, /echo "::warning::/);
  assert.match(step, />> "\$GITHUB_STEP_SUMMARY"/);
  assert.doesNotMatch(step, /exit 1/);
});

test('update-prices gets past a missing estimates file, and writes nothing on a dry run', () => {
  // It runs on import, so this is checked as text. The readers themselves are tested in first-read-guard.test.mjs.
  assert.ok(updatePrices.includes("estimates: loaded('data/estimates.json', readEstimates),"));
  assert.doesNotMatch(updatePrices, /estimates\.json'[^\n]*readFileSync|readFileSync\('data\/estimates/);
  const start = updatePrices.indexOf('if (!dryRun) {');
  assert.notEqual(start, -1);
  assert.ok(updatePrices.indexOf('writeFileSync(') > start, 'no write ahead of the dry-run check');
  assert.ok(updatePrices.indexOf('appendFileSync(process') > start, 'no step summary ahead of it either');
});

test('update-prices writes holds last, and a failed holds write warns instead of failing the step', () => {
  const prices = updatePrices.indexOf("writeFileSync('data/prices.json'");
  const history = updatePrices.indexOf("writeFileSync('data/price-history.json'");
  const holds = updatePrices.indexOf("writeFileSync('data/price-holds.json'");
  assert.ok(prices !== -1 && prices < history && history < holds, 'prices, then history, then holds');
  assert.match(updatePrices, /try \{\s*writeFileSync\('data\/price-holds\.json', formatHolds\(holds\)\);\s*\} catch \(err\) \{\s*console\.log\(`::warning::[^\n]*\n\s*notice \+= /);
  // The notice goes out after the write, so the warning can reach the step summary.
  assert.ok(updatePrices.indexOf('appendFileSync(process.env.GITHUB_STEP_SUMMARY, notice)') > holds);
});

test('update-prices checks a read right after implausiblePrice, and a held read writes no offer', () => {
  const odd = updatePrices.indexOf('if (odd) {');
  const hold = updatePrices.indexOf('const hold = firstReadHold(');
  const entry = updatePrices.indexOf('entry = { price: found.price');
  assert.ok(odd !== -1 && odd < hold && hold < entry);
  assert.ok(updatePrices.includes('hadOffer: Boolean(before[retailer])'));
  assert.match(updatePrices.slice(hold, entry), /if \(hold\) \{[\s\S]*report\.held\+\+[\s\S]*\} else \{\s*$/);
});

test('the Worker deploys only from main, even on a manual run', () => {
  // workflow_dispatch can pick any branch, and this job applies migrations and deploys with the production secrets.
  assert.ok(workerWorkflow.includes('workflow_dispatch'));
  // One job, so there's no second way in that this `if` doesn't cover.
  assert.deepEqual(workerJobs.match(/^ {2}\S.*$/gm), ['  deploy:']);
  assert.equal(jobIf(workerJobs), "github.ref == 'refs/heads/main'");
  assert.ok(workerJobs.indexOf('    if: ') < workerJobs.indexOf('    steps:\n'), 'on the job, ahead of its steps');
});

/** The Worker workflow with its comment lines dropped, so only what runs is checked. */
const workerCode = workerWorkflow.replace(/^\s*#.*\n/gm, '');
/** The Worker job's steps, each from its `- ` to the next step or the end of the file. */
const workerSteps = workerJobs.slice(workerJobs.indexOf('    steps:\n')).split('\n      - ').slice(1);
const workerStep = (name) => {
  const step = workerSteps.find((s) => s.startsWith(`name: ${name}\n`));
  assert.ok(step, name);
  return step;
};
const SECRETS = ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'FEEDBACK_EMAIL', 'MAILING_ADDRESS', 'RESEND_API_KEY'];
/** The names of the repository or environment secrets a step reads. */
const secretsIn = (text) => [...new Set([...text.matchAll(/\$\{\{ secrets\.(\w+) \}\}/g)].map((m) => m[1]))].sort();

test('the Worker job runs in the production environment', () => {
  // Its secrets live there, and the environment only lets main in, so a run from any other ref gets none.
  assert.match(workerJobs, /^ {4}environment: production$/m);
  assert.ok(workerJobs.indexOf('    environment: ') < workerJobs.indexOf('    steps:\n'), 'on the job, ahead of its steps');
});

test('the Worker workflow can only read the repository', () => {
  assert.match(workerCode, /^permissions:\n {2}contents: read\n(?! {2})/m);
  assert.doesNotMatch(workerCode, /:\s*write\b/);
});

test('the Worker job has a 20 minute limit', () => {
  assert.match(workerJobs, /^ {4}timeout-minutes: 20$/m);
});

test('Worker deploys queue per ref and never cancel one already running', () => {
  // A branch run can't take the place of a waiting main run, and a deploy is never stopped partway through migrations.
  assert.match(workerCode, /^concurrency:\n {2}group: deploy-worker-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: false$/m);
});

test('every action the Worker workflow uses is pinned to a full commit, with its version beside it', () => {
  const uses = [...workerWorkflow.matchAll(/^\s*(?:- )?uses: (.*)$/gm)].map((m) => m[1]);
  assert.ok(uses.length >= 2, 'checkout and setup-node at least');
  for (const u of uses) assert.match(u, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, u);
});

test('the Worker workflow reads only its five secrets, and only in the steps that use them', () => {
  assert.deepEqual(secretsIn(workerWorkflow), SECRETS);
  // Each one sits in a step's own env (values at ten spaces, under an `env:` at eight), never job-wide.
  const lines = workerWorkflow.split('\n');
  lines.forEach((line, i) => {
    if (!line.includes('${{ secrets.')) return;
    assert.match(line, /^ {10}[A-Z_]+: \$\{\{ secrets\.[A-Z_]+ \}\}$/, line);
    let j = i - 1;
    while (/^ {10}\S/.test(lines[j])) j--;
    assert.equal(lines[j], '        env:', line);
  });
  assert.doesNotMatch(workerWorkflow.slice(0, workerWorkflow.indexOf('    steps:\n')), /\$\{\{ secrets\./, 'no secrets in a workflow or job env');
  for (const step of workerSteps) {
    const cloudflare = /\$WRANGLER|\$CLOUDFLARE_/.test(step);
    const got = secretsIn(step);
    if (cloudflare) for (const s of ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN']) assert.ok(got.includes(s), `${s} in ${step.split('\n')[0]}`);
    else assert.deepEqual(got, [], step.split('\n')[0]);
  }
  assert.deepEqual(secretsIn(workerStep('Set the price alert email settings')), ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'MAILING_ADDRESS', 'RESEND_API_KEY']);
  assert.deepEqual(secretsIn(workerStep('Set the feedback email address')), ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'FEEDBACK_EMAIL']);
  for (const step of workerSteps.filter((s) => !/\$WRANGLER secret put (RESEND_API_KEY|MAILING_ADDRESS)/.test(s))) assert.doesNotMatch(step, /RESEND_API_KEY|MAILING_ADDRESS/, step.split('\n')[0]);
  for (const step of workerSteps.filter((s) => !/\$WRANGLER secret put FEEDBACK_EMAIL/.test(s))) assert.doesNotMatch(step, /FEEDBACK_EMAIL/, step.split('\n')[0]);
});

test('the Worker still gets its email settings, as before', () => {
  const alerts = workerStep('Set the price alert email settings');
  assert.ok(alerts.includes(`printf '%s' "$RESEND_API_KEY" | $WRANGLER secret put RESEND_API_KEY`));
  assert.ok(alerts.includes(`printf '%s' "$MAILING_ADDRESS" | $WRANGLER secret put MAILING_ADDRESS`));
  assert.ok(workerStep('Set the feedback email address').includes(`printf '%s' "$FEEDBACK_EMAIL" | $WRANGLER secret put FEEDBACK_EMAIL`));
});

test('the Worker tests run before the database is touched, and a failure stops the job', () => {
  const step = workerStep('Run the Worker tests');
  assert.match(step, /^ {8}run: node --test api\.test\.mjs$/m);
  assert.doesNotMatch(step, /continue-on-error|^ {8}if:/m);
  const at = (name) => workerJobs.indexOf(`- name: ${name}\n`);
  assert.ok(at('Run the Worker tests') < at('Find or create the database'), 'before the database');
  assert.ok(at('Run the Worker tests') < at('Apply database migrations'), 'before the migrations');
  assert.ok(at('Find or create the database') < at('Apply database migrations'));
  assert.ok(at('Apply database migrations') < at('Deploy'));
  // Nothing after it may run once a step has failed.
  assert.doesNotMatch(workerCode, /\b(always|failure)\s*\(/i);
  assert.doesNotMatch(workerJobs, /^ {4}continue-on-error:/m);
});

test('missing Cloudflare secrets on main fail the run instead of passing green', () => {
  const step = workerStep('Check Cloudflare secrets');
  assert.ok(step.includes('if [ -z "$CLOUDFLARE_API_TOKEN" ] || [ -z "$CLOUDFLARE_ACCOUNT_ID" ]; then'));
  assert.match(step, /echo "::error::[^"]*production[^"]*"\n\s*exit 1\n/);
  assert.doesNotMatch(step, /::notice::|continue-on-error|GITHUB_OUTPUT/);
  assert.deepEqual(secretsIn(step), ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN']);
  const at = (name) => workerJobs.indexOf(`- name: ${name}\n`);
  assert.ok(at('Check Cloudflare secrets') < at('Find or create the database'));
  // With a failed check there's no green no-op left to guard against.
  assert.doesNotMatch(workerCode, /\bready\b/);
});

test('the Worker workflow never sets the private salt', () => {
  // SALT was set once, long ago. Writing a new one would wipe the unsubscribe list, votes and reports, and it
  // can't be undone, so no run may touch it. Without it the Worker refuses writes (worker/api.test.mjs).
  assert.doesNotMatch(workerCode, /SALT/);
  assert.doesNotMatch(workerCode, /randomBytes/);
  assert.doesNotMatch(workerCode, /secret list/);
});

test('the Worker workflow header names the production environment and its five secrets', () => {
  const header = workerWorkflow.slice(0, workerWorkflow.indexOf('\nname: '));
  assert.match(header, /`production` environment/);
  assert.match(header, /main only/i);
  for (const s of SECRETS) assert.ok(header.includes(s), s);
  assert.doesNotMatch(header, /salt/i);
});

/** Every workflow's text by file name, with Windows line endings evened out. */
const WORKFLOW_FILES = ['check-links.yml', 'delete-merged-branches.yml', 'deploy-worker.yml', 'deploy.yml', 'read-weights.yml'];
const workflows = Object.fromEntries(WORKFLOW_FILES.map((f) => [f, readFileSync(new URL(`../.github/workflows/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')]));
/** Each job's text by name: job names sit at two spaces under `jobs:`, and a job runs to the next one. */
const jobsOf = (text) => {
  const body = text.slice(text.indexOf('\njobs:\n') + '\njobs:\n'.length);
  const names = [...body.matchAll(/^ {2}([\w-]+):$/gm)];
  return Object.fromEntries(names.map((m, i) => [m[1], body.slice(m.index, names[i + 1]?.index)]));
};
const usesIn = (text) => [...text.matchAll(/^\s*(?:- )?uses: (.*)$/gm)].map((m) => m[1]);

test('every workflow file is covered by these checks', async () => {
  // A new workflow has to be added here, so its actions get pinned too.
  const { readdirSync } = await import('node:fs');
  assert.deepEqual(readdirSync(new URL('../.github/workflows/', import.meta.url)).sort(), WORKFLOW_FILES);
});

test('every action the site workflows use is pinned to a full commit, with its version beside it', () => {
  // The commit each version tag pointed at on 2026-12-11; the floating major tags pointed at the same commits.
  const CHECKOUT = 'actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0';
  const SETUP_NODE = 'actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0';
  assert.deepEqual(usesIn(workflows['deploy.yml']), [
    CHECKOUT, SETUP_NODE,
    CHECKOUT, SETUP_NODE,
    'actions/upload-pages-artifact@56afc609e74202658d3ffba0e8f6dda462b719fa # v3.0.1',
    'actions/deploy-pages@d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e # v4.0.5',
  ]);
  assert.deepEqual(usesIn(workflows['check-links.yml']), [CHECKOUT, SETUP_NODE]);
  assert.deepEqual(usesIn(workflows['read-weights.yml']), [CHECKOUT, SETUP_NODE]);
  // It runs only gh and shell, so there is nothing to pin.
  assert.deepEqual(usesIn(workflows['delete-merged-branches.yml']), []);
  for (const f of WORKFLOW_FILES) for (const u of usesIn(workflows[f])) assert.match(u, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `${f}: ${u}`);
});

test('one action and version is pinned to the same commit in every workflow', () => {
  const seen = new Map();
  for (const f of WORKFLOW_FILES) for (const u of usesIn(workflows[f])) {
    const m = u.match(/^(\S+)@(\S+) # (\S+)$/);
    assert.ok(m, `${f}: ${u} has no version comment`);
    const [, action, sha, version] = m;
    const key = `${action} ${version}`;
    assert.equal(seen.get(key) ?? sha, sha, `${f}: ${key}`);
    seen.set(key, sha);
  }
});

test('every job in every workflow has its own time limit', () => {
  for (const f of WORKFLOW_FILES) {
    const jobs = jobsOf(workflows[f]);
    assert.ok(Object.keys(jobs).length >= 1, f);
    for (const [name, job] of Object.entries(jobs)) assert.match(job, /^ {4}timeout-minutes: \d+$/m, `${f}: ${name}`);
  }
});

test('the site deploy jobs stop well past their normal run time', () => {
  // Early December 2026: prices took 7 to 8 minutes, build at most 85 seconds, deploy at most 15 seconds.
  // deploy-pages waits up to 10 minutes for Pages by itself, so the deploy job's limit sits above that.
  const jobs = jobsOf(workflows['deploy.yml']);
  assert.deepEqual(Object.keys(jobs), ['prices', 'build', 'deploy']);
  const limit = (job) => Number(job.match(/^ {4}timeout-minutes: (\d+)$/m)[1]);
  assert.equal(limit(jobs.prices), 45);
  assert.equal(limit(jobs.build), 20);
  assert.equal(limit(jobs.deploy), 15);
  assert.equal(limit(jobsOf(workflows['check-links.yml']).links), 30);
  assert.equal(limit(jobsOf(workflows['read-weights.yml']).read), 30);
  assert.equal(limit(jobsOf(workflows['delete-merged-branches.yml']).cleanup), 15);
});

test('the site workflows keep their triggers, permissions and queues as they were', () => {
  // Everything from `on:` to `jobs:`, as it stood on 2026-12-11. Pinning the actions changed none of it.
  const head = (f) => workflows[f].slice(workflows[f].indexOf('\non:\n') + 1, workflows[f].indexOf('\n\njobs:\n') + 1);
  assert.equal(head('deploy.yml'), `on:
  push:
    branches: [main]
  pull_request:
  schedule:
    - cron: '17 8 * * *' # daily; GitHub often starts it hours late
  workflow_dispatch:
    inputs:
      update_prices:
        description: 'Refresh prices before building'
        type: boolean
        default: true

permissions:
  contents: read

concurrency:
  group: deploy-\${{ github.event_name == 'pull_request' && github.ref || 'main' }}
  cancel-in-progress: false
`);
  assert.equal(head('check-links.yml'), `on:
  schedule:
    - cron: '41 9 * * 1' # Mondays, after the nightly price refresh
  workflow_dispatch:
  pull_request:
    paths: ['data/sources.json', 'src/**', 'scripts/check-links.mjs', '.github/workflows/check-links.yml']

permissions:
  contents: read
`);
  assert.equal(head('read-weights.yml'), `on:
  workflow_dispatch:
  pull_request:
    paths: ['scripts/read-weights.mjs', '.github/workflows/read-weights.yml']

permissions:
  contents: read
`);
  assert.equal(head('delete-merged-branches.yml'), `on:
  workflow_dispatch:
    inputs:
      dry_run:
        description: 'Dry Run (only list what would be deleted)'
        type: boolean
        default: true

permissions:
  contents: write
  pull-requests: read
`);
});

test('the site deploy jobs keep their own permissions as they were', () => {
  const jobs = jobsOf(workflows['deploy.yml']);
  const perms = (job) => job.match(/^ {4}permissions:\n((?: {6}.*\n)+)/m)?.[1];
  assert.equal(perms(jobs.prices), '      contents: write\n');
  assert.equal(perms(jobs.build), undefined);
  assert.equal(perms(jobs.deploy), '      pages: write\n      id-token: write\n');
  for (const f of ['check-links.yml', 'read-weights.yml', 'delete-merged-branches.yml']) {
    for (const [name, job] of Object.entries(jobsOf(workflows[f]))) assert.doesNotMatch(job, /^ {4}permissions:/m, `${f}: ${name}`);
  }
});
