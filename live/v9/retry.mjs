import { setTimeout as wait } from "node:timers/promises";

// Public audit reads only. Never retry a signature, evidence or receipt mismatch.
export async function horizonRead(check, sleep = wait) {
  const delays = [3000, 12000, 45000];
  for (let i = 0; ; i++) {
    try {
      return await check();
    } catch (err) {
      if (
        i >= delays.length ||
        !/^Horizon(?: unavailable:)? (429|502|503|504)$/.test(err.message)
      )
        throw err;
      await sleep(delays[i]);
    }
  }
}
