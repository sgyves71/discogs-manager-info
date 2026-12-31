import { existsSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import path from 'node:path';

const [directory, mode] = process.argv.slice(2);
const suites = ['backend', 'safety', ...(mode === 'docker' ? ['stage-suite', 'stage-one', 'stage-two', 'stage-catalog'] : ['stage-' + mode])];

function priority({ file, title }) {
  if (file.includes('stage-safety')) return 'Stage safeguards';
  if (/duplicate|incomplete catalog/i.test(title) || /demo-one|demo-two|catalog-statistics|scan-service/.test(file)) return 'Catalog integrity';
  if (/market-stats|ebay|pricing|price|estimate/i.test(file + ' ' + title) && !/corrects a pressing/i.test(title)) return 'Pricing';
  if (/playback|youtube|personal-track|music-library/.test(file)) return 'Playback';
  if (/catalog|reviewer-pressings|discogs-mock|navigation/.test(file)) return 'Catalog lifecycle';
  return 'Metadata and integrations';
}

function playwrightCases(report) {
  const cases = [];
  function visit(suite, parents) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        const result = test.results.at(-1);
        const status = test.status === 'unexpected' && result?.status === 'passed' ? 'failed'
          : test.status === 'flaky' ? 'flaky'
          : test.status === 'skipped' ? 'skipped'
          : result?.status === 'timedOut' ? 'timed out' : result?.status ?? 'not run';
        cases.push({
          title: [...parents, spec.title].join(' / '),
          file: 'e2e/tests/' + spec.file.replaceAll('\\', '/'),
          line: spec.line, status, duration: result?.duration ?? 0,
        });
      }
    }
    for (const child of suite.suites ?? []) visit(child, [...parents, child.title]);
  }
  for (const suite of report.suites) visit(suite, []);
  return cases;
}

const rows = [];
const missing = [];
for (const suite of suites) {
  const node = ['backend', 'safety'].includes(suite);
  const file = path.join(directory, suite + (node ? '.jsonl' : '.json'));
  if (!existsSync(file)) {
    missing.push(suite);
    continue;
  }
  const raw = readFileSync(file, 'utf8');
  const cases = node ? raw.split('\n').filter(Boolean).map(line => JSON.parse(line)) : playwrightCases(JSON.parse(raw));
  if (!cases.length) missing.push(suite);
  for (const item of cases) rows.push({ ...item, suite, priority: priority(item) });
}

const source = 'https://github.com/' + process.env.GITHUB_REPOSITORY + '/blob/' + process.env.GITHUB_SHA + '/';
const run = 'https://github.com/' + process.env.GITHUB_REPOSITORY + '/actions/runs/' + process.env.GITHUB_RUN_ID;
const link = item => source + item.file + (item.line > 1 ? '#L' + item.line : '');
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const count = (cases, status) => cases.filter(item => item.status === status).length;
const grouped = new Map();
for (const item of rows) {
  if (!grouped.has(item.priority)) grouped.set(item.priority, []);
  grouped.get(item.priority).push(item);
}
const problems = rows.filter(item => !['passed', 'skipped'].includes(item.status));
const lines = [
  '## DiscKeeper test results',
  '',
  'Commit ' + process.env.GITHUB_SHA + ' | [Run and downloadable inventory](' + run + ')',
  '',
  '| Priority | Passed | Skipped | Other | Total |',
  '| --- | ---: | ---: | ---: | ---: |',
];
for (const [name, cases] of [...grouped, ['Total', rows]]) {
  const passed = count(cases, 'passed');
  const skipped = count(cases, 'skipped');
  lines.push('| ' + name + ' | ' + passed + ' | ' + skipped + ' | ' + (cases.length - passed - skipped) + ' | ' + cases.length + ' |');
}
lines.push('', '### Suites', '', '| Suite | Passed | Skipped | Other | Total |', '| --- | ---: | ---: | ---: | ---: |');
for (const suite of suites) {
  const cases = rows.filter(item => item.suite === suite);
  const passed = count(cases, 'passed');
  const skipped = count(cases, 'skipped');
  if (!cases.length) lines.push('| ' + suite + ' | - | - | - | No results |');
  else lines.push('| ' + suite + ' | ' + passed + ' | ' + skipped + ' | ' + (cases.length - passed - skipped) + ' | ' + cases.length + ' |');
}
lines.push('', 'Mock Stage only. Live Discogs checks run separately. Counts are per job.');
if (missing.length) lines.push('', '**No results received:** ' + missing.join(', ') + '. Check the job log for early exits.');
const skipped = rows.filter(item => item.status === 'skipped');
if (skipped.length) {
  lines.push('', '### Skipped tests');
  for (const item of skipped) lines.push('- [' + escape(item.title) + '](' + link(item) + ')');
}
if (problems.length) {
  lines.push('', '### Tests requiring attention');
  for (const item of problems) lines.push('- **' + item.status + '** | [' + escape(item.title) + '](' + link(item) + ')');
}
const summary = lines.join('\n') + '\n';
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
else console.log(summary);

const html = [
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">',
  '<title>DiscKeeper test inventory</title>',
  '<style>body{font:16px/1.5 system-ui;margin:2rem auto;max-width:1100px;padding:0 1rem}table{border-collapse:collapse;width:100%}th,td{padding:.5rem;text-align:left;border-bottom:1px solid #ddd}input{font:inherit;padding:.5rem;width:90%}summary{cursor:pointer;font-weight:bold;margin:1rem 0}td:last-child{white-space:nowrap}</style>',
  '<h1>DiscKeeper test inventory</h1>',
  '<p><a href="' + escape(run) + '">Workflow run</a> | ' + escape(process.env.GITHUB_SHA) + '</p>',
  '<p>Mock Stage. Live Discogs checks run separately.</p>',
  missing.length ? '<p>Missing results: ' + escape(missing.join(', ')) + '</p>' : '',
  '<label>Filter tests <input type="search" oninput="for(const row of document.querySelectorAll(\'tbody tr\'))row.hidden=!row.textContent.toLowerCase().includes(this.value.toLowerCase())"></label>',
];
for (const [name, cases] of grouped) {
  html.push('<details open><summary>' + name + ' | ' + cases.length + '</summary><table><thead><tr><th>Test and source</th><th>Suite</th><th>Result</th><th>Duration</th></tr></thead><tbody>');
  for (const item of cases) {
    html.push('<tr><td><a href="' + escape(link(item)) + '">' + escape(item.title) + '</a><br><small>' + escape(item.file) + '</small></td><td>' + item.suite + '</td><td>' + item.status + '</td><td>' + Math.round(item.duration) + ' ms</td></tr>');
  }
  html.push('</tbody></table></details>');
}
writeFileSync(path.join(directory, 'test-inventory.html'), html.join('\n'));
if (missing.length || problems.length) process.exitCode = 1;
