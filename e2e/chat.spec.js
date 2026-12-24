const { test, expect } = require("@playwright/test");
const { spawn, spawnSync } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const APP_PORT = 18080;
const SMALL_LIMIT_APP_PORT = 18082;
const UPSTREAM_PORT = 18000;

let appProcess;
let smallLimitAppProcess;
let staticSiteProcess;
let staticSitePort;
let upstreamProcess;

test.beforeAll(async () => {
  const pagesBuild = spawnSync("python3", ["scripts/build-pages.py", "--output", "site"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (pagesBuild.status !== 0) {
    throw new Error(`Pages build failed: ${pagesBuild.stderr || pagesBuild.stdout}`);
  }

  upstreamProcess = await startProcess("node", ["e2e/mock-upstream.js"], {
    MOCK_UPSTREAM_HOST: "127.0.0.1",
    MOCK_UPSTREAM_PORT: String(UPSTREAM_PORT),
  }, "mock-upstream listening");

  appProcess = await startProcess("python3", ["server.py"], {
    HOST: "127.0.0.1",
    PORT: String(APP_PORT),
    UPSTREAM_BASE_URL: `http://127.0.0.1:${UPSTREAM_PORT}`,
    MODEL: "",
  }, `http://127.0.0.1:${APP_PORT}`);

  smallLimitAppProcess = await startProcess("python3", ["server.py"], {
    HOST: "127.0.0.1",
    PORT: String(SMALL_LIMIT_APP_PORT),
    UPSTREAM_BASE_URL: `http://127.0.0.1:${UPSTREAM_PORT}`,
    MODEL: "",
    MAX_REQUEST_BYTES: "20000",
  }, `http://127.0.0.1:${SMALL_LIMIT_APP_PORT}`);

  staticSitePort = await findFreePort();
  staticSiteProcess = await startProcess("python3", ["-u", "-m", "http.server", String(staticSitePort), "--bind", "127.0.0.1", "--directory", "site"], {}, "Serving HTTP");
});

test.afterAll(async () => {
  await stopProcess(appProcess);
  await stopProcess(smallLimitAppProcess);
  await stopProcess(staticSiteProcess);
  await stopProcess(upstreamProcess);
});

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("loads models and streams a chat response with live metrics", async ({ page }) => {
  await expect(page.locator("#apiStatus")).toContainText("Loaded 1 model");
  await expect(page.locator("#model")).toHaveValue("demo-model");

  await page.locator("#prompt").fill("hello browser");
  await page.locator("#sendBtn").click();

  await expect(page.locator(".msg.user").last()).toContainText("hello browser");
  await expect(page.locator(".msg.assistant").last()).toContainText("Hello from the browser test.");
  await expect(page.locator("#promptThroughput")).toContainText("tok/s");
  await expect(page.locator("#promptTokenCount")).not.toHaveText("--");
  await expect(page.locator("#decodeSpeed")).toContainText("tok/s");
  await expect(page.locator("#peakDecodeSpeed")).toContainText("tok/s");
  await expect(page.locator("#lowDecodeSpeed")).toContainText("tok/s");
  await expect(page.locator("#decodeDetailsContent")).toBeHidden();
  await page.locator("#decodeDetailsToggle").click();
  await expect(page.locator("#decodeDetailsContent")).toBeVisible();
  await expect(page.locator("#decodeChart")).toBeVisible();
  expect(await page.locator("#decodeChart").evaluate((canvas) => canvas.width > 0 && canvas.height > 0)).toBe(true);
  await expect(page.locator("#tokens")).toHaveText("5");
  await expect(page.locator("#wallTime")).toContainText("s");
});

test("GitHub Pages build connects directly to a user endpoint", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const configRequests = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/config")) configRequests.push(request.url());
  });

  await page.goto(`http://127.0.0.1:${staticSitePort}/`);
  await expect(page.locator("#apiStatus")).toContainText("Enter an API URL");

  await page.locator("#apiBaseUrl").fill(`http://127.0.0.1:${UPSTREAM_PORT}/v1/chat/completions`);
  await page.locator("#apiKey").fill("local-llama");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#model")).toHaveValue("local-llama-model");

  const requestPromise = page.waitForRequest(
    (request) => request.url() === `http://127.0.0.1:${UPSTREAM_PORT}/v1/chat/completions`
  );
  await page.locator("#prompt").fill("llama-live-metrics");
  await page.locator("#sendBtn").click();

  const request = await requestPromise;
  const payload = JSON.parse(request.postData() || "{}");
  expect(request.headers()["authorization"]).toBe("Bearer local-llama");
  expect(payload.upstream_base_url).toBeUndefined();
  expect(payload.upstream_api_key).toBeUndefined();
  expect(payload.timings_per_token).toBe(true);
  await expect(page.locator(".msg.assistant").last()).toContainText("llama timings.");
  await expect(page.locator("#decodeSpeed")).toHaveText("25.0 tok/s");
  expect(configRequests).toEqual([]);

  await expect(page.locator("#cancelBtn")).toBeDisabled();
  await page.locator("#prompt").fill("html-document-message");
  await page.locator("#sendBtn").click();
  const htmlReply = page.locator(".msg.assistant").last();
  await expect(htmlReply).toContainText("Online preview");
  await expect(htmlReply.getByRole("button", {name: "Preview"})).toBeVisible();

  await htmlReply.getByRole("button", {name: "Preview"}).click();
  await expect(page.locator("#previewModal")).toBeVisible();
  await expect(page.locator("#previewFrame")).toHaveAttribute("sandbox", "allow-scripts");
  await expect(page.frameLocator("#previewFrame").locator("#online-preview")).toHaveText("Online preview");
  await page.locator("#interactivePreviewBtn").click();
  await expect(page.locator("#previewFrame")).toHaveAttribute("sandbox", "allow-scripts allow-forms allow-modals allow-popups");
  await expect(page.frameLocator("#previewFrame").locator("#online-preview")).toHaveText("Online preview");
  await page.locator("#closePreviewBtn").click();
  await expect(page.locator("#previewModal")).toBeHidden();

  const downloadPromise = page.waitForEvent("download");
  await htmlReply.getByRole("button", {name: "Save"}).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^llm-speed-chat-answer-.*\.html$/);
  await context.close();
});

test("marks token metrics as provisional when an API does not return usage", async ({ page }) => {
  await page.locator("#prompt").fill("no-usage");
  await page.locator("#sendBtn").click();

  await expect(page.locator(".msg.assistant").last()).toContainText("Response without usage metadata.");
  await expect(page.locator("#promptThroughput")).toContainText("~");
  await expect(page.locator("#decodeSpeed")).toContainText("~");
  await expect(page.locator("#tokens")).toContainText("~");
  await expect(page.locator("#wallTime")).toContainText("s");
});

test("auto-detects vLLM and replaces live speed with the final decode rate", async ({ page }) => {
  const chatRequests = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/chat")) chatRequests.push(JSON.parse(request.postData() || "{}"));
  });

  await page.locator("#apiKey").fill("local-vllm");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#apiStatus")).toContainText("Loaded 1 model");
  await expect(page.locator("#model")).toHaveValue("local-vllm-model");

  await page.locator("#prompt").fill("local-live-metrics");
  await page.locator("#sendBtn").click();

  await expect(page.locator(".msg.assistant").last()).toContainText("Exact local");
  await expect(page.locator("#promptThroughput")).toContainText("tok/s");
  await expect(page.locator("#promptThroughput")).toContainText("~");
  await expect(page.locator("#tokens")).toHaveText("1");

  const wallBefore = await page.locator("#wallTime").textContent();
  await page.waitForTimeout(200);
  const wallAfter = await page.locator("#wallTime").textContent();
  expect(wallAfter).not.toBe(wallBefore);

  await expect(page.locator("#tokens")).toHaveText("2");
  await expect(page.locator("#decodeSpeed")).toContainText("tok/s");
  await expect(page.locator("#decodeSpeed")).not.toContainText("~");
  const liveDecodeRate = Number.parseFloat(await page.locator("#decodeSpeed").textContent());
  expect(liveDecodeRate).toBeGreaterThan(2);
  expect(liveDecodeRate).toBeLessThan(3);
  await expect(page.locator(".msg.assistant").last()).toContainText("Done.");
  const finalDecodeRate = Number.parseFloat(await page.locator("#decodeSpeed").textContent());
  expect(finalDecodeRate).toBeGreaterThan(2);
  expect(finalDecodeRate).toBeLessThan(2.5);
  expect(finalDecodeRate).toBeLessThan(liveDecodeRate);

  expect(chatRequests).toHaveLength(1);
  expect(chatRequests[0].return_token_ids).toBe(true);
  expect(chatRequests[0].stream_options).toEqual({include_usage: true});
});

test("auto-detects llama.cpp and uses its live server decode rate", async ({ page }) => {
  const requestPromise = page.waitForRequest((request) => request.url().endsWith("/chat"));

  await page.locator("#apiKey").fill("local-llama");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#model")).toHaveValue("local-llama-model");
  await expect(page.locator("#metricBackend option[value='auto']")).toHaveText("Auto-detected (llama.cpp)");

  await page.locator("#prompt").fill("llama-live-metrics");
  await page.locator("#sendBtn").click();

  const request = await requestPromise;
  const payload = JSON.parse(request.postData() || "{}");
  expect(payload.return_token_ids).toBe(true);
  expect(payload.timings_per_token).toBe(true);

  await expect(page.locator(".msg.assistant").last()).toContainText("llama");
  await expect(page.locator("#promptThroughput")).toHaveText("55.0 tok/s");
  await expect(page.locator("#tokens")).toHaveText("1");
  await expect(page.locator("#tokens")).toHaveText("2");
  await expect(page.locator("#decodeSpeed")).toHaveText("25.0 tok/s");

  await expect(page.locator("#tokens")).toHaveText("3");
  await expect(page.locator(".msg.assistant").last()).toContainText("Live.");
  await expect(page.locator("#decodeSpeed")).toHaveText("25.0 tok/s");
});

test("keeps llama.cpp's cumulative decode rate ahead of an MTP batch sample", async ({ page }) => {
  await page.locator("#apiKey").fill("local-llama");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#model")).toHaveValue("local-llama-model");

  await page.locator("#prompt").fill("llama-mtp-timings");
  await page.locator("#sendBtn").click();

  await expect(page.locator(".msg.assistant").last()).toContainText("MTP timing still same batch.");
  // The final verification batch is 120 tok/s (3 tokens / 25 ms), but the
  // current trend uses a 250 ms rolling window: 4 tokens / 75 ms = 53.3.
  await expect(page.locator("#decodeSpeed")).toHaveText("53.3 tok/s");
  await expect(page.locator("#peakDecodeSpeed")).toHaveText("53.3 tok/s");
  await expect(page.locator("#meanDecodeSpeed")).toHaveText("53.3 tok/s");
});

test("Universal framework suppresses local-only metric fields and falls back cleanly", async ({ page }) => {
  const requestPromise = page.waitForRequest((request) => request.url().endsWith("/chat"));

  await page.locator("#apiKey").fill("local-vllm");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#model")).toHaveValue("local-vllm-model");
  await page.locator("#metricBackend").selectOption("universal");
  await page.locator("#prompt").fill("local-live-metrics");
  await page.locator("#sendBtn").click();

  const request = await requestPromise;
  const payload = JSON.parse(request.postData() || "{}");
  expect(payload.return_token_ids).toBeUndefined();
  expect(payload.timings_per_token).toBeUndefined();
  expect(payload.return_progress).toBeUndefined();
  expect(payload.stream_options).toEqual({include_usage: true});

  await expect(page.locator(".msg.assistant").last()).toContainText("Done.");
  await expect(page.locator("#tokens")).toContainText("~");
  await expect(page.locator("#promptThroughput")).toContainText("~");
});

test("SGLang source requests exact continuous usage without unsupported token IDs", async ({ page }) => {
  const requestPromise = page.waitForRequest((request) => request.url().endsWith("/chat"));

  await page.locator("#metricBackend").selectOption("sglang");
  await page.locator("#prompt").fill("sglang-live-metrics");
  await page.locator("#sendBtn").click();

  const request = await requestPromise;
  const payload = JSON.parse(request.postData() || "{}");
  expect(payload.return_token_ids).toBeUndefined();
  expect(payload.stream_options).toEqual({include_usage: true, continuous_usage_stats: true});

  await expect(page.locator(".msg.assistant").last()).toContainText("SGLang");
  await expect(page.locator("#tokens")).toHaveText("1");
  await expect(page.locator("#promptThroughput")).toContainText("~");
  await expect(page.locator("#tokens")).toHaveText("2");
  await expect(page.locator("#decodeSpeed")).not.toContainText("~");
});

test("auto-detects Strata without model owner and sends compatible controls", async ({ page }) => {
  const requestPromise = page.waitForRequest((request) => request.url().endsWith("/chat"));

  await page.locator("#apiKey").fill("local-strata");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#model")).toHaveValue("local-strata-model");
  await expect(page.locator("#metricBackend option[value='auto']")).toHaveText("Auto-detected (Strata)");

  await page.locator("#reasoningEffort").selectOption("high");
  await page.locator("#advancedOptionsToggle").click();
  await page.locator("#thinkingBudgetDefault").uncheck();
  await page.locator("#thinkingBudget").fill("128");
  await page.locator("#topKDefault").uncheck();
  await expect(page.locator("#topK")).toHaveValue("40");
  await expect(page.locator("#topK")).toHaveAttribute("max", "64");
  await page.locator("#topPDefault").uncheck();
  await page.locator("#topP").fill("0.9");
  await page.locator("#minPDefault").uncheck();
  await page.locator("#minP").fill("0.05");
  await page.locator("#prompt").fill("strata-metrics");
  await page.locator("#sendBtn").click();

  const payload = JSON.parse((await requestPromise).postData() || "{}");
  expect(payload.stream_options).toEqual({include_usage: true});
  expect(payload.chat_template_kwargs).toEqual({enable_thinking: true});
  expect(payload.reasoning_effort).toBe("high");
  expect(payload.thinking_budget_tokens).toBe(128);
  expect(payload.top_k).toBe(40);
  expect(payload.top_p).toBe(0.9);
  expect(payload.min_p).toBe(0.05);
  expect(payload.return_token_ids).toBeUndefined();
  expect(payload.timings_per_token).toBeUndefined();
  expect(payload.return_progress).toBe(true);
  await expect(page.locator(".msg.assistant").last()).toContainText("Strata answer.");
  await expect(page.locator("#promptTokenCount")).toHaveText("12");
  await expect(page.locator("#promptThroughput")).toHaveText("60.0 tok/s");
  await expect(page.locator("#tokens")).toHaveText("5");
  await expect(page.locator("#decodeSpeed")).toHaveText("50.0 tok/s");
  await expect(page.locator(".reasoningContent").last()).toContainText("Considering this.");
});

test("Strata progress is measured and bursty SSE does not create decode spikes", async ({ page }) => {
  await page.locator("#apiKey").fill("local-strata");
  await page.locator("#connectBtn").click();
  await page.locator("#decodeDetailsToggle").click();
  await page.locator("#advancedOptionsToggle").click();
  await expect(page.locator("#samplingTime")).toHaveValue("0.2");
  await expect(page.locator("#samplingTime")).toHaveAttribute("min", "0.01");
  await expect(page.locator("#samplingTime")).toHaveAttribute("max", "60");
  await page.locator("#samplingTime").fill("0.001");
  await page.locator("#samplingTime").press("Tab");
  await expect(page.locator("#samplingTime")).toHaveValue("0.01");
  await page.locator("#samplingTime").fill("61");
  await page.locator("#samplingTime").press("Tab");
  await expect(page.locator("#samplingTime")).toHaveValue("60");
  await page.locator("#samplingTime").fill("0.2");
  await page.locator("#prompt").fill("strata-burst-metrics");
  await page.locator("#sendBtn").click();

  await expect(page.locator("#promptTokenCount")).toHaveText("40");
  await expect(page.locator("#promptThroughput")).toHaveText("100 tok/s");
  await expect(page.locator(".msg.assistant").last()).toContainText("and done.");
  await expect(page.locator("#promptThroughput")).toHaveText("80.0 tok/s");
  await expect(page.locator("#tokens")).toHaveText("60");
  await expect(page.locator("#decodeSpeed")).toHaveText("40.0 tok/s");
  await expect(page.locator("#decodeSampleCount")).not.toHaveText("0");
  const peak = Number.parseFloat((await page.locator("#peakDecodeSpeed").textContent()).replace("~", ""));
  expect(peak).toBeGreaterThan(0);
  expect(peak).toBeLessThan(200);
  expect(await page.locator("#decodeChart").evaluate((canvas) => canvas.width > 0 && canvas.height > 0)).toBe(true);
});

test("decode chart keeps scrolling while the response is still streaming", async ({ page }) => {
  await page.locator("#apiKey").fill("local-strata");
  await page.locator("#connectBtn").click();
  await page.locator("#decodeDetailsToggle").click();
  await page.locator("#prompt").fill("strata-live-chart");
  await page.locator("#sendBtn").click();

  await expect.poll(async () => Number(await page.locator("#decodeSampleCount").textContent()))
    .toBeGreaterThan(1);
  const firstFrame = await page.locator("#decodeChart").evaluate((canvas) => canvas.toDataURL());
  const firstCount = Number(await page.locator("#decodeSampleCount").textContent());
  await expect.poll(async () => Number(await page.locator("#decodeSampleCount").textContent()))
    .toBeGreaterThan(firstCount);
  const nextFrame = await page.locator("#decodeChart").evaluate((canvas) => canvas.toDataURL());

  expect(nextFrame).not.toBe(firstFrame);
  await expect(page.locator("#cancelBtn")).toBeEnabled();
});

test("long streams append live text and format Markdown once at completion", async ({ page }) => {
  await page.locator("#prompt").fill("large-markdown-stream");
  await page.locator("#sendBtn").click();
  const body = page.locator(".msg.assistant").last().locator(".messageBody");
  await expect(body).toContainText("Stream heading");
  await expect(body).toContainText("more text");
  expect(await body.evaluate((node) => node.childNodes.length)).toBe(1);
  await expect(body.locator("h2")).toHaveText("Stream heading");
  await expect(body.locator("strong")).toHaveText("bold finish");
});

test("advanced sampling control fits a mobile viewport", async ({ page }) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.locator("#advancedOptionsToggle").click();
  await expect(page.locator("#samplingTime")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("GitHub Pages detects Strata when its health endpoint lacks CORS", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${staticSitePort}/`);
  await page.locator("#apiBaseUrl").fill(`http://127.0.0.1:${UPSTREAM_PORT}/v1`);
  await page.locator("#apiKey").fill("local-strata");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#model")).toHaveValue("local-strata-model");
  await expect(page.locator("#metricBackend option[value='auto']")).toHaveText("Auto-detected (Strata)");
  await context.close();
});

test("Strata can be selected manually when health detection is unavailable", async ({ page }) => {
  await expect(page.locator("#metricBackend option[value='auto']")).toHaveText("Auto-detected (Universal)");
  await page.locator("#metricBackend").selectOption("strata");
  await expect(page.locator("#topK")).toHaveAttribute("min", "1");
  await page.locator("#prompt").fill("strata-metrics");
  await page.locator("#sendBtn").click();
  await expect(page.locator(".msg.assistant").last()).toContainText("Strata answer.");
});

test("uses ExLlama endpoint capabilities even with the Universal metrics override", async ({ page }) => {
  const requestPromise = page.waitForRequest((request) => request.url().endsWith("/chat"));

  await page.locator("#apiKey").fill("local-exllama");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#model")).toHaveValue("local-exllama-model");
  await expect(page.locator("#metricBackend option[value='auto']")).toHaveText("Auto-detected (ExLlama)");
  await page.locator("#metricBackend").selectOption("universal");
  await page.locator("#reasoningEffort").selectOption("auto");
  await page.locator("#prompt").fill("exl3-live-metrics");
  await page.locator("#sendBtn").click();

  const payload = JSON.parse((await requestPromise).postData() || "{}");
  expect(payload.enable_thinking).toBe(true);
  expect(payload.chat_template_kwargs).toBeUndefined();
  await expect(page.locator(".msg.assistant").last()).toContainText("ExLlama metrics.");
  await expect(page.locator("#promptThroughput")).toHaveText("48.0 tok/s");
  await expect(page.locator("#decodeSpeed")).toHaveText("20.0 tok/s");
  await expect(page.locator("#tokens")).toHaveText("3");
});

test("detects Muse Glimmer from vLLM metadata and uses its supported reasoning controls", async ({ page }) => {
  await page.locator("#apiKey").fill("local-muse");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#model")).toHaveValue("muse-alias");

  const effort = page.locator("#reasoningEffort");
  const off = effort.locator('option[value="off"]');
  await expect(off).toHaveJSProperty("disabled", true);
  await expect(off).toHaveText("Off (unavailable)");
  await expect(effort).toHaveValue("auto");

  await page.locator("#model").fill("local-vllm-model");
  await expect(off).toHaveJSProperty("disabled", false);
  await expect(effort).toHaveValue("off");
  await page.locator("#model").fill("muse-alias");
  await page.locator("#metricBackend").selectOption("universal");

  for (const selection of ["auto", "low", "medium", "high", "xhigh"]) {
    await expect(page.locator("#cancelBtn")).toBeDisabled();
    await effort.selectOption(selection);
    const request = page.waitForRequest((req) => req.url().endsWith("/chat"));
    await page.locator("#prompt").fill("vllm-reasoning-message");
    await page.locator("#sendBtn").click();
    const payload = (await request).postDataJSON();
    expect(payload.enable_thinking).toBeUndefined();
    expect(payload.chat_template_kwargs).toBeUndefined();
    expect(payload.reasoning_effort).toBe(selection === "auto" ? undefined : selection);
  }
  await expect(page.locator(".reasoningContent").last()).toContainText("vLLM thought one.");
});

test("gives every message copy and save actions, with retry on user messages", async ({ page }) => {
  await page.locator("#prompt").fill("hello browser");
  await page.locator("#sendBtn").click();
  await expect(page.locator(".msg.assistant").last()).toContainText("Hello from the browser test.");
  await expect(page.locator("#cancelBtn")).toBeDisabled();

  const userMessage = page.locator(".msg.user").last();
  const assistantMessage = page.locator(".msg.assistant").last();
  await expect(userMessage.getByRole("button", {name: "Copy"})).toBeVisible();
  await expect(userMessage.getByRole("button", {name: "Save"})).toBeVisible();
  await expect(userMessage.getByRole("button", {name: "Retry"})).toBeVisible();
  await expect(assistantMessage.getByRole("button", {name: "Copy"})).toBeVisible();
  await expect(assistantMessage.getByRole("button", {name: "Save"})).toBeVisible();
  await expect(userMessage.getByRole("button", {name: "Copy"})).toHaveText("\u29c9");
  await expect(userMessage.getByRole("button", {name: "Save"})).toHaveText("\u21e9");
  await expect(userMessage.getByRole("button", {name: "Retry"})).toHaveText("\u21bb");

  const downloadPromise = page.waitForEvent("download");
  await assistantMessage.getByRole("button", {name: "Save"}).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^llm-speed-chat-answer-.*\.md$/);

  await userMessage.getByRole("button", {name: "Retry"}).click();
  await expect(page.locator(".msg.user")).toHaveCount(2);
  await expect(page.locator(".msg.assistant")).toHaveCount(2);
});

test("sends with Enter while Shift+Enter keeps a newline", async ({ page }) => {
  await page.locator("#prompt").fill("first line");
  await page.locator("#prompt").press("Shift+Enter");
  await page.locator("#prompt").type("second line");
  await expect(page.locator("#prompt")).toHaveValue("first line\nsecond line");
  await page.locator("#prompt").press("Enter");

  await expect(page.locator(".msg.user").last()).toContainText("first line");
  await expect(page.locator(".msg.user").last()).toContainText("second line");
});

test("aligns the composer action stack to the text box", async ({ page }) => {
  const promptBox = await page.locator("#prompt").boundingBox();
  const actionBox = await page.locator(".composerActions").boundingBox();

  expect(promptBox).not.toBeNull();
  expect(actionBox).not.toBeNull();
  expect(Math.abs(promptBox.y - actionBox.y)).toBeLessThanOrEqual(1);
  expect(Math.abs((promptBox.y + promptBox.height) - (actionBox.y + actionBox.height))).toBeLessThanOrEqual(1);
});

test("keeps connection controls level and generation settings expanded", async ({ page }) => {
  const apiInput = await page.locator("#apiBaseUrl").boundingBox();
  const detectButton = await page.locator("#connectBtn").boundingBox();
  const status = await page.locator("#apiStatus").boundingBox();

  expect(apiInput).not.toBeNull();
  expect(detectButton).not.toBeNull();
  expect(status).not.toBeNull();
  expect(Math.abs(apiInput.y - detectButton.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(apiInput.height - detectButton.height)).toBeLessThanOrEqual(1);
  expect(status.y + status.height).toBeLessThanOrEqual(apiInput.y);
  await expect(page.locator("details")).toHaveCount(0);
  await expect(page.locator(".advancedGrid")).toBeVisible();
});

test("switches the interface between English and Chinese without exposing the model path in the header", async ({ page }) => {
  await expect(page.locator("#modelName")).toHaveCount(0);
  await expect(page.locator("#title")).toHaveText("LLM Speed Chat");
  await expect(page.getByRole("link", {name: "github.com/weicj/LLM-Speed-Chat"})).toHaveAttribute(
    "href",
    "https://github.com/weicj/LLM-Speed-Chat"
  );
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator("#themeButton")).toHaveAccessibleName("Enable dark mode");
  await page.locator("#themeButton").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("#themeButton")).toHaveAccessibleName("Enable light mode");
  await page.locator("#themeButton").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await page.locator("#languageButton").click();
  await page.locator("#languageMenu [data-language='zh']").click();
  await expect(page.locator("#intro")).toContainText("连接任意");
  await expect(page.locator("#sendBtn")).toHaveText("发送");
  await expect(page.locator("#thinkingBudget")).toHaveAttribute("title", "输入 0 表示无限推理");

  await page.locator("#languageButton").click();
  await page.locator("#languageMenu [data-language='en']").click();
  await expect(page.locator("#sendBtn")).toHaveText("Send");
  await expect(page.locator("#themeButton")).toHaveAccessibleName("Enable dark mode");
});

test("uses an unlimited thinking budget when enabled with zero", async ({ page }) => {
  await page.locator("#reasoningEffort").selectOption("auto");
  await page.locator("#advancedOptionsToggle").click();
  await page.locator("#thinkingBudgetDefault").uncheck();
  await page.locator("#thinkingBudget").fill("0");
  await page.locator("#prompt").fill("thinking-unlimited");
  await page.locator("#sendBtn").click();

  await expect(page.locator(".msg.assistant").last()).toContainText("Thinking budget: -1");
  await expect(page.locator(".msg.assistant").last()).toContainText("template thinking: true");
});

test("explicitly disables template thinking when reasoning effort is off", async ({ page }) => {
  await expect(page.locator("#reasoningEffort")).toHaveValue("off");
  await page.locator("#prompt").fill("thinking-disabled");
  await page.locator("#sendBtn").click();

  await expect(page.locator(".msg.assistant").last()).toContainText("Template thinking: false");
});

for (const transport of ["proxy", "direct"]) {
  test(`retries a Mistral template rejection once and remembers the model (${transport})`, async ({ page }) => {
    if (transport === "direct") {
      await page.goto(`http://127.0.0.1:${staticSitePort}/`);
      await page.locator("#apiBaseUrl").fill(`http://127.0.0.1:${UPSTREAM_PORT}/v1`);
    }
    await page.locator("#apiKey").fill("local-vllm");
    await page.locator("#connectBtn").click();
    await expect(page.locator("#model")).toHaveValue("local-vllm-model");
    const requests = [];
    const path = transport === "direct" ? "/v1/chat/completions" : "/chat";
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().endsWith(path)) requests.push(request.postDataJSON());
    });

    await page.locator("#prompt").fill("mistral-template");
    await page.locator("#sendBtn").click();
    await expect(page.locator(".msg.assistant")).toHaveCount(1);
    await expect(page.locator(".msg.assistant")).toContainText("Hello from the browser test.");
    expect(requests).toHaveLength(2);
    expect(requests[0]).toEqual({...requests[1], chat_template_kwargs: {enable_thinking: false}});
    expect(requests[1]).not.toHaveProperty("chat_template_kwargs");
    expect(requests[1].return_token_ids).toBe(true);

    await page.locator("#reasoningEffort").selectOption("high");
    await page.locator("#prompt").fill("recall-last-user");
    await page.locator("#sendBtn").click();
    await expect(page.locator(".msg.assistant").last()).toContainText("Earlier you said: mistral-template");
    expect(requests).toHaveLength(3);
    expect(requests[2].messages).toHaveLength(3);
    expect(requests[2]).not.toHaveProperty("chat_template_kwargs");
    expect(requests[2].reasoning_effort).toBe("high");

    await page.locator("#model").fill("another-model");
    await page.locator("#prompt").fill("thinking-disabled");
    await page.locator("#sendBtn").click();
    await expect(page.locator(".msg.assistant").last()).toContainText("Template thinking: true");
  });
}

test("preserves other template errors without resending the prompt", async ({ page }) => {
  let attempts = 0;
  await page.route("**/chat", (route) => {
    attempts++;
    return route.fulfill({status: 400, json: {error: {param: "chat_template", message: "Invalid chat_template"}}});
  });
  await expect(page.locator("#model")).toHaveValue("demo-model");
  await page.locator("#prompt").fill("test template error");
  await page.locator("#sendBtn").click();
  await expect(page.locator(".msg.assistant.err")).toContainText("Invalid chat_template");
  await expect(page.locator("#prompt")).toHaveValue("test template error");
  expect(attempts).toBe(1);
});

test("keeps streamed reasoning in its own five-line scrolling bubble", async ({ page }) => {
  await page.locator("#reasoningEffort").selectOption("auto");
  await page.locator("#prompt").fill("thinking-message");
  await page.locator("#sendBtn").click();

  const reasoning = page.locator(".reasoningContent").last();
  await expect(reasoning).toContainText("Line six");
  await expect(reasoning).toHaveCSS("overflow-y", "auto");
  expect(await reasoning.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
  await expect(page.locator(".msg.assistant").last().locator(".messageBody")).toHaveText("Answer after thinking.");
  await expect(page.locator(".msg.assistant").last()).not.toContainText("Line one");
  await expect(page.locator("#thinkingTokens")).not.toHaveText("--");
  await expect(page.locator("#thinkingTime")).toContainText("s");
  await expect(page.locator("#thinkingSpeed")).toContainText("tok/s");
  await expect(page.locator("#answerTokens")).not.toHaveText("--");
  await expect(page.locator("#answerTime")).toContainText("s");
  await expect(page.locator("#answerSpeed")).toContainText("tok/s");
});

test("routes Mistral thinking tags split over SSE events to the reasoning panel", async ({ page }) => {
  await page.locator("#prompt").fill("tagged-reasoning");
  await page.locator("#sendBtn").click();

  const assistant = page.locator(".msg.assistant").last();
  const answer = "Answer with a literal [THINK].";
  await expect(page.locator(".reasoningContent").last()).toHaveText("Private reasoning.");
  await expect(assistant.locator(".messageBody")).toHaveText(answer);
  await expect(page.locator("#cancelBtn")).toBeDisabled();

  const nextRequest = page.waitForRequest((request) => request.url().endsWith("/chat"));
  await page.locator("#prompt").fill("recall-last-user");
  await page.locator("#sendBtn").click();
  expect((await nextRequest).postDataJSON().messages[1]).toEqual({
    role: "assistant", content: "Answer with a literal `[THINK]`.",
  });
});

test("keeps a truncated Mistral thinking block out of the answer and history", async ({ page }) => {
  await page.locator("#prompt").fill("tagged-reasoning-cutoff");
  await page.locator("#sendBtn").click();
  await expect(page.locator(".reasoningContent").last()).toContainText("Private reasoning.");
  await expect(page.locator("#cancelBtn")).toBeDisabled();
  await expect(page.locator(".msg.assistant").last().locator(".messageBody")).toBeEmpty();

  const nextRequest = page.waitForRequest((request) => request.url().endsWith("/chat"));
  await page.locator("#prompt").fill("hello browser");
  await page.locator("#sendBtn").click();
  expect((await nextRequest).postDataJSON().messages).toEqual([{role: "user", content: "hello browser"}]);
});

test("renders vLLM reasoning stream fields in the thinking panel", async ({ page }) => {
  const requestPromise = page.waitForRequest((request) => request.url().endsWith("/chat"));

  await page.locator("#apiKey").fill("local-vllm");
  await page.locator("#connectBtn").click();
  await expect(page.locator("#model")).toHaveValue("local-vllm-model");
  await page.locator("#reasoningEffort").selectOption("high");
  await page.locator("#prompt").fill("vllm-reasoning-message");
  await page.locator("#sendBtn").click();

  const payload = JSON.parse((await requestPromise).postData() || "{}");
  expect(payload.chat_template_kwargs).toEqual({enable_thinking: true});
  expect(payload.reasoning_effort).toBe("high");
  await expect(page.locator(".reasoningContent").last()).toHaveText("vLLM thought one. vLLM thought two.");
  await expect(page.locator(".msg.assistant").last().locator(".messageBody")).toHaveText("Answer after vLLM thinking.");
  await expect(page.locator(".msg.assistant").last()).not.toContainText("vLLM thought one");
  await expect(page.locator("#promptThroughput")).toContainText("tok/s");
  await expect(page.locator("#promptThroughput")).not.toHaveText("--");
});

test("raises the default thinking limit and identifies reasoning cut off by an explicit limit", async ({ page }) => {
  await expect(page.locator("#apiStatus")).toContainText("Loaded 1 model");
  await expect(page.locator("#maxTokens")).toHaveValue("512");
  await page.locator("#reasoningEffort").selectOption("auto");
  await expect(page.locator("#maxTokens")).toHaveValue("2048");
  await page.locator("#maxTokens").fill("80");
  const request = page.waitForRequest((req) => req.url().endsWith("/chat"));
  await page.locator("#prompt").fill("thinking-limited-stream");
  await page.locator("#sendBtn").click();
  expect((await request).postDataJSON().max_tokens).toBe(80);
  const reply = page.locator(".msg.assistant").last();
  await expect(reply.locator(".msgNote")).toContainText("Thinking reached the output token limit");
  await expect(reply.locator(".messageBody")).toBeEmpty();
});

test("formats partial Markdown and HTML when a stream has no completion event", async ({ page }) => {
  await expect(page.locator("#apiStatus")).toContainText("Loaded 1 model");
  await page.locator("#prompt").fill("early-eof-stream");
  await page.locator("#sendBtn").click();
  const reply = page.locator(".msg.assistant").last();
  await expect(reply.locator(".msgNote")).toContainText("The response stream ended early");
  await expect(reply.locator("h2")).toHaveText("Partial answer");
  await expect(reply.locator("strong")).toHaveText("Already received.");
  await expect(reply.locator("pre code.language-html")).toHaveText("<main>Partial HTML</main>");
  await reply.getByRole("button", {name: "Preview"}).click();
  await expect(page.frameLocator("#previewFrame").locator("main")).toHaveText("Partial HTML");
  await page.locator("#closePreviewBtn").click();
  const followup = page.waitForRequest((req) => req.url().endsWith("/chat"));
  await page.locator("#prompt").fill("hello browser");
  await page.locator("#sendBtn").click();
  expect((await followup).postDataJSON().messages).toEqual([{role: "user", content: "hello browser"}]);
});

test("formats the reply at DONE even when the HTTP response remains open", async ({ page }) => {
  await page.goto(`http://127.0.0.1:${staticSitePort}/`);
  await page.locator("#apiBaseUrl").fill(`http://127.0.0.1:${UPSTREAM_PORT}/v1`);
  await page.locator("#connectBtn").click();
  await expect(page.locator("#model")).toHaveValue("demo-model");
  await page.locator("#prompt").fill("done-without-eof-stream");
  await page.locator("#sendBtn").click();
  const reply = page.locator(".msg.assistant").last();
  await expect(reply.locator(".messageBody")).toContainText("Already complete.");
  await expect(reply.locator("h2")).toHaveText("Completed answer");
  await expect(page.locator("#cancelBtn")).toBeDisabled();
});

test("keeps streamed source visible when the sanitized Markdown is empty", async ({ page }) => {
  await page.locator("#prompt").fill("svg-source-message");
  await page.locator("#sendBtn").click();
  const reply = page.locator(".msg.assistant").last();
  const body = reply.locator(".messageBody");
  await expect(body).toContainText('<svg xmlns="http://www.w3.org/2000/svg">');
  await expect(page.locator("#cancelBtn")).toBeDisabled();
  await expect(body).toHaveText('<svg xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="20" r="10"/></svg>');
  await expect(body.locator("svg")).toHaveCount(0);
  await expect(reply.getByRole("button", {name: "Preview"})).toBeVisible();
});

test("renders assistant output as sanitized Markdown", async ({ page }) => {
  await page.locator("#prompt").fill("markdown-message");
  await page.locator("#sendBtn").click();

  const reply = page.locator(".msg.assistant").last();
  await expect(reply.locator("h2")).toHaveText("Formatted answer");
  await expect(reply.locator("strong")).toHaveText("Bold item");
  await expect(reply.locator("li code")).toHaveText("inline code");
  await expect(reply.locator("pre code.language-html")).toHaveText('<div class="card">Copy this HTML</div>');
  await expect(reply.locator(".codeCopyButton")).toHaveAccessibleName("Copy");
  await expect(reply.locator(".codeSaveButton")).toHaveAccessibleName("Save");
  await expect(reply.locator(".previewBtn")).toBeVisible();
  expect(await reply.locator("pre").evaluate((node) => node.nextElementSibling?.classList.contains("codeActions"))).toBe(true);
  await expect(reply.locator(".previewBtn")).toHaveText("\u25b6");
  await expect(reply.locator("blockquote")).toHaveText("A quote");
  await expect(reply.locator("a")).toHaveAttribute("rel", "noopener noreferrer");
  await expect(reply.locator("a")).toHaveAttribute("target", "_blank");
  await expect(reply.locator("script")).toHaveCount(0);
  expect(await page.evaluate(() => window.markdownUnsafe)).toBeUndefined();

  await page.evaluate(() => {
    window.copiedCode = "";
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {writeText: async (text) => { window.copiedCode = text; }},
    });
  });
  await reply.locator(".codeCopyButton").click();
  await expect.poll(() => page.evaluate(() => window.copiedCode)).toBe('<div class="card">Copy this HTML</div>\n');

  const htmlDownloadPromise = page.waitForEvent("download");
  await reply.locator(".codeSaveButton").click();
  const htmlDownload = await htmlDownloadPromise;
  expect(htmlDownload.suggestedFilename()).toMatch(/^llm-speed-chat-code-.*\.html$/);
});

test("saves a standalone HTML assistant reply as an HTML document", async ({ page }) => {
  await page.locator("#prompt").fill("html-only-message");
  await page.locator("#sendBtn").click();

  const reply = page.locator(".msg.assistant").last();
  await expect(reply.locator("pre code.language-html")).toContainText("Saved HTML");
  const downloadPromise = page.waitForEvent("download");
  await reply.locator(".messageActions > .messageAction[data-action='save']").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^llm-speed-chat-answer-.*\.html$/);
});

test("api url changes auto-discover models without manual refresh", async ({ page }) => {
  await expect(page.locator("#apiStatus")).toContainText("Loaded 1 model");
  await expect(page.locator("#model")).toHaveValue("demo-model");

  await page.locator("#apiBaseUrl").fill("");
  await page.locator("#apiBaseUrl").blur();
  await expect(page.locator("#apiStatus")).toContainText("Enter an API URL to auto-detect models.");
  await expect(page.locator("#model")).toHaveValue("");

  await page.locator("#apiBaseUrl").fill(`http://127.0.0.1:${UPSTREAM_PORT}`);
  await page.locator("#apiBaseUrl").blur();

  await expect(page.locator("#apiStatus")).toContainText("Loaded 1 model");
  await expect(page.locator("#model")).toHaveValue("demo-model");
});

test("model refresh surfaces upstream retry timing from forwarded Retry-After headers", async ({ page }) => {
  await expect(page.locator("#apiStatus")).toContainText("Loaded 1 model");

  await page.locator("#apiKey").fill("rate-limit-models");
  await page.locator("#connectBtn").click();

  await expect(page.locator("#apiStatus")).toContainText("Failed to load models: model list rate limit. Retry in 11s.");
});

test("multi-turn chat preserves prior context across sends", async ({ page }) => {
  await page.locator("#prompt").fill("first turn memory");
  await page.locator("#sendBtn").click();
  await expect(page.locator(".msg.assistant").last()).toContainText("Hello from the browser test.");

  await page.locator("#prompt").fill("recall-last-user");
  await page.locator("#sendBtn").click();

  const assistantMessages = page.locator(".msg.assistant");
  await expect(assistantMessages).toHaveCount(2);
  await expect(assistantMessages.nth(1)).toContainText("Earlier you said: first turn memory");
});

test("cancel keeps partial output visible but does not append assistant reply to history", async ({ page }) => {
  await page.locator("#prompt").fill("cancel-me");
  await page.locator("#sendBtn").click();

  await expect(page.locator(".msg.assistant").last()).toContainText("Starting long answer.");
  await page.locator("#cancelBtn").click();
  await expect(page.locator(".msg.assistant").last()).toContainText("Generation cancelled.");

  await page.locator("#prompt").fill("hello after cancel");
  await page.locator("#sendBtn").click();

  const userMessages = page.locator(".msg.user");
  await expect(userMessages).toHaveCount(2);
  await expect(userMessages.nth(0)).toContainText("cancel-me");
  await expect(userMessages.nth(1)).toContainText("hello after cancel");

  const assistantMessages = page.locator(".msg.assistant");
  await expect(assistantMessages).toHaveCount(2);
  await expect(assistantMessages.nth(0)).toContainText("Generation cancelled.");
  await expect(assistantMessages.nth(1)).toContainText("Hello from the browser test.");
});

test("keeps the next prompt editable while an answer is streaming", async ({ page }) => {
  await page.locator("#prompt").fill("cancel-me");
  await page.locator("#sendBtn").click();

  await expect(page.locator(".msg.assistant").last()).toContainText("Starting long answer.");
  await expect(page.locator("#prompt")).toBeEnabled();
  await expect(page.locator("#sendBtn")).toBeDisabled();

  await page.locator("#prompt").fill("next prompt");
  await page.locator("#prompt").press("Enter");
  await expect(page.locator("#prompt")).toHaveValue("next prompt\n");

  await page.locator("#cancelBtn").click();
  await expect(page.locator("#prompt")).toHaveValue("next prompt\n");
  await expect(page.locator("#sendBtn")).toBeEnabled();
});

test("preserves the chat scroll position when a user reads earlier streamed output", async ({ page }) => {
  await page.locator("#prompt").fill("scroll-position-message");
  await page.locator("#sendBtn").click();

  const reply = page.locator(".msg.assistant").last();
  const chat = page.locator("#chat");
  await expect(reply).toContainText("Line 80");
  await chat.evaluate((element) => { element.scrollTop = 0; });
  await expect(reply).toContainText("New streamed line.");
  expect(await chat.evaluate((element) => element.scrollTop)).toBe(0);
});

test("client-side request-size guardrail blocks oversized payloads before /chat", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: `http://127.0.0.1:${SMALL_LIMIT_APP_PORT}`,
  });
  const page = await context.newPage();
  await page.goto("/");

  await expect(page.locator("#apiStatus")).toContainText("Loaded 1 model");
  await expect(page.locator("#model")).toHaveValue("demo-model");

  let chatRequests = 0;
  await page.route("**/chat", async (route) => {
    chatRequests += 1;
    await route.continue();
  });

  const oversizedPrompt = "x".repeat(21000);
  await page.locator("#prompt").fill(oversizedPrompt);
  await expect(page.locator("#requestSizeHint")).toContainText("20");

  await page.locator("#sendBtn").click();

  await expect(page.locator(".msg.assistant.err").last()).toContainText("Request exceeds the configured limit");
  await expect(page.locator(".msg.user")).toHaveCount(0);
  await expect(page.locator("#prompt")).toHaveValue(oversizedPrompt);
  expect(chatRequests).toBe(0);

  await context.close();
});

test("upstream chat rate limits preserve retry timing and restore the draft", async ({ page }) => {
  await expect(page.locator("#apiStatus")).toContainText("Loaded 1 model");
  await expect(page.locator("#model")).toHaveValue("demo-model");

  await page.locator("#prompt").fill("upstream-rate-limit");
  await page.locator("#sendBtn").click();

  await expect(page.locator(".msg.assistant.err").last()).toContainText("ERROR: upstream rate limit. Retry in 7s.");
  await expect(page.locator("#prompt")).toHaveValue("upstream-rate-limit");
});

test("clear resets the local benchmark session", async ({ page }) => {
  await page.locator("#prompt").fill("hello once");
  await page.locator("#sendBtn").click();
  await expect(page.locator(".msg.assistant").last()).toContainText("Hello from the browser test.");
  await expect(page.locator("#tokens")).toHaveText("5");

  await page.locator("#clearBtn").click();

  await expect(page.locator(".msg")).toHaveCount(0);
  await expect(page.locator("#chat")).toContainText("Start a multi-turn conversation");
  await expect(page.locator("#tokens")).toHaveText("--");
  await expect(page.locator("#prompt")).toHaveValue("");
});

async function startProcess(command, args, envOverrides, expected) {
  const child = spawn(command, args, {
    cwd: ROOT,
    env: {
      ...process.env,
      ...envOverrides,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await waitForOutput(child, expected);
  return child;
}

async function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close((error) => {
        if (error) reject(error);
        else resolve(address.port);
      });
    });
  });
}

async function waitForOutput(child, expected) {
  if (!child) throw new Error("process not started");
  if (child.exitCode !== null) {
    throw new Error(`process exited early with code ${child.exitCode}`);
  }

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`timed out waiting for output: ${expected}`));
    }, 15000);

    const onData = (chunk) => {
      const text = String(chunk);
      if (text.includes(expected)) {
        cleanup();
        resolve();
      }
    };

    const onExit = (code) => {
      cleanup();
      reject(new Error(`process exited before ready: ${code}`));
    };

    const cleanup = () => {
      clearTimeout(timer);
      child.stdout?.off("data", onData);
      child.stderr?.off("data", onData);
      child.off("exit", onExit);
    };

    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.on("exit", onExit);
  });
}

async function stopProcess(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, 5000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill("SIGTERM");
  });
}
