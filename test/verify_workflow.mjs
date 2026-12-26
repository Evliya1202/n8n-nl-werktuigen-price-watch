// Run with Node 18+ from a trusted checkout. No network, third-party modules or credentials.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { runInNewContext, Script } from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const file = 'workflow-nl-werktuigen-price-watch.json';
const read = name => readFileSync(join(root, name), 'utf8');
const flow = JSON.parse(read(file));
const nodes = new Map(flow.nodes.map(n => [n.name, n]));
const node = name => { assert.ok(nodes.has(name), 'Missing node ' + name); return nodes.get(name); };
const kind = n => n.type.replace(/^n8n-nodes-base\./, '');
const edges = (name, index) => (flow.connections[name]?.main[index] || []).map(e => e.node);
const S = 'NL';
const outputs = ['Send to Slack', 'Send by email', 'POST report'];
const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const scripts = new Map();
for (const n of nodes.values()) {
  if (kind(n) === 'code') {
    scripts.set(n.name, new Script('(function(){\n' + n.parameters.jsCode + '\n})()', { filename: n.name + '.js' }));
  }
}

test('Graph, node references, IDs, both IF ports and reachability', () => {
  assert.equal(flow.active, false);
  assert.equal(nodes.size, flow.nodes.length);
  assert.equal(new Set(flow.nodes.map(n => n.id)).size, nodes.size);
  for (const start of ['Manual preview', 'Monday at 08h']) {
    const visited = new Set(), queue = [start];
    while (queue.length) {
      const name = queue.shift();
      if (visited.has(name)) continue;
      visited.add(name);
      queue.push(...edges(name, 0), ...edges(name, 1));
    }
    for (const n of nodes.values()) {
      if (['stickyNote', 'manualTrigger', 'scheduleTrigger'].includes(kind(n))) continue;
      assert.ok(visited.has(n.name), n.name + ' is disconnected');
      assert.equal(!!n.disabled, outputs.includes(n.name));
      for (const m of JSON.stringify(n.parameters).matchAll(/\$\('([^']+)'\)/g)) node(m[1]);
    }
  }
  assert.equal(flow.settings.timezone, 'Europe/Amsterdam');
  assert.deepEqual(edges('Scheduled delivery?', 0), outputs);
  assert.deepEqual(edges('Scheduled delivery?', 1), ['Preview only']);
});

test('Public files, clean .gitignore, isolated WATCH_NL_* variables, and zero embedded secrets', () => {
  const allowed = ['.gitignore', 'LICENSE', 'README.md', 'PUBLISH_KIT.md', file, 'test'];
  for (const f of readdirSync(root)) assert.ok(allowed.includes(f) || f === '.git', 'Unexpected entry ' + f);
  assert.deepEqual(readdirSync(join(root, 'test')), ['verify_workflow.mjs']);
  assert.ok(read('.gitignore').includes('!' + file), '.gitignore must unignore ' + file);
  assert.equal(node('Send to Slack').parameters.channelId.value, '={{ $vars.WATCH_NL_SLACK_CHANNEL }}');
  assert.equal(node('Send by email').parameters.fromEmail, '={{ $vars.WATCH_NL_FROM }}');
  assert.equal(node('Send by email').parameters.toEmail, '={{ $vars.WATCH_NL_TO }}');
  assert.equal(node('POST report').parameters.url, '={{ $vars.WATCH_NL_WEBHOOK_URL }}');
  const secrets = [
    /apify_api_[a-z0-9_-]{10,}/i, /(?:ghp_|github_pat_|xox[baprs]-|sk-)[a-z0-9_-]{14,}/i,
    /\bbearer\s+[a-zA-Z0-9._~-]{12,}/i, /hooks\.slack\.com\/services\/[a-z0-9/]+/i,
    /[a-z\d._%+-]+@[a-z\d.-]+\.[a-z]{2,}/i, /[A-Z]:[\\/]+Users[\\/]|\/(?:Users|home)\/[a-z\d]/i,
    /BEGIN [A-Z ]*PRIVATE KEY/,
  ];
  for (const f of [...allowed.slice(0, -1), 'test/verify_workflow.mjs']) {
    const data = read(f);
    for (const re of secrets) assert.ok(!re.test(data), 'Potential secret or PII found in ' + f);
  }
  for (const n of nodes.values()) assert.ok(!n.credentials && !n.webhookId);
});

test('Single paid entry, bounded polling, full dataset fields and no POST retries', () => {
  const api = flow.nodes.filter(n => kind(n) === 'httpRequest' && !n.disabled);
  assert.equal(api.length, 3);
  for (const n of api) {
    assert.match(n.parameters.url, /^=?https:\/\/api\.apify\.com\/v2\//);
    assert.equal(n.parameters.options.redirect.redirect.followRedirects, false);
    assert.equal(n.retryOnFail, false);
    assert.equal(n.onError, 'stopWorkflow');
  }
  assert.equal(node('Start ' + S).parameters.url, 'https://api.apify.com/v2/actors/evliya~nl-werktuigen-scraper/runs?memory=512&timeout=600');
});

function simulate({ rows, stored = {}, manual = false, statuses = ['READY', 'RUNNING', 'SUCCEEDED'], alter, trace = [], mode, edit } = {}) {
  const db = structuredClone(stored);
  const first = new Map(), counts = new Map();
  let inputSent, polls = 0;
  let name = manual ? 'Manual preview' : 'Monday at 08h';
  let current = {}, brief;
  const lookup = key => ({ isExecuted: first.has(key), first: () => ({ json: first.get(key) }) });
  const context = () => ({
    $input: { all: () => [{ json: current }], first: () => ({ json: current }) }, $json: current, $: lookup,
    $getWorkflowStaticData: scope => { assert.equal(scope, 'global'); return db; },
    $execution: { mode: mode || (manual ? 'test' : 'production') }, $runIndex: counts.get(name) || 0,
  });
  const expression = s => runInNewContext(s.slice(3, -2), context(), { timeout: 1000 });
  for (let steps = 0; name && steps < 400; steps++) {
    trace.push(name);
    const n = node(name), p = n.parameters;
    let outlet = 0;
    if (n.disabled) { assert.ok(!manual && current.scheduled); break; }
    if (kind(n) === 'code') {
      const script = edit && name === 'Watch settings'
        ? new Script('(function(){\n' + edit(p.jsCode) + '\n})()') : scripts.get(name);
      const result = script.runInNewContext(context(), { timeout: 1000 });
      assert.equal(result.length, 1);
      current = structuredClone(result[0].json);
      if (name === 'Save on schedule') brief = current;
    } else if (kind(n) === 'if') {
      outlet = expression(p.conditions.conditions[0].leftValue) ? 0 : 1;
    } else if (kind(n) === 'httpRequest') {
      const id = 'run' + S;
      if (p.method === 'POST') {
        assert.equal(inputSent, undefined, 'Duplicate paid start');
        inputSent = JSON.parse(expression(p.jsonBody));
      } else if (name.startsWith('Poll ')) {
        assert.equal(current.runId, id);
        polls++;
      }
      if (name.startsWith('Read ')) {
        assert.equal(current.datasetId, 'data' + S);
        current = { body: rows, statusCode: 200, headers: { 'x-apify-pagination-total': String(rows?.length) } };
      } else {
        const status = statuses[Math.min(polls, statuses.length - 1)];
        current = { statusCode: p.method === 'POST' ? 201 : 200, body: { data: { id, status, defaultDatasetId: 'data' + S } } };
      }
      if (alter) alter(name, current);
    }
    if (!first.has(name)) first.set(name, current);
    counts.set(name, (counts.get(name) || 0) + 1);
    name = edges(name, outlet)[0];
  }
  assert.ok(brief, 'No report generated');
  return { stored: db, brief, result: brief.report, trace, inputSent, polls };
}

const nlRow = (patch = {}) => ({
  listingId: '23486077', title: 'Volvo EC210 BLC', priceEur: 23500, pricingTypeEn: 'fixed_price',
  vatExcluded: true, conditionEn: 'used', operatingHours: 18736, year: 2005, countryCode: 'FR',
  sourceUrl: 'https://www.werktuigen.nl/volvo-ec210+blc/wt-234-86077', ...patch,
});
const base = { rows: [nlRow()] };
const expectedInput = { category: 'excavators', pricingFilter: 'fixed_price_only', maxItems: 5, includeDetails: true };
const multi = { rows: Array.from({ length: 5 }, (_, i) => nlRow({ listingId: String(1000 + i) })) };
const changed = { rows: [nlRow({ priceEur: 21500 })] };

const run = (opts = {}) => simulate({ ...base, ...opts });
const baseline = run();
const week = (opts = {}) => run({ stored: baseline.stored, ...opts });

test('Exact Actor input, single start and first scheduled baseline', () => {
  assert.deepEqual(baseline.inputSent, expectedInput);
  assert.equal(baseline.result.baseline, true);
  assert.equal(baseline.stored.weekly.rows.length, 1);
  assert.equal(baseline.polls, 2);
});

test('Manual previews never overwrite stored baseline or trigger delivery', () => {
  for (const mode of ['manual', 'test', 'production']) {
    const r = week({ ...changed, manual: true, mode });
    assert.equal(r.brief.scheduled, false);
    assert.equal(r.trace.at(-1), 'Preview only');
    assert.deepEqual(r.stored, baseline.stored);
  }
});

test('Reject invalid maxItems before paid start', () => {
  for (const bad of ['0', '-1', '201', '1.5', 'null']) {
    const trace = [];
    assert.throws(() => run({ trace, edit: s => s.replace('"maxItems": 5', '"maxItems": ' + bad) }), /1 to 200/);
    assert.ok(!trace.includes('Start ' + S));
  }
});

test('Five-row batch stays in one HTTP response and strips untrusted fields/URLs', () => {
  const r = run(multi);
  assert.equal(r.trace.filter(x => x === 'Start ' + S).length, 1);
  assert.equal(r.result.sampleSize, 5);
  const badUrl = run({ alter: (name, p) => { if (name === 'Read ' + S) p.body = p.body.map(x => ({ ...x, sourceUrl: 'https://evil.example/x', secretNote: 'PRIVATE_LEAK' })); } });
  assert.equal(badUrl.stored.weekly.rows[0].sourceUrl, null);
  assert.doesNotMatch(JSON.stringify([badUrl.stored, badUrl.brief]), /PRIVATE_LEAK|evil\.example/);
});

test('Terminal failure, 40-poll cap and bad dataset stop without saving or restarting', () => {
  for (const st of ['FAILED', 'ABORTED', 'TIMED-OUT']) {
    const trace = [];
    assert.throws(() => week({ statuses: [st], trace }), /No restart/);
    assert.equal(trace.filter(x => x === 'Start ' + S).length, 1);
  }
  assert.throws(() => week({ statuses: ['RUNNING'] }), /40 status/);
  for (const bad of [[], [base.rows[0], base.rows[0]], [{ ...base.rows[0], listingId: null }]]) {
    assert.throws(() => week({ rows: bad }), /dataset|estateId|listingId/);
  }
});

test('Confirmed EUR fixed-price drop computes cents and percentage accurately', () => {
  const r = week(changed);
  assert.equal(r.result.drops.length, 1);
  assert.equal(r.result.drops[0].decreaseEur, 2000);
  assert.equal(r.result.drops[0].countryCode, 'FR');
});
test('All-null price batch aborts and preserves previous baseline', () => {
  const trace = [];
  assert.throws(() => week({ rows: [nlRow({ priceEur: null })], trace }), /zero priced/);
  assert.ok(!trace.includes('Save on schedule'));
});
test('Unsupported category, pricingFilter, or non-boolean includeDetails blocks paid Start NL', () => {
  for (const edit of [
    s => s.replace('excavators', 'bad_cat'),
    s => s.replace('fixed_price_only', 'bad_filter'),
    s => s.replace('"includeDetails": true', '"includeDetails": "true"')
  ]) {
    const trace = [];
    assert.throws(() => run({ trace, edit }), /Invalid|includeDetails/);
    assert.ok(!trace.includes('Start NL'));
  }
});
test('Auction bid, VAT flip, and hour-meter rollback go to manual review', () => {
  for (const patch of [{ pricingTypeEn: 'auction_bid' }, { vatExcluded: false }, { operatingHours: 12000 }]) {
    const r = week({ rows: [nlRow({ priceEur: 19000, ...patch })] }).result;
    assert.equal(r.drops.length, 0);
    assert.equal(r.review.length, 1);
  }
});

let failures = 0;
for (const [title, fn] of tests) {
  try { fn(); console.log('PASS', title); }
  catch (err) { failures++; console.error('FAIL', title, err.message); }
}
console.log((tests.length - failures) + '/' + tests.length + ' checks passed | ' + nodes.size + ' nodes | ' + scripts.size + ' Code scripts | HTTP mocked');
if (failures) process.exitCode = 1;
