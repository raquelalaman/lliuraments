import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TOOLS } from "./tools.js";
import { callModel } from "./llm.js";

// Resolve the settings file relative to this module, not the current directory.
const settingsPath = join(dirname(fileURLToPath(import.meta.url)), "..", "settings.env");

/**
 * Reads cli/settings.env and stores each VARIABLE=value pair in process.env.
 * Blank lines and lines starting with # are ignored; surrounding quotes are stripped.
 */
export function loadEnvSettings() {
  const content = readFileSync(settingsPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) continue;
    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) continue;
    const key = line.slice(0, separatorIndex).trim();
    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

loadEnvSettings();
console.log("Lliuraments CLI");

const SYSTEM_MESSAGE = {
  role: "system",
  content:
    "You are an assistant for a teacher using a command-line tool about assignment deliveries. The user may write in Catalan, Spanish, or English. Always answer in the same language as the user. You cannot access the data directly. You can only request the available functions. Use function calling when you need information about students, their deliveries or their pending assignments. Never invent data.",
};

const userMessage = process.argv.slice(2).join(" ");
if (userMessage === "") {
  console.log('Usage: npm start -- "question"');
  process.exit(1);
}
console.log("USER MESSAGE");
console.log(userMessage);

const messages = [
  SYSTEM_MESSAGE,
  { role: "user", content: userMessage },
];

// Function calling loop: at most MAX_MODEL_CALLS requests to the model.
const MAX_MODEL_CALLS = 5;
let finalAnswer = null;

for (let call = 1; call <= MAX_MODEL_CALLS; call += 1) {
  const message = await callModel(messages);

  if (!message.tool_calls) {
    if (!message.content) {
      console.error(
        "EMPTY MODEL RESPONSE: no text and no tool calls. If FINISH REASON is length, raise MAX_TOKENS.",
      );
      process.exit(1);
    }
    finalAnswer = message.content;
    break;
  }

  // Append the assistant message exactly as it arrived, once.
  messages.push(message);

  for (const toolCall of message.tool_calls) {
    const name = toolCall.function.name;
    const rawArguments = toolCall.function.arguments;

    console.log("TOOL CALL DETECTED");
    console.log(name);
    console.log(rawArguments);

    let args;
    try {
      args = JSON.parse(rawArguments);
    } catch {
      args = { error: "invalid JSON arguments" };
    }

    let result;
    if (!(name in TOOLS)) {
      result = { error: "unknown function" };
    } else {
      result = TOOLS[name](args);
    }

    console.log("FUNCTION EXECUTED");
    console.log(JSON.stringify(result, null, 2));

    messages.push({
      role: "tool",
      tool_call_id: toolCall.id,
      content: JSON.stringify(result),
    });

    console.log("TOOL RESULT SENT BACK TO MODEL");
  }
}

if (finalAnswer === null) {
  console.error(
    `MODEL CALL LIMIT REACHED: no final answer after ${MAX_MODEL_CALLS} calls.`,
  );
  process.exit(1);
}

console.log("FINAL MODEL RESPONSE");
console.log(finalAnswer);