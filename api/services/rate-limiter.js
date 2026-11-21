// FIFO reservations; all requests from this instance use the same clock/window.
export function createRateLimiter({
  maxRequests = 50,
  windowMs = 5000,
  now = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const timestamps = [];
  let queue = Promise.resolve();

  return function acquire() {
    const reservation = queue.then(async () => {
      while (true) {
        const current = now();
        while (timestamps.length && timestamps[0] <= current - windowMs) {
          timestamps.shift();
        }
        if (timestamps.length < maxRequests) {
          timestamps.push(current);
          return;
        }
        await sleep(Math.max(1, timestamps[0] + windowMs - current));
      }
    });
    queue = reservation.catch(() => {}); // a failed reservation cannot block others
    return reservation;
  };
}

