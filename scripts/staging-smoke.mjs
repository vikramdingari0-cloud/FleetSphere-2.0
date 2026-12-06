/**
 * Staging / Local Production Readiness Smoke Script.
 * Verifies health liveness/readiness, Helmet security headers, and authentication enforcement on protected routes.
 * Usage: API_BASE_URL=http://localhost:5000/api/v1 node scripts/staging-smoke.mjs
 */
const baseUrl = (process.env.API_BASE_URL || 'http://localhost:5000/api/v1').replace(/\/$/, '');

async function assertEndpoint(path, expectedStatus, checkFn = null) {
  const res = await fetch(`${baseUrl}${path}`);
  if (res.status !== expectedStatus) {
    throw new Error(`Expected ${path} -> ${expectedStatus}, got ${res.status}`);
  }
  if (checkFn) {
    await checkFn(res);
  }
  console.log(`PASS ${path} (${res.status})`);
}

async function run() {
  await assertEndpoint('/health/live', 200, async (res) => {
    if (res.headers.get('x-content-type-options') !== 'nosniff') {
      throw new Error('Missing Helmet X-Content-Type-Options: nosniff header');
    }
    if (res.headers.get('x-powered-by')) {
      throw new Error('X-Powered-By header must be suppressed');
    }
  });
  await assertEndpoint('/health/ready', 200);
  await assertEndpoint('/vehicles', 401);
  await assertEndpoint('/audit-logs', 401);
  console.log('Staging smoke verification passed.');
}

run().catch((err) => {
  console.error('Staging smoke check failed:', err.message);
  process.exit(1);
});
