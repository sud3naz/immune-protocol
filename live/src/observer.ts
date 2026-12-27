import { vault, watch } from "./sdk.js";
// Replace this example policy with an inference callback. Public order fields only.
export function predict(order: NonNullable<Awaited<ReturnType<typeof vault>>>) {
  return !order.funded || BigInt(order.amountStroops) > 500000n;
}
export async function observe(
  id: number,
  model: (
    o: Parameters<typeof predict>[0],
  ) => boolean | Promise<boolean> = predict,
  publish = false,
) {
  const order = await vault(id);
  if (!order || order.heldAt || order.done || Date.now() >= order.ready * 1000)
    throw Error("No open observation window");
  const stop = await model(Object.freeze({ ...order }));
  if (typeof stop !== "boolean") throw Error("Invalid decision");
  return { id, stop, receipt: publish ? await watch(id, stop) : null };
}
