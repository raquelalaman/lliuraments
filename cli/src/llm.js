import { TOOL_DEFINITIONS } from "./tools.js";

/**
 * Send the messages to the chat completions endpoint and return the
 * assistant message chosen by the model.
 *
 * The settings are read from process.env inside the function, because
 * app.js loads settings.env after the imports run.
 *
 * @param {Array<{role: string, content: string}>} messages the conversation.
 * @returns {Promise<object>} the message returned by the model.
 */
export async function callModel(messages) {
  const baseUrl = process.env.OPENAI_BASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  const temperature = process.env.TEMPERATURE;
  const maxTokens = process.env.MAX_TOKENS;

  if (!baseUrl) {
    throw new Error("OPENAI_BASE_URL is not set in cli/settings.env");
  }
  if (!model) {
    throw new Error("OPENAI_MODEL is not set in cli/settings.env");
  }

  const headers = { "Content-Type": "application/json" };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  const body = {
    model,
    messages,
    tools: TOOL_DEFINITIONS,
    tool_choice: "auto",
    temperature: Number(temperature),
    max_tokens: Number(maxTokens),
  };

  console.log("REQUEST SENT TO MODEL");
  console.log(JSON.stringify(body, null, 2));

  // OPENAI_BASE_URL is the full endpoint URL; no path is appended.
  const response = await fetch(baseUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Model request failed (${response.status}): ${text}`);
  }

  const data = await response.json();
  const message = data.choices[0].message;

  console.log("MODEL RESPONSE");
  console.log(JSON.stringify(message, null, 2));
  console.log("FINISH REASON");
  console.log(data.choices[0].finish_reason);

  return message;
}