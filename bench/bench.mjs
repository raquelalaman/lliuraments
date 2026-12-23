#!/usr/bin/env node
// Model benchmark: measures tokens per second and answer correctness for a
// list of chat-completions models. Run from the repository root with:
//   node bench/bench.mjs
//
// It reads the API settings from cli/settings.env, optionally adds a local
// model from bench/local.env, sends the same requests to every model one at a
// time, prints a progress line per request, shows a summary table and writes
// the results to bench/results.json. No keys or URLs are stored in the output.

import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Resolve paths relative to this file, not to the current working directory.
const SETTINGS_PATH = fileURLToPath(new URL("../cli/settings.env", import.meta.url));
const LOCAL_ENV_PATH = fileURLToPath(new URL("./local.env", import.meta.url));
const RESULTS_PATH = fileURLToPath(new URL("./results.json", import.meta.url));

// Per-request timeout in milliseconds.
const REQUEST_TIMEOUT_MS = 180_000;

// The story prompt used three times to measure speed.
const STORY_PROMPT = "Write a story of about 200 words about a lighthouse keeper.";

// The three correctness questions, each checked against a substring.
const CORRECTNESS_QUESTIONS = [
  {
    prompt: "What is 17 times 23? Answer with the number only.",
    match: (answer) => answer.includes("391"),
  },
  {
    prompt:
      "A class has 28 students. Three quarters of them handed in the assignment, and 5 of those were late. How many handed it in on time? Answer with the number only.",
    match: (answer) => answer.includes("16"),
  },
  {
    prompt:
      "If March 14 is a Friday, what day of the week is March 31 of the same year? Answer with the day only.",
    match: (answer) => answer.toLowerCase().includes("monday"),
  },
];

/**
 * Parse a simple KEY=VALUE env file into an object. Surrounding single or
 * double quotes are stripped from the values. Blank lines and comments are
 * ignored.
 *
 * @param {string} text the raw file content.
 * @returns {Record<string, string>} the parsed key/value pairs.
 */
function parseEnv(text) {
  const result = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) {
      continue;
    }
    const separator = line.indexOf("=");
    if (separator === -1) {
      continue;
    }
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    // Strip one layer of matching quotes.
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

/**
 * Send one chat-completions request and return the assistant text, the
 * completion token count and the elapsed seconds. Throws on HTTP errors,
 * timeouts or connection failures.
 *
 * @param {{ baseUrl: string, apiKey: string, model: string }} target the model endpoint.
 * @param {string} prompt the user message.
 * @returns {Promise<{ text: string, completionTokens: number, seconds: number }>}
 */
async function requestCompletion(target, prompt) {
  const headers = { "Content-Type": "application/json" };
  if (target.apiKey) {
    headers["Authorization"] = `Bearer ${target.apiKey}`;
  }

  const body = {
    model: target.model,
    messages: [{ role: "user", content: prompt }],
    temperature: 0,
    max_tokens: 1500,
    stream: false,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const startedAt = Date.now();
  try {
    const response = await fetch(target.baseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`HTTP ${response.status}${text ? `: ${text.slice(0, 120)}` : ""}`);
    }
    const data = await response.json();
    const seconds = (Date.now() - startedAt) / 1000;
    const text = data.choices?.[0]?.message?.content ?? "";
    const completionTokens = data.usage?.completion_tokens ?? 0;
    return { text, completionTokens, seconds };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Remove any <think>...</think> reasoning blocks from an answer.
 *
 * @param {string} text the raw model answer.
 * @returns {string} the answer without thinking blocks.
 */
function stripThinkBlocks(text) {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

/**
 * Compute the median of a list of numbers.
 *
 * @param {number[]} values.
 * @returns {number} the median.
 */
function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }
  return sorted[middle];
}

/**
 * Round to one decimal place.
 *
 * @param {number} value.
 * @returns {number}
 */
function round1(value) {
  return Math.round(value * 10) / 10;
}

/**
 * Turn a thrown error into a short one-line message. A refused connection is
 * reported as "server not reachable".
 *
 * @param {unknown} error.
 * @returns {string}
 */
function describeError(error) {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();

  // Timeout triggered by the AbortController.
  if (error && error.name === "AbortError") {
    return "request timed out";
  }

  // Connection refused: fetch wraps the cause, so check both the error and
  // its cause for the ECONNREFUSED code.
  const code = error && error.code;
  const causeCode = error && error.cause && error.cause.code;
  if (code === "ECONNREFUSED" || causeCode === "ECONNREFUSED") {
    return "server not reachable";
  }
  if (lower.includes("econnrefused") || lower.includes("fetch failed")) {
    return "server not reachable";
  }
  if (lower.includes("abort")) {
    return "request timed out";
  }
  return message.slice(0, 120);
}

/**
 * Benchmark a single model: three speed runs, then three correctness runs.
 *
 * @param {{ model: string, baseUrl: string, apiKey: string, where: string }} target.
 * @returns {Promise<object>} the result row for this model.
 */
async function benchmarkModel(target) {
  const row = {
    model: target.model,
    where: target.where,
    tokensPerSecond: null,
    runs: [],
    correct: 0,
    total: CORRECTNESS_QUESTIONS.length,
    error: "",
  };

  // Keep the first request-level failure to report in the row.
  let firstError = "";

  // Speed: three identical story requests, one after another.
  const speeds = [];
  let speedFailed = false;
  for (let i = 0; i < 3; i += 1) {
    process.stdout.write(`[${target.model}] speed run ${i + 1}/3 ... `);
    try {
      const { completionTokens, seconds } = await requestCompletion(target, STORY_PROMPT);
      const tokensPerSecond = seconds > 0 ? completionTokens / seconds : 0;
      speeds.push(tokensPerSecond);
      row.runs.push(round1(tokensPerSecond));
      process.stdout.write(`${round1(tokensPerSecond)} tok/s\n`);
    } catch (error) {
      speedFailed = true;
      if (!firstError) {
        firstError = describeError(error);
      }
      process.stdout.write(`error: ${firstError}\n`);
      break;
    }
  }
  if (!speedFailed && speeds.length > 0) {
    row.tokensPerSecond = round1(median(speeds));
  }

  // Correctness: one request per question.
  for (let i = 0; i < CORRECTNESS_QUESTIONS.length; i += 1) {
    const question = CORRECTNESS_QUESTIONS[i];
    process.stdout.write(`[${target.model}] correctness ${i + 1}/${CORRECTNESS_QUESTIONS.length} ... `);
    try {
      const { text } = await requestCompletion(target, question.prompt);
      const answer = stripThinkBlocks(text);
      const isCorrect = question.match(answer);
      if (isCorrect) {
        row.correct += 1;
      }
      process.stdout.write(`${isCorrect ? "correct" : "wrong"}\n`);
    } catch (error) {
      if (!firstError) {
        firstError = describeError(error);
      }
      process.stdout.write(`error: ${firstError}\n`);
    }
  }

  row.error = firstError;
  return row;
}

/**
 * Print the final summary table.
 *
 * @param {object[]} rows the result rows.
 */
function printTable(rows) {
  const headers = ["model", "where", "tokens/s", "correct", "error"];
  const cells = rows.map((row) => [
    row.model,
    row.where,
    row.tokensPerSecond === null ? "-" : row.tokensPerSecond.toFixed(1),
    `${row.correct}/${row.total}`,
    row.error || "-",
  ]);

  const widths = headers.map((header, column) =>
    Math.max(header.length, ...cells.map((cell) => cell[column].length))
  );

  const formatRow = (values) =>
    values.map((value, column) => value.padEnd(widths[column])).join("  ");

  console.log("");
  console.log(formatRow(headers));
  console.log(widths.map((width) => "-".repeat(width)).join("  "));
  for (const cell of cells) {
    console.log(formatRow(cell));
  }
}

async function main() {
  // 1. Read the shared API settings.
  let settings;
  try {
    settings = parseEnv(await readFile(SETTINGS_PATH, "utf8"));
  } catch {
    console.error(`Missing settings file: ${SETTINGS_PATH}`);
    process.exit(1);
  }

  const baseUrl = settings.OPENAI_BASE_URL ?? "";
  const apiKey = settings.OPENAI_API_KEY ?? "";
  if (!apiKey) {
    console.error("Missing key: write your IETI key in cli/settings.env (OPENAI_API_KEY)");
    process.exit(1);
  }

  // 2. Build the model list.
  const models = [
    { model: "active-model", baseUrl, apiKey, where: "course server" },
    { model: "deepseek-flash", baseUrl, apiKey, where: "course server" },
  ];

  if (existsSync(LOCAL_ENV_PATH)) {
    const local = parseEnv(await readFile(LOCAL_ENV_PATH, "utf8"));
    models.push({
      model: local.LOCAL_MODEL ?? "",
      baseUrl: local.LOCAL_BASE_URL ?? "",
      apiKey: local.LOCAL_API_KEY ?? "",
      where: local.LOCAL_WHERE ?? "",
    });
  }

  // 3. Benchmark each model, one after another.
  const rows = [];
  for (const target of models) {
    rows.push(await benchmarkModel(target));
  }

  // 5. Show the summary table.
  printTable(rows);

  // 6. Persist the results (no keys, no URLs).
  const output = {
    date: new Date().toISOString(),
    models: rows.map((row) => ({
      model: row.model,
      where: row.where,
      tokensPerSecond: row.tokensPerSecond,
      runs: row.runs,
      correct: row.correct,
      total: row.total,
      error: row.error,
    })),
  };
  await writeFile(RESULTS_PATH, `${JSON.stringify(output, null, 2)}\n`, "utf8");
  console.log(`\nResults written to ${RESULTS_PATH}`);
}

main().catch((error) => {
  console.error(describeError(error));
  process.exit(1);
});
