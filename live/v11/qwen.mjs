import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { weights, prompt, parse } from "../v7/engine.mjs";
export async function qwen(file) {
  const hash = createHash("sha256");
  for await (const b of createReadStream(file)) hash.update(b);
  if (hash.digest("hex") !== weights) throw Error("Unexpected Qwen model file");
  const { getLlama, LlamaChatSession } =
    await import("../v7/node_modules/node-llama-cpp/dist/index.js");
  const llama = await getLlama({ build: "never" });
  const model = await llama.loadModel({ modelPath: file });
  const ctx = await model.createContext({ contextSize: 1024, threads: 3 });
  const seq = ctx.getSequence();
  return {
    dispose: () => llama.dispose(),
    async predict(note) {
      await seq.clearHistory();
      const chat = new LlamaChatSession({ contextSequence: seq });
      const raw = await chat.prompt(prompt(note), {
        temperature: 0,
        maxTokens: 8,
      });
      return parse(raw) === "STOP";
    },
  };
}
