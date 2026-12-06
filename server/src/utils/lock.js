/**
 * In-process async keyed mutex for serializing conflicting reservations
 * on shared resources (e.g., vehicleId, driverId) in addition to DB transactions.
 * Keys are sorted deterministically before acquiring to prevent deadlocks.
 */
const keyQueues = new Map();

async function acquireSingleLock(key) {
  const previous = keyQueues.get(key) || Promise.resolve();
  let releaseFn;
  const current = new Promise((resolve) => {
    releaseFn = resolve;
  });
  const chained = previous.then(() => current);
  keyQueues.set(key, chained);

  await previous;

  return () => {
    releaseFn();
    if (keyQueues.get(key) === chained) {
      keyQueues.delete(key);
    }
  };
}

export async function withResourceLocks(keys, fn) {
  const uniqueSorted = [...new Set(keys.filter(Boolean).map(String))].sort();
  const releases = [];
  try {
    for (const key of uniqueSorted) {
      releases.push(await acquireSingleLock(key));
    }
    return await fn();
  } finally {
    for (let i = releases.length - 1; i >= 0; i -= 1) {
      releases[i]();
    }
  }
}
