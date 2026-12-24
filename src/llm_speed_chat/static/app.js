(async () => {
  const isDirectTransport = document.documentElement.dataset.transport === "direct";
  const STATIC_CONFIG = Object.freeze({
    upstream_base_url: "",
    model: "",
    defaultMaxTokens: 512,
    defaultTemperature: 0.2,
    defaultThinkingBudget: 0,
    maxRequestBytes: 64 * 1024 * 1024,
  });

  let CONFIG = STATIC_CONFIG;
  if (!isDirectTransport) {
    const configResponse = await fetch("/config");
    if (!configResponse.ok) {
      document.body.textContent = "Failed to load config.";
      return;
    }
    CONFIG = await configResponse.json();
  }

  const el = (id) => document.getElementById(id);
  const titleEl = el("title");
  const introEl = el("intro");
  const chatEl = el("chat");
  const requestSizeHintEl = el("requestSizeHint");
  const promptEl = el("prompt");
  const sendBtn = el("sendBtn");
  const cancelBtn = el("cancelBtn");
  const clearBtn = el("clearBtn");
  const apiBaseUrlEl = el("apiBaseUrl");
  const apiKeyEl = el("apiKey");
  const modelEl = el("model");
  const modelOptionsEl = el("modelOptions");
  const maxTokensEl = el("maxTokens");
  const tempEl = el("temp");
  const reasoningEffortEl = el("reasoningEffort");
  const reasoningOffOption = reasoningEffortEl.querySelector('option[value="off"]');
  const thinkingBudgetEl = el("thinkingBudget");
  const thinkingBudgetDefaultEl = el("thinkingBudgetDefault");
  const topPEl = el("topP");
  const topPDefaultEl = el("topPDefault");
  const topKEl = el("topK");
  const topKDefaultEl = el("topKDefault");
  const minPEl = el("minP");
  const minPDefaultEl = el("minPDefault");
  const samplingTimeEl = el("samplingTime");
  const advancedOptionsToggleEl = el("advancedOptionsToggle");
  const advancedOptionsContentEl = el("advancedOptionsContent");
  const parameterModeLabels = new Map([
    [thinkingBudgetDefaultEl, el("thinkingBudgetModeLabel")],
    [topPDefaultEl, el("topPModeLabel")],
    [topKDefaultEl, el("topKModeLabel")],
    [minPDefaultEl, el("minPModeLabel")],
  ]);
  const metricBackendEl = el("metricBackend");
  const connectBtn = el("connectBtn");
  const apiStatusEl = el("apiStatus");
  const promptTokenCountEl = el("promptTokenCount");
  const promptThroughputEl = el("promptThroughput");
  const decodeSpeedEl = el("decodeSpeed");
  const peakDecodeSpeedEl = el("peakDecodeSpeed");
  const midDecodeSpeedEl = el("midDecodeSpeed");
  const meanDecodeSpeedEl = el("meanDecodeSpeed");
  const lowDecodeSpeedEl = el("lowDecodeSpeed");
  const decodeDetailsEl = el("decodeDetails");
  const decodeDetailsToggleEl = el("decodeDetailsToggle");
  const decodeDetailsContentEl = el("decodeDetailsContent");
  const decodeChart = el("decodeChart");
  const decodeChartMaxEl = el("decodeChartMax");
  const decodeChartMinEl = el("decodeChartMin");
  const decodeSampleCountEl = el("decodeSampleCount");
  const decodeChartEmptyEl = el("decodeChartEmpty");
  const thinkingTokensEl = el("thinkingTokens");
  const thinkingTimeEl = el("thinkingTime");
  const thinkingSpeedEl = el("thinkingSpeed");
  const answerTokensEl = el("answerTokens");
  const answerTimeEl = el("answerTime");
  const answerSpeedEl = el("answerSpeed");
  const tokensEl = el("tokens");
  const ttftEl = el("ttft");
  const wallTimeEl = el("wallTime");
  const attachBtn = el("attachBtn");
  const fileInput = el("fileInput");
  const attachmentsEl = el("attachments");
  const previewModal = el("previewModal");
  const previewFrame = el("previewFrame");
  const previewMetaEl = document.querySelector(".previewDialogMeta");
  const standardPreviewBtn = el("standardPreviewBtn");
  const interactivePreviewBtn = el("interactivePreviewBtn");
  const closePreviewBtn = el("closePreviewBtn");
  const languageButton = el("languageButton");
  const languageMenu = el("languageMenu");
  const themeButton = el("themeButton");

  const storage = window.localStorage;
  const session = window.sessionStorage;
  const textEncoder = new TextEncoder();
  const upstreamStorageKey = "llm-speed-chat.upstream-base-url";
  const modelStorageKey = "llm-speed-chat.model";
  const apiKeyStorageKey = "llm-speed-chat.upstream-api-key";
  const promptStorageKey = "llm-speed-chat.prompt-draft";
  const languageStorageKey = "llm-speed-chat.language";
  const themeStorageKey = "llm-speed-chat.theme";
  const metricBackendStorageKey = "llm-speed-chat.metric-backend";
  const reasoningEffortStorageKey = "llm-speed-chat.reasoning-effort";
  const autoModelLoadDelayMs = 400;
  const chatScrollThreshold = 24;

  const TRANSLATIONS = {
    en: {
      title: "LLM Speed Chat",
      intro: "Chat with any OpenAI-compatible endpoint and track speed.",
      language: "Switch language",
      enableDarkMode: "Enable dark mode",
      enableLightMode: "Enable light mode",
      english: "English",
      chinese: "Chinese",
      connectionSettings: "Connection Settings",
      apiUrl: "API URL",
      apiUrlPlaceholder: "http://127.0.0.1:8000 or http://127.0.0.1:8000/v1",
      apiKey: "API Key",
      optional: "Optional",
      model: "Model",
      modelPlaceholder: "Auto-detected or manual",
      detectModels: "Detect Models",
      advancedSettings: "Advanced Generation Settings",
      maxTokens: "Max Tokens",
      temperature: "Temperature",
      reasoningEffort: "Reasoning Effort",
      reasoningEffortOff: "Off",
      reasoningEffortOffUnsupported: "Off (unavailable)",
      museReasoningTitle: "This vLLM model always reasons. Auto uses the server default.",
      reasoningEffortAuto: "Auto",
      reasoningEffortLow: "Low",
      reasoningEffortMedium: "Medium",
      reasoningEffortHigh: "High",
      reasoningEffortXHigh: "XHigh",
      thinkingBudget: "Reasoning Budget",
      thinkingBudgetTitle: "0 means unlimited reasoning",
      advancedParameters: "Advanced",
      topP: "Top-P",
      topK: "Top-K",
      topKTitle: "-1 means disabled",
      minP: "Min-P",
      samplingTime: "Sampling Time (s)",
      samplingTimeTitle: "Sampling window for estimated live speed. Shorter values show more network jitter.",
      parameterDefault: "Default",
      parameterCustom: "Custom",
      framework: "Framework",
      frameworkTitle: "Detected from the model list. Select a framework to override.",
      frameworkAuto: "Auto-detected",
      frameworkUniversal: "Universal",
      benchmarkMetrics: "Benchmark Metrics",
      promptTokenCount: "Prompt Tokens",
      promptThroughput: "Prefill Speed",
      decodeSpeed: "Decode Speed",
      peakDecodeSpeed: "Peak 95%",
      midDecodeSpeed: "Mid 50%",
      meanDecodeSpeed: "Mean AVG",
      lowDecodeSpeed: "Low 5%",
      decodeTrend: "Decode Speed Trend",
      decodeTrendHint: "Live samples from the current response",
      decodeDetailsToggleTitle: "Expand decode details",
      currentDecodeSpeed: "Current",
      overallDecodeSpeed: "Overall Decode Speed",
      decodeSamples: "Samples",
      decodeChartEmpty: "Waiting for decode samples...",
      decodeTrendLegend: "Answer",
      decodeAverageLegend: "Average",
      decodeTtftLegend: "TTFT",
      decodePeakMarker: "Peak",
      decodeLowMarker: "Low",
      decodeDuration: "Decode",
      thinkingMetrics: "Thinking / Reasoning",
      answerMetrics: "Final Answer",
      phaseTokens: "Tokens",
      phaseTime: "Time",
      phaseSpeed: "Speed",
      generatedTokens: "Generated Tokens",
      ttft: "Time to First Token",
      wallTime: "Wall Time",
      chatBenchmark: "Chat Benchmark",
      prompt: "Prompt",
      promptPlaceholder: "Send a prompt, continue the conversation, and watch the live throughput.",
      attach: "Attach",
      attachTitle: "Attach image, audio, or text file",
      send: "Send",
      cancel: "Cancel",
      outputLimitReached: "The reply reached the output token limit.",
      thinkingLimitReached: "Thinking reached the output token limit before the final answer. Increase Max Tokens and retry.",
      streamInterrupted: "The response stream ended early. Retry to generate a complete reply.",
      clear: "Clear",
      htmlPreview: "HTML Preview",
      htmlPreviewMeta: "Runs in an isolated iframe. Network, storage, forms, navigation, and popups are blocked.",
      interactivePreviewMeta: "Allows external assets, API requests, forms, dialogs, and popups in an isolated iframe. Storage remains blocked.",
      previewMode: "Preview mode",
      standardPreview: "Standard",
      interactivePreview: "Interactive",
      close: "Close",
      emptyState: "Start a multi-turn conversation to measure LLM serving speed.",
      thinkingLabel: "Thinking",
      answerLabel: "Answer",
      copy: "Copy",
      save: "Save",
      preview: "Preview",
      retry: "Retry",
      copied: "Copied",
      copyFailed: "Copy failed",
    },
    zh: {
      title: "LLM Speed Chat",
      intro: "连接任意 OpenAI 兼容端点，实时查看速度。",
      language: "切换语言",
      enableDarkMode: "开启深色模式",
      enableLightMode: "开启浅色模式",
      english: "English",
      chinese: "中文",
      connectionSettings: "连接设置",
      apiUrl: "API 地址",
      apiUrlPlaceholder: "http://127.0.0.1:8000 或 http://127.0.0.1:8000/v1",
      apiKey: "API 密钥",
      optional: "可选",
      model: "模型",
      modelPlaceholder: "自动发现或手动填写",
      detectModels: "发现模型",
      advancedSettings: "高级生成设置",
      maxTokens: "最大 Token 数",
      temperature: "温度",
      reasoningEffort: "思考强度",
      reasoningEffortOff: "关闭",
      reasoningEffortOffUnsupported: "关闭（不可用）",
      museReasoningTitle: "此 vLLM 模型始终开启思考。「自动」使用服务端默认强度。",
      reasoningEffortAuto: "自动",
      reasoningEffortLow: "低",
      reasoningEffortMedium: "中",
      reasoningEffortHigh: "高",
      reasoningEffortXHigh: "极高",
      thinkingBudget: "推理预算",
      thinkingBudgetTitle: "输入 0 表示无限推理",
      advancedParameters: "高级参数",
      topP: "Top-P",
      topK: "Top-K",
      topKTitle: "-1 表示关闭",
      minP: "Min-P",
      samplingTime: "采样时间 (秒)",
      samplingTimeTitle: "仅影响实时估算速度。时间越短，网络抖动越明显。",
      parameterDefault: "默认",
      parameterCustom: "自定义",
      framework: "推理框架",
      frameworkTitle: "从模型列表中检测；可手动覆盖。",
      frameworkAuto: "自动检测",
      frameworkUniversal: "通用",
      benchmarkMetrics: "性能指标",
      promptTokenCount: "提示词 Tokens",
      promptThroughput: "预填充速度",
      decodeSpeed: "解码速度",
      peakDecodeSpeed: "最高 95%",
      midDecodeSpeed: "中位 50%",
      meanDecodeSpeed: "平均值 AVG",
      lowDecodeSpeed: "最低 5%",
      decodeTrend: "解码速度趋势",
      decodeTrendHint: "当前响应的实时采样",
      decodeDetailsToggleTitle: "展开解码详情",
      currentDecodeSpeed: "当前",
      overallDecodeSpeed: "总体解码速度",
      decodeSamples: "采样数",
      decodeChartEmpty: "等待解码采样...",
      decodeTrendLegend: "正文",
      decodeAverageLegend: "平均值",
      decodeTtftLegend: "TTFT",
      decodePeakMarker: "最高",
      decodeLowMarker: "最低",
      decodeDuration: "解码",
      thinkingMetrics: "思考 / 推理",
      answerMetrics: "最终正文",
      phaseTokens: "Token 数",
      phaseTime: "耗时",
      phaseSpeed: "速度",
      generatedTokens: "生成 Token 数",
      ttft: "首字到达时间",
      wallTime: "总耗时",
      chatBenchmark: "对话测试",
      prompt: "输入内容",
      promptPlaceholder: "发送提示词、继续对话，并查看实时吞吐。",
      attach: "附件",
      attachTitle: "添加图片、音频或文本文件",
      send: "发送",
      cancel: "取消",
      outputLimitReached: "回复已达到输出 token 上限。",
      thinkingLimitReached: "思考用完了输出 token，尚未生成最终答案。请提高最大 Token 数后重试。",
      streamInterrupted: "响应流提前结束。请重试以生成完整回复。",
      clear: "清空",
      htmlPreview: "HTML 预览",
      htmlPreviewMeta: "在隔离 iframe 中运行，网络、存储、表单、跳转和弹窗均被阻止。",
      interactivePreviewMeta: "在隔离 iframe 中允许外部资源、API 请求、表单、对话框和弹窗；存储仍被阻止。",
      previewMode: "预览模式",
      standardPreview: "标准",
      interactivePreview: "交互",
      close: "关闭",
      emptyState: "开始多轮对话，测试 LLM 服务速度。",
      thinkingLabel: "思考",
      answerLabel: "正文",
      copy: "复制",
      save: "保存",
      preview: "预览",
      retry: "重试",
      copied: "已复制",
      copyFailed: "复制失败",
    },
  };

  let language = storage.getItem(languageStorageKey) === "zh" ? "zh" : "en";
  let theme = storage.getItem(themeStorageKey) === "dark" ? "dark" : "light";

  let history = [];
  let attachments = [];
  let activeRequestController = null;
  let modelLoadController = null;
  let pendingModelLoadTimer = 0;
  let modelLoadVersion = 0;
  let modelMetadataById = new Map();
  const modelsWithoutTemplateKwargs = new Set();
  let detectedFramework = "universal";
  let endpointFramework = "universal";
  let frameworkProbeController = null;
  let previewMarkup = "";
  let previewMode = "standard";
  let latestDecodeSamples = [];
  let lastDrawnDecodeSampleCount = 0;
  let lastDrawnDecodeComplete = false;
  let latestDecodeWallSeconds = 0;
  let latestDecodeTTFTSeconds = 0;
  let latestDecodeDurationSeconds = 0;
  let latestDecodeComplete = false;
  let latestDecodeThinkingStartSeconds = null;
  let latestDecodeAnswerStartSeconds = null;

  apiBaseUrlEl.value = storage.getItem(upstreamStorageKey) || CONFIG.upstream_base_url || "";
  apiKeyEl.value = session.getItem(apiKeyStorageKey) || "";
  modelEl.value = storage.getItem(modelStorageKey) || CONFIG.model || "";
  maxTokensEl.value = String(CONFIG.defaultMaxTokens);
  let hasCustomMaxTokens = false;
  tempEl.value = String(CONFIG.defaultTemperature);
  thinkingBudgetEl.value = String(CONFIG.defaultThinkingBudget || 0);
  topPEl.value = "1";
  topKEl.value = "-1";
  minPEl.value = "0";
  metricBackendEl.value = storage.getItem(metricBackendStorageKey) || "auto";
  if (metricBackendEl.value === "standard") metricBackendEl.value = "universal";
  if (!new Set(["auto", "universal", "llamacpp", "vllm", "sglang", "strata", "maya", "basalt", "exllama"]).has(metricBackendEl.value)) {
    metricBackendEl.value = "auto";
  }
  promptEl.value = session.getItem(promptStorageKey) || "";

  applyLanguage();
  renderEmptyState();
  resetMetrics();
  renderRequestSizeHint();
  renderControlState();

  if (currentUpstreamBaseUrl()) {
    queueModelLoad({immediate: true});
  } else {
    setApiStatus("Enter an API URL to auto-detect models.");
  }

  function currentUpstreamBaseUrl() {
    const rawValue = apiBaseUrlEl.value.trim().replace(/\/+$/, "");
    return isDirectTransport ? normalizeDirectUpstreamBaseUrl(rawValue) : rawValue;
  }

  function normalizeDirectUpstreamBaseUrl(value) {
    if (!value) return "";

    let normalized = value;
    if (!normalized.includes("://")) normalized = `http://${normalized}`;

    try {
      const url = new URL(normalized);
      if (url.protocol !== "http:" && url.protocol !== "https:") return value;

      let path = url.pathname.replace(/\/+$/, "");
      for (const suffix of ["/v1/chat/completions", "/chat/completions", "/v1/models", "/models", "/v1"]) {
        if (path === suffix) {
          path = "";
          break;
        }
        if (path.endsWith(suffix)) {
          path = path.slice(0, -suffix.length).replace(/\/+$/, "");
          break;
        }
      }
      url.pathname = path || "/";
      url.search = "";
      url.hash = "";
      return url.toString().replace(/\/$/, "");
    } catch {
      return value;
    }
  }

  function directEndpoint(path) {
    return `${currentUpstreamBaseUrl()}${path}`;
  }

  function requestHeaders({json = false} = {}) {
    const headers = {};
    if (json) headers["Content-Type"] = "application/json";
    if (isDirectTransport) {
      const apiKey = apiKeyEl.value.trim();
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    }
    return headers;
  }

  function requestFailureMessage(error) {
    const message = error && error.message ? error.message : "request failed";
    return isDirectTransport
      ? `${message}. Check API CORS headers and the browser's Local Network Access permission.`
      : message;
  }

  function currentModel() {
    return modelEl.value.trim();
  }

  function templateSupportKey(model) {
    return JSON.stringify([currentUpstreamBaseUrl(), model]);
  }

  function inferFramework(model) {
    if (!model || typeof model !== "object") return "universal";
    const owner = String(model.owned_by || model.owner || "").toLowerCase();
    if (owner.includes("llamacpp") || owner.includes("llama.cpp")) return "llamacpp";
    if (owner.includes("vllm")) return "vllm";
    if (owner.includes("sglang")) return "sglang";
    if (owner.includes("strata")) return "strata";
    if (owner.includes("maya")) return "maya";
    if (owner.includes("basalt")) return "basalt";
    if (owner.includes("exllama")) return "exllama";
    // Strata exposes this model shape, but its /health response is not CORS-readable.
    if (isDirectTransport && !owner && model.object === "model"
      && ["loaded", "unloaded"].includes(model.status && model.status.value)
      && Number.isInteger(model.meta && model.meta.n_ctx)
      && model.meta.n_ctx > 0
      && Array.isArray(model.architecture && model.architecture.input_modalities)
      && Array.isArray(model.architecture && model.architecture.output_modalities)
      && model.architecture.output_modalities.includes("text")) return "strata";
    return "universal";
  }

  function frameworkLabel(framework) {
    return {
      llamacpp: "llama.cpp",
      vllm: "vLLM",
      sglang: "SGLang",
      strata: "Strata",
      maya: "Maya",
      basalt: "Basalt",
      exllama: "ExLlama",
      universal: t("frameworkUniversal"),
    }[framework] || t("frameworkUniversal");
  }

  function refreshFrameworkDetection() {
    const modelFramework = inferFramework(modelMetadataById.get(currentModel()));
    detectedFramework = modelFramework === "universal" ? endpointFramework : modelFramework;
    const automaticOption = metricBackendEl.querySelector('option[value="auto"]');
    if (automaticOption) {
      automaticOption.textContent = `${t("frameworkAuto")} (${frameworkLabel(detectedFramework)})`;
    }
    updateReasoningControl();
  }

  function currentFramework() {
    return metricBackendEl.value === "auto" ? detectedFramework : metricBackendEl.value;
  }

  function isVllmMuseGlimmer() {
    if (detectedFramework !== "vllm" && currentFramework() !== "vllm") return false;
    const model = modelMetadataById.get(currentModel());
    const namePattern = /(?:^|\/)muse-glimmer-1\.5(?:$|[-/])/i;
    return namePattern.test(currentModel()) || namePattern.test(model?.root || "");
  }

  function updateReasoningControl() {
    const alwaysReasons = isVllmMuseGlimmer();
    const preferredEffort = storage.getItem(reasoningEffortStorageKey)
      || (Number(CONFIG.defaultThinkingBudget) > 0 ? "auto" : "off");
    reasoningOffOption.disabled = alwaysReasons;
    reasoningOffOption.textContent = t(alwaysReasons ? "reasoningEffortOffUnsupported" : "reasoningEffortOff");
    reasoningEffortEl.title = alwaysReasons ? t("museReasoningTitle") : "";
    reasoningEffortEl.value = alwaysReasons && preferredEffort === "off" ? "auto" : preferredEffort;
    updateDefaultMaxTokens();
  }

  function updateFrameworkParameterBounds() {
    const isStrata = currentFramework() === "strata";
    topKEl.min = isStrata ? "1" : "-1";
    if (isStrata) topKEl.max = "64";
    else topKEl.removeAttribute("max");
    topPEl.min = isStrata ? "0.01" : "0";
    topKEl.title = isStrata ? "1-64" : t("topKTitle");
    if (isStrata && !topKDefaultEl.checked && (!Number.isFinite(Number(topKEl.value)) || Number(topKEl.value) < 1 || Number(topKEl.value) > 64)) {
      topKEl.value = "40";
    }
    if (isStrata && !topPDefaultEl.checked && Number(topPEl.value) <= 0) topPEl.value = "1";
  }

  function t(key) {
    return TRANSLATIONS[language][key] || TRANSLATIONS.en[key] || key;
  }

  function updateAdvancedOptionsUI() {
    const custom = advancedOptionsToggleEl.getAttribute("aria-expanded") === "true";
    advancedOptionsContentEl.hidden = !custom;
    advancedOptionsToggleEl.querySelector(".advancedOptionsIcon").textContent = custom ? "⌃" : "⌄";
    for (const [toggle, label] of parameterModeLabels) {
      label.textContent = t(toggle.checked ? "parameterDefault" : "parameterCustom");
    }
  }

  function refreshActionButton(button) {
    const label = t(button.dataset.action);
    button.dataset.label = label;
    button.dataset.title = label;
    if (!button.dataset.state) {
      button.setAttribute("aria-label", label);
      button.title = label;
    }
  }

  function applyLanguage() {
    document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
    document.title = t("title");
    titleEl.textContent = t("title");
    introEl.textContent = t("intro");
    for (const node of document.querySelectorAll("[data-i18n]")) {
      node.textContent = t(node.dataset.i18n);
    }
    for (const node of document.querySelectorAll("[data-i18n-placeholder]")) {
      node.placeholder = t(node.dataset.i18nPlaceholder);
    }
    for (const node of document.querySelectorAll("[data-i18n-title]")) {
      node.title = t(node.dataset.i18nTitle);
    }
    for (const node of document.querySelectorAll("[data-i18n-aria-label]")) {
      node.setAttribute("aria-label", t(node.dataset.i18nAriaLabel));
      node.title = t(node.dataset.i18nAriaLabel);
    }
    updateAdvancedOptionsUI();
    for (const button of document.querySelectorAll(".messageAction, .codeCopyButton, .codeSaveButton")) {
      refreshActionButton(button);
    }
    for (const label of document.querySelectorAll(".reasoningLabel")) {
      label.textContent = t("thinkingLabel");
    }
    updatePreviewModeUI();
    const emptyState = chatEl.querySelector(".emptyState");
    if (emptyState) emptyState.textContent = t("emptyState");
    for (const option of languageMenu.querySelectorAll("[data-language]")) {
      option.classList.toggle("active", option.dataset.language === language);
    }
    applyTheme();
    refreshFrameworkDetection();
    updateFrameworkParameterBounds();
    drawDecodeChart();
  }

  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    themeButton.dataset.theme = theme;
    const action = theme === "dark" ? "enableLightMode" : "enableDarkMode";
    themeButton.setAttribute("aria-label", t(action));
    themeButton.title = t(action);
    drawDecodeChart();
  }

  function setLanguage(nextLanguage) {
    language = nextLanguage === "zh" ? "zh" : "en";
    storage.setItem(languageStorageKey, language);
    applyLanguage();
    languageMenu.hidden = true;
  }

  function thinkingBudgetTokens() {
    if (reasoningEffortEl.value === "off") return 0;
    const budget = Math.max(0, Math.trunc(Number(thinkingBudgetEl.value) || 0));
    return budget === 0 ? -1 : budget;
  }

  function reasoningEnabled() {
    return reasoningEffortEl.value !== "off";
  }

  function updateDefaultMaxTokens() {
    if (hasCustomMaxTokens) return;
    const maxTokens = reasoningEnabled()
      ? Math.max(CONFIG.defaultMaxTokens, 2048)
      : CONFIG.defaultMaxTokens;
    maxTokensEl.value = String(maxTokens);
  }

  updateDefaultMaxTokens();

  function persistConnectionState() {
    const upstreamBaseUrl = currentUpstreamBaseUrl();
    const model = currentModel();
    const apiKey = apiKeyEl.value.trim();

    if (upstreamBaseUrl) {
      storage.setItem(upstreamStorageKey, upstreamBaseUrl);
    } else {
      storage.removeItem(upstreamStorageKey);
    }
    if (model) {
      storage.setItem(modelStorageKey, model);
    } else {
      storage.removeItem(modelStorageKey);
    }
    if (apiKey) {
      session.setItem(apiKeyStorageKey, apiKey);
    } else {
      session.removeItem(apiKeyStorageKey);
    }
    storage.setItem(metricBackendStorageKey, metricBackendEl.value);
  }

  function persistPromptDraft() {
    const draft = promptEl.value;
    if (draft) {
      session.setItem(promptStorageKey, draft);
    } else {
      session.removeItem(promptStorageKey);
    }
  }

  function buildConnectionPayload() {
    if (isDirectTransport) return {};
    const payload = {
      upstream_base_url: currentUpstreamBaseUrl(),
    };
    const apiKey = apiKeyEl.value.trim();
    if (apiKey) {
      payload.upstream_api_key = apiKey;
    }
    return payload;
  }

  function setApiStatus(message, isError = false) {
    apiStatusEl.textContent = message;
    apiStatusEl.dataset.state = isError ? "error" : "";
  }

  function readRetryAfterSeconds(response) {
    if (!response || !response.headers) return null;
    const raw = response.headers.get("Retry-After");
    if (!raw) return null;

    const seconds = Number(raw);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.trunc(seconds);
    }

    const targetMs = Date.parse(raw);
    if (!Number.isFinite(targetMs)) {
      return null;
    }
    return Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
  }

  function appendRetryAfterHint(message, response, retryAfterS) {
    const normalizedRetryAfterS = Number.isFinite(retryAfterS)
      ? Math.max(0, Math.trunc(retryAfterS))
      : null;
    const trimmed = String(message || "").trim();

    if (
      normalizedRetryAfterS === null
      || !response
      || (response.status !== 429 && response.status !== 503)
    ) {
      return trimmed || `HTTP ${response ? response.status : "error"}`;
    }

    const suffix = `Retry in ${normalizedRetryAfterS}s.`;
    if (!trimmed) return suffix;
    if (trimmed.endsWith(suffix)) return trimmed;
    return /[.!?]$/.test(trimmed) ? `${trimmed} ${suffix}` : `${trimmed}. ${suffix}`;
  }

  function formatBytes(bytes) {
    const units = ["B", "KB", "MB", "GB"];
    let value = Math.max(Number(bytes) || 0, 0);
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex += 1;
    }
    const decimals = value >= 100 || unitIndex === 0 ? 0 : 1;
    return `${value.toFixed(decimals)} ${units[unitIndex]}`;
  }

  function formatRate(value, provisional = false) {
    if (!Number.isFinite(value) || value <= 0) return "--";
    return `${provisional ? "~" : ""}${value >= 100 ? value.toFixed(0) : value.toFixed(1)} tok/s`;
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "--";
    return `${seconds >= 10 ? seconds.toFixed(1) : seconds.toFixed(2)}s`;
  }

  function formatPhaseTokens(value, provisional = false) {
    if (!Number.isFinite(value) || value < 0) return "--";
    return `${provisional ? "~" : ""}${Math.trunc(value)}`;
  }

  function formatPhaseSpeed(value, provisional = false) {
    return formatRate(value, provisional);
  }

  function updateMetrics(metrics) {
    promptTokenCountEl.textContent = Number.isFinite(metrics.prompt_tokens)
      ? `${metrics.prompt_tokens_provisional ? "~" : ""}${Math.trunc(metrics.prompt_tokens)}`
      : "--";
    promptThroughputEl.textContent = formatRate(metrics.prompt_tok_s, metrics.prompt_rate_provisional);
    decodeSpeedEl.textContent = formatRate(metrics.decode_tok_s, metrics.decode_provisional);
    peakDecodeSpeedEl.textContent = formatRate(metrics.peak_decode_tok_s, metrics.peak_decode_provisional);
    midDecodeSpeedEl.textContent = formatRate(metrics.mid_decode_tok_s, metrics.mid_decode_provisional);
    meanDecodeSpeedEl.textContent = formatRate(metrics.mean_decode_tok_s, metrics.mean_decode_provisional);
    lowDecodeSpeedEl.textContent = formatRate(metrics.low_decode_tok_s, metrics.low_decode_provisional);
    tokensEl.textContent = Number.isFinite(metrics.completion_tokens)
      ? `${metrics.completion_provisional ? "~" : ""}${Math.trunc(metrics.completion_tokens)}`
      : "--";
    ttftEl.textContent = formatDuration(metrics.ttft_s);
    wallTimeEl.textContent = formatDuration(metrics.wall_s);
    latestDecodeSamples = Array.isArray(metrics.decode_samples) ? metrics.decode_samples : [];
    latestDecodeWallSeconds = Number(metrics.wall_s) || 0;
    latestDecodeTTFTSeconds = Number(metrics.ttft_s) || 0;
    latestDecodeDurationSeconds = Number(metrics.decode_duration_s) || 0;
    latestDecodeComplete = metrics.decode_complete === true;
    latestDecodeThinkingStartSeconds = Number.isFinite(metrics.thinking_start_s)
      ? metrics.thinking_start_s
      : null;
    latestDecodeAnswerStartSeconds = Number.isFinite(metrics.answer_start_s)
      ? metrics.answer_start_s
      : null;
    decodeSampleCountEl.textContent = String(latestDecodeSamples.length);
    decodeChartEmptyEl.hidden = latestDecodeSamples.length > 0;
    const phases = metrics.phases || {};
    const thinking = phases.thinking || {};
    const answer = phases.answer || {};
    thinkingTokensEl.textContent = formatPhaseTokens(thinking.tokens, thinking.provisional);
    thinkingTimeEl.textContent = formatDuration(thinking.seconds);
    thinkingSpeedEl.textContent = formatPhaseSpeed(thinking.tok_s, thinking.provisional);
    answerTokensEl.textContent = formatPhaseTokens(answer.tokens, answer.provisional);
    answerTimeEl.textContent = formatDuration(answer.seconds);
    answerSpeedEl.textContent = formatPhaseSpeed(answer.tok_s, answer.provisional);
    if (lastDrawnDecodeSampleCount !== latestDecodeSamples.length
      || lastDrawnDecodeComplete !== latestDecodeComplete) {
      drawDecodeChart();
      lastDrawnDecodeSampleCount = latestDecodeSamples.length;
      lastDrawnDecodeComplete = latestDecodeComplete;
    }
  }

  function drawDecodeChart() {
    const context = decodeChart.getContext("2d");
    const width = decodeChart.clientWidth;
    const height = decodeChart.clientHeight;
    if (!context || width < 1 || height < 1) return;

    const pixelRatio = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * pixelRatio);
    const pixelHeight = Math.round(height * pixelRatio);
    if (decodeChart.width !== pixelWidth || decodeChart.height !== pixelHeight) {
      decodeChart.width = pixelWidth;
      decodeChart.height = pixelHeight;
    }
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, width, height);

    const rawSamples = (latestDecodeComplete ? latestDecodeSamples : latestDecodeSamples.slice(-60))
      .filter((sample) => Number.isFinite(sample.rate) && sample.rate > 0);
    const liveWindowSize = 60;
    const visibleRawSamples = latestDecodeComplete
      ? rawSamples
      : rawSamples.slice(-liveWindowSize);
    const samples = latestDecodeComplete && rawSamples.length > 80
      ? Array.from({length: 80}, (_, index) => {
        const start = Math.floor(index * rawSamples.length / 80);
        const end = Math.max(start + 1, Math.floor((index + 1) * rawSamples.length / 80));
        const bucket = rawSamples.slice(start, end);
        return {
          rate: bucket.reduce((sum, sample) => sum + sample.rate, 0) / bucket.length,
          elapsed: bucket.reduce((sum, sample) => sum + (sample.elapsed || 0), 0) / bucket.length,
        };
      })
      : visibleRawSamples;
    if (!samples.length) return;
    // During generation the chart deliberately reflects the current rolling
    // window. Once complete, its scale and average cover the full response.
    const rates = visibleRawSamples.map((sample) => sample.rate);
    if (!rates.length) return;

    const minimum = Math.min(...rates);
    const maximum = Math.max(...rates);
    const sortedRates = [...rates].sort((left, right) => left - right);
    const p95Index = Math.min(
      sortedRates.length - 1,
      Math.max(0, Math.ceil(sortedRates.length * 0.95) - 1),
    );
    const p95Rate = sortedRates[p95Index];
    const scaleMaximum = latestDecodeComplete ? p95Rate : maximum;
    const padding = Math.max((scaleMaximum - minimum) * 0.15, scaleMaximum * 0.05, 1);
    const lower = Math.max(0, minimum - padding);
    const upper = latestDecodeComplete
      ? Math.max(scaleMaximum, lower + 1)
      : maximum + padding;
    const averageRate = rates.reduce((sum, rate) => sum + rate, 0) / rates.length;
    const wallTime = Math.max(latestDecodeWallSeconds, rawSamples.at(-1).elapsed || 0, 0.1);
    decodeChartMaxEl.textContent = formatRate(upper);
    decodeChartMinEl.textContent = formatRate(lower);
    const plotLeft = 2;
    const plotRight = width - 2;
    const plotTop = 5;
    const plotBottom = height - 5;
    const plotHeight = plotBottom - plotTop;
    const plotWidth = plotRight - plotLeft;
    const isDark = document.documentElement.dataset.theme === "dark";

    context.strokeStyle = isDark ? "#303a48" : "#e4e7ec";
    context.lineWidth = 1;
    for (let row = 1; row < 4; row += 1) {
      const y = plotTop + plotHeight * row / 4;
      context.beginPath();
      context.moveTo(plotLeft, y);
      context.lineTo(plotRight, y);
      context.stroke();
    }

    const pointAt = (sample, index, collection = samples) => {
      const x = latestDecodeComplete
        ? plotLeft + plotWidth * Math.min(1, Math.max(0, (sample.elapsed || 0) / wallTime))
        : plotRight - plotWidth * (collection.length - 1 - index) / (liveWindowSize - 1);
      const visibleRate = Math.min(upper, Math.max(lower, sample.rate));
      return {
        x,
        y: plotBottom - (visibleRate - lower) / (upper - lower) * plotHeight,
      };
    };
    const thinkingEnd = latestDecodeAnswerStartSeconds;
    const isThinkingPoint = (sample) => latestDecodeComplete
      && thinkingEnd !== null
      && (sample.elapsed || 0) < thinkingEnd;
    const drawSegment = (segment, stroke, fill) => {
      if (!segment.length) return;
      const points = segment.map(({sample, index}) => pointAt(sample, index));
      context.beginPath();
      context.moveTo(points[0].x, plotBottom);
      points.forEach((point) => context.lineTo(point.x, point.y));
      context.lineTo(points.at(-1).x, plotBottom);
      context.closePath();
      context.fillStyle = fill;
      context.fill();
      context.beginPath();
      points.forEach((point, pointIndex) => {
        if (pointIndex === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
      });
      context.strokeStyle = stroke;
      context.lineWidth = 1.75;
      context.lineJoin = "round";
      context.lineCap = "round";
      context.stroke();
    };
    const blueStroke = isDark ? "#60a5fa" : "#2563eb";
    const blueFill = isDark ? "rgba(96,165,250,.18)" : "rgba(37,99,235,.12)";
    const pinkStroke = isDark ? "#f472b6" : "#db2777";
    const pinkFill = isDark ? "rgba(244,114,182,.20)" : "rgba(219,39,119,.13)";
    if (latestDecodeComplete && thinkingEnd !== null) {
      const thinkingSegment = samples.map((sample, index) => ({sample, index})).filter(({sample}) => isThinkingPoint(sample));
      const answerSegment = samples.map((sample, index) => ({sample, index})).filter(({sample}) => !isThinkingPoint(sample));
      drawSegment(thinkingSegment, pinkStroke, pinkFill);
      drawSegment(answerSegment, blueStroke, blueFill);
    } else {
      drawSegment(samples.map((sample, index) => ({sample, index})), blueStroke, blueFill);
    }

    const averageY = plotBottom - (Math.min(upper, Math.max(lower, averageRate)) - lower) / (upper - lower) * plotHeight;
    context.beginPath();
    context.setLineDash([5, 4]);
    context.moveTo(plotLeft, averageY);
    context.lineTo(plotRight, averageY);
    context.strokeStyle = isDark ? "#fbbf24" : "#b45309";
    context.lineWidth = 1.25;
    context.stroke();
    context.setLineDash([]);

    context.strokeStyle = isDark ? "#64748b" : "#98a2b3";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(plotLeft, plotTop);
    context.lineTo(plotLeft, plotBottom);
    context.lineTo(plotRight, plotBottom);
    context.stroke();

    if (latestDecodeComplete) {
      const ttftX = plotLeft + plotWidth * Math.min(1, Math.max(0, latestDecodeTTFTSeconds / wallTime));
      context.beginPath();
      context.setLineDash([3, 3]);
      context.moveTo(ttftX, plotTop);
      context.lineTo(ttftX, plotBottom);
      context.strokeStyle = isDark ? "#c084fc" : "#7e22ce";
      context.lineWidth = 1.25;
      context.stroke();
      context.setLineDash([]);
      context.font = "10px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      context.fillStyle = isDark ? "#d8b4fe" : "#7e22ce";
      context.textAlign = ttftX > plotLeft + plotWidth * 0.8 ? "right" : "left";
      context.fillText(`TTFT ${(latestDecodeTTFTSeconds || 0).toFixed(2)}s`, ttftX + (context.textAlign === "right" ? -4 : 4), plotTop + 11);
    }

    const peakSample = rawSamples.reduce((best, sample) => sample.rate > best.rate ? sample : best, rawSamples[0]);
    const lowSample = rawSamples.reduce((best, sample) => sample.rate < best.rate ? sample : best, rawSamples[0]);
    const mark = (sample, color, label, verticalOffset) => {
      const point = pointAt(sample, 0, [sample]);
      context.beginPath();
      context.arc(point.x, point.y, 4, 0, Math.PI * 2);
      context.fillStyle = color;
      context.fill();
      if (!latestDecodeComplete) return;
      context.font = "10px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
      context.fillStyle = color;
      const labelText = `${label} ${formatRate(sample.rate)} @ ${(sample.elapsed || 0).toFixed(2)}s`;
      const placeLeft = point.x > plotLeft + plotWidth * 0.65;
      context.textAlign = placeLeft ? "right" : "left";
      context.fillText(
        labelText,
        placeLeft ? point.x - 7 : point.x + 7,
        Math.min(plotBottom - 4, Math.max(11, point.y + verticalOffset)),
      );
    };
    if (latestDecodeComplete && rawSamples.length > 1 && peakSample.rate !== lowSample.rate) {
      mark(peakSample, isDark ? "#f87171" : "#dc2626", t("decodePeakMarker"), -8);
      mark(lowSample, isDark ? "#34d399" : "#047857", t("decodeLowMarker"), 15);
    } else if (latestDecodeComplete) {
      mark(peakSample, isDark ? "#60a5fa" : "#2563eb", `${t("decodePeakMarker")}/${t("decodeLowMarker")}`, -8);
    }
    context.font = "10px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    context.fillStyle = isDark ? "#cbd5e1" : "#667085";
    context.textAlign = "left";
    context.fillText(latestDecodeComplete ? "0s" : "live", plotLeft + 3, height - 2);
    context.textAlign = "right";
    context.fillText(
      latestDecodeComplete ? `${t("decodeDuration")} ${latestDecodeDurationSeconds.toFixed(2)}s` : `last ${Math.min(rawSamples.length, liveWindowSize)}`,
      plotRight,
      height - 2,
    );

    if (latestDecodeComplete && thinkingEnd !== null) {
      context.textAlign = "left";
      context.fillStyle = pinkStroke;
      context.fillText("Thinking", plotLeft + 3, plotTop + 11);
      context.fillStyle = blueStroke;
      context.fillText("Answer", plotLeft + 54, plotTop + 11);
    }

    const finalPoint = pointAt(samples.at(-1), samples.length - 1);
    context.beginPath();
    context.arc(finalPoint.x, finalPoint.y, 3, 0, Math.PI * 2);
    context.fillStyle = isDark ? "#bfdbfe" : "#1d4ed8";
    context.fill();
  }

  function readTokenCount(value) {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }

  function readPromptTokenCount(value) {
    const count = readTokenCount(value);
    // A chat request always has at least one prompt token. Some OpenAI-
    // compatible servers emit 0 or [] as a placeholder in the final chunk;
    // never let that placeholder erase a measured/estimated prompt count.
    return count !== null && count > 0 ? count : null;
  }

  function countTokenIds(value) {
    return Array.isArray(value) ? value.length : null;
  }

  function estimateTextTokens(value) {
    const text = String(value || "");
    if (!text.trim()) return 0;

    const cjkCharacters = text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || [];
    const remaining = text.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, " ");
    const units = remaining.match(/[A-Za-z0-9]+|[^\sA-Za-z0-9]/g) || [];
    const nonCjkTokens = units.reduce((total, unit) => {
      return total + (/^[A-Za-z0-9]+$/.test(unit) ? Math.ceil(unit.length / 4) : 1);
    }, 0);
    return cjkCharacters.length + nonCjkTokens;
  }

  function estimateContentTokens(content) {
    if (typeof content === "string") return estimateTextTokens(content);
    if (!Array.isArray(content)) return 0;
    return content.reduce((total, item) => {
      if (!item || typeof item !== "object" || item.type !== "text") return total;
      return total + estimateTextTokens(item.text);
    }, 0);
  }

  function estimatePromptTokens(payload) {
    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    const textTokens = messages.reduce((total, message) => {
      if (!message || typeof message !== "object") return total;
      return total + estimateContentTokens(message.content) + 4;
    }, 0);
    return Math.max(1, textTokens + 2);
  }

  function readTimingRate(timings, field) {
    if (!timings || typeof timings !== "object") return null;
    const value = Number(timings[field]);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function createClientMetrics({framework, payload}) {
    const startedAt = performance.now();
    const samplingWindowMs = Math.min(60, Math.max(0.01, Number(samplingTimeEl.value) || 0.2)) * 1000;
    const provisionalPromptTokens = estimatePromptTokens(payload);
    const isStrata = framework === "strata" || detectedFramework === "strata";
    let firstContentAt = null;
    let finishedAt = null;
    let promptTokens = null;
    let completionTokens = null;
    let estimatedCompletionTokens = 0;
    let trailingAsciiWordLength = 0;
    let promptTimingRate = null;
    let liveDecodeRate = null;
    let liveDecodeIsProvisional = true;
    const decodeRateSamples = [];
    let cachedDecodeRateSummary = null;
    let cachedDecodeRateSampleCount = -1;
    const serverDecodeBatches = [];
    const liveDecodeWindowMs = 250;
    let lastEstimatedDecodeObservation = null;
    let lastTimingPredictedTokens = null;
    let lastTimingPredictedMs = null;
    let finalDecodeRate = null;
    let finalDecodeIsProvisional = true;
    let latestServerDecodeRate = null;
    let hasServerDecodeTimings = false;
    let firstDecodeAt = null;
    let lastDecodeAt = null;
    let reasoningTokens = 0;
    let answerTokens = 0;
    let reasoningTokensExact = false;
    let answerTokensExact = false;
    let firstReasoningAt = null;
    let firstAnswerAt = null;
    let lastReasoningAt = null;
    let lastAnswerAt = null;
    let streamedCompletionTokens = 0;

    function now() {
      return finishedAt === null ? performance.now() : finishedAt;
    }

    function recordUsage(usage) {
      if (!usage || typeof usage !== "object") return;
      const reportedPromptTokens = readPromptTokenCount(usage.prompt_tokens);
      const reportedCompletionTokens = readTokenCount(usage.completion_tokens);
      if (reportedPromptTokens !== null) promptTokens = reportedPromptTokens;
      if (reportedCompletionTokens !== null) completionTokens = reportedCompletionTokens;
    }

    function recordEstimatedText(piece) {
      for (let index = 0; index < piece.length; index += 1) {
        const code = piece.charCodeAt(index);
        const asciiWord = (code >= 48 && code <= 57)
          || (code >= 65 && code <= 90)
          || (code >= 97 && code <= 122);
        if (asciiWord) {
          trailingAsciiWordLength += 1;
          if (trailingAsciiWordLength % 4 === 1) estimatedCompletionTokens += 1;
        } else {
          trailingAsciiWordLength = 0;
          if (!/\s/.test(piece[index])) estimatedCompletionTokens += 1;
        }
      }
    }

    function recordPromptProgress(progress) {
      if (!progress || typeof progress !== "object") return;
      const total = readPromptTokenCount(progress.total);
      const processed = readTokenCount(progress.processed);
      const cached = readTokenCount(progress.cache) ?? 0;
      const timeMs = Number(progress.time_ms);
      if (total !== null) promptTokens = total;
      if (processed === null || !Number.isFinite(timeMs) || timeMs <= 0) return;
      const measuredTokens = Math.max(0, Math.min(processed, total ?? processed) - cached);
      if (measuredTokens > 0) {
        promptTimingRate = measuredTokens * 1000 / timeMs;
      }
    }

    function recordPromptTimingFields(source) {
      if (!source || typeof source !== "object") return;
      const reportedPromptTokens = readPromptTokenCount(source.prompt_n ?? source.prompt_tokens);
      const reportedPromptRate = readTimingRate(source, "prompt_per_second");
      const promptMs = Number(source.prompt_ms);
      if (reportedPromptRate !== null) {
        promptTimingRate = reportedPromptRate;
      } else if (reportedPromptTokens !== null && reportedPromptTokens > 0
        && Number.isFinite(promptMs) && promptMs > 0) {
        promptTimingRate = reportedPromptTokens * 1000 / promptMs;
      }
    }

    function recordDecodeTokens(count, exact, at) {
      if (!Number.isFinite(count) || count <= 0) return;
      if (firstDecodeAt === null) firstDecodeAt = at;
      if (lastDecodeAt !== null && at > lastDecodeAt) {
        const measuredRate = count * 1000 / (at - lastDecodeAt);
        liveDecodeRate = measuredRate;
        recordDecodeRateSample(measuredRate, !exact, at, "browser", at - lastDecodeAt, count);
        liveDecodeIsProvisional = !exact;
      }
      // The first emitted token establishes the decode baseline. It has no
      // preceding interval, so it never becomes a zero-rate Low/P5 sample.
      lastDecodeAt = at;
    }

    function recordEstimatedDecodeProgress(at) {
      const tokens = estimatedCompletionTokens;
      if (tokens <= 0) return;
      if (firstDecodeAt === null) firstDecodeAt = at;
      if (lastEstimatedDecodeObservation === null) {
        lastEstimatedDecodeObservation = {at, tokens};
      }
      lastDecodeAt = at;
      const baseline = lastEstimatedDecodeObservation;
      const elapsedMs = at - baseline.at;
      const addedTokens = tokens - baseline.tokens;
      if (elapsedMs < samplingWindowMs || addedTokens <= 0) return;
      // A cumulative window avoids turning tightly batched SSE writes into
      // implausible per-chunk speed spikes.
      const rate = addedTokens * 1000 / elapsedMs;
      liveDecodeRate = rate;
      liveDecodeIsProvisional = true;
      lastEstimatedDecodeObservation = {at, tokens};
      recordDecodeRateSample(rate, true, at, "browser", elapsedMs);
    }

    function recordDecodeRateSample(
      rate,
      provisional,
      at = performance.now(),
      source = "browser",
      durationMs = null,
      tokenCount = null,
    ) {
      if (!Number.isFinite(rate) || rate <= 0) return;
      decodeRateSamples.push({
        rate,
        provisional,
        source,
        elapsed: Math.max(0, (at - startedAt) / 1000),
        durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 1,
        tokenCount: Number.isFinite(tokenCount) && tokenCount > 0 ? tokenCount : null,
      });
    }

    function recordServerDecodeRate(at, durationMs, tokenCount) {
      if (!Number.isFinite(durationMs) || durationMs <= 0 || !Number.isFinite(tokenCount) || tokenCount <= 0) return;
      serverDecodeBatches.push({durationMs, tokenCount});
      if (serverDecodeBatches.length > 24) serverDecodeBatches.shift();

      let remainingMs = liveDecodeWindowMs;
      let windowMs = 0;
      let windowTokens = 0;
      for (let index = serverDecodeBatches.length - 1; index >= 0 && remainingMs > 0; index -= 1) {
        const batch = serverDecodeBatches[index];
        const includedMs = Math.min(batch.durationMs, remainingMs);
        windowMs += includedMs;
        windowTokens += batch.tokenCount * includedMs / batch.durationMs;
        remainingMs -= includedMs;
      }
      const rollingRate = windowTokens * 1000 / windowMs;
      if (!Number.isFinite(rollingRate) || rollingRate <= 0) return;
      liveDecodeRate = rollingRate;
      liveDecodeIsProvisional = false;
      recordDecodeRateSample(rollingRate, false, at, "server", durationMs, tokenCount);
    }

    function decodeRateSummary() {
      if (cachedDecodeRateSampleCount === decodeRateSamples.length && cachedDecodeRateSummary) {
        return cachedDecodeRateSummary;
      }
      if (!decodeRateSamples.length) {
        cachedDecodeRateSampleCount = 0;
        cachedDecodeRateSummary = {
          peak: null,
          mid: null,
          mean: null,
          low: null,
          peakProvisional: true,
          midProvisional: true,
          meanProvisional: true,
          lowProvisional: true,
        };
        return cachedDecodeRateSummary;
      }

      const sortedSamples = [...decodeRateSamples].sort((left, right) => left.rate - right.rate);
      const sampleWeight = (sample) => Number.isFinite(sample.durationMs) && sample.durationMs > 0
        ? sample.durationMs
        : 1;
      const totalWeight = sortedSamples.reduce((total, sample) => total + sampleWeight(sample), 0);
      const average = (samples) => samples.reduce((total, sample) => {
        if (Number.isFinite(sample.tokenCount) && sample.tokenCount > 0) {
          return total + sample.tokenCount;
        }
        return total + sample.rate * sampleWeight(sample) / 1000;
      }, 0) * 1000 / totalWeight;
      const percentile = (fraction) => {
        const targetWeight = totalWeight * fraction;
        let accumulatedWeight = 0;
        const selected = sortedSamples.find((sample) => {
          accumulatedWeight += sampleWeight(sample);
          return accumulatedWeight >= targetWeight;
        }) || sortedSamples.at(-1);
        return {
          value: selected.rate,
          provisional: selected.provisional,
        };
      };
      const peak = percentile(0.95);
      const mid = percentile(0.5);
      const low = percentile(0.05);
      cachedDecodeRateSampleCount = decodeRateSamples.length;
      cachedDecodeRateSummary = {
        peak: peak.value,
        mid: mid.value,
        mean: average(sortedSamples),
        low: low.value,
        peakProvisional: peak.provisional,
        midProvisional: mid.provisional,
        meanProvisional: sortedSamples.some((sample) => sample.provisional),
        lowProvisional: low.provisional,
      };
      return cachedDecodeRateSummary;
    }

    function finalBrowserDecodeRate() {
      const totalTokens = completionTokens ?? estimatedCompletionTokens;
      if (!Number.isFinite(totalTokens) || totalTokens <= 1) return null;
      if (firstDecodeAt === null || lastDecodeAt === null || lastDecodeAt <= firstDecodeAt) return null;
      return (totalTokens - 1) * 1000 / (lastDecodeAt - firstDecodeAt);
    }

    function useFinalDecodeRate() {
      if (latestServerDecodeRate !== null) {
        finalDecodeRate = latestServerDecodeRate;
        finalDecodeIsProvisional = false;
        return;
      }

      const browserRate = finalBrowserDecodeRate();
      if (browserRate === null) return;
      finalDecodeRate = browserRate;
      // Token IDs and SGLang's continuous usage make every measured stream
      // boundary exact. Other endpoints retain the approximation marker.
      finalDecodeIsProvisional = completionTokens === null || streamedCompletionTokens < completionTokens;
    }

    function recordLocalFields(event, choice, at) {
      let exactDelta = 0;
      let cumulativeCompletionTokens = null;

      const eventPromptTokenIds = countTokenIds(event.prompt_token_ids);
      const choicePromptTokenIds = choice && countTokenIds(choice.prompt_token_ids);
      const promptTokenIdCount = eventPromptTokenIds ?? choicePromptTokenIds;
      if (promptTokenIdCount !== null && promptTokenIdCount > 0) promptTokens = promptTokenIdCount;

      const completionTokenIds = choice && countTokenIds(choice.token_ids);
      if (completionTokenIds !== null && completionTokenIds > 0) {
        completionTokens = (completionTokens || 0) + completionTokenIds;
        streamedCompletionTokens += completionTokenIds;
        exactDelta += completionTokenIds;
      }

      for (const metadata of [event.meta_info, choice && choice.meta_info]) {
        if (!metadata || typeof metadata !== "object") continue;
        const reportedPromptTokens = readPromptTokenCount(metadata.prompt_tokens);
        const reportedCompletionTokens = readTokenCount(metadata.completion_tokens);
        if (reportedPromptTokens !== null) promptTokens = reportedPromptTokens;
        if (reportedCompletionTokens !== null) {
          completionTokens = reportedCompletionTokens;
          cumulativeCompletionTokens = Math.max(cumulativeCompletionTokens || 0, reportedCompletionTokens);
        }
      }

      for (const timings of [event.timings, choice && choice.timings]) {
        const reportedPromptTokens = readPromptTokenCount(timings && timings.prompt_n);
        const reportedCompletionTokens = readTokenCount(timings && timings.predicted_n);
        const reportedDecodeRate = readTimingRate(timings, "predicted_per_second");
        if (reportedPromptTokens !== null) promptTokens = reportedPromptTokens;
        if (reportedCompletionTokens !== null) {
          completionTokens = reportedCompletionTokens;
          cumulativeCompletionTokens = Math.max(cumulativeCompletionTokens || 0, reportedCompletionTokens);
        }
        recordPromptTimingFields(timings);
        if (reportedDecodeRate !== null) {
          latestServerDecodeRate = reportedDecodeRate;
        }

        // MTP/speculative decoding validates several tokens together. Only a
        // predicted_ms advance marks a new batch. SSE events in between carry
        // more tokens from the same completed batch and must not replace the
        // prior batch checkpoint.
        const predictedMs = Number(timings && timings.predicted_ms);
        const hasTimingTotals = reportedCompletionTokens !== null
          && Number.isFinite(predictedMs)
          && predictedMs >= 0;
        if (hasTimingTotals && !hasServerDecodeTimings && !isStrata) {
          // Stop mixing SSE arrival jitter with the model's own token timings.
          hasServerDecodeTimings = true;
          decodeRateSamples.length = 0;
          liveDecodeRate = null;
        }
        if (hasTimingTotals && predictedMs > 0) {
          if (lastTimingPredictedMs === null || predictedMs < lastTimingPredictedMs) {
            lastTimingPredictedTokens = reportedCompletionTokens;
            lastTimingPredictedMs = predictedMs;
          } else if (predictedMs > lastTimingPredictedMs) {
            if (reportedCompletionTokens > lastTimingPredictedTokens) {
              recordServerDecodeRate(
                at,
                predictedMs - lastTimingPredictedMs,
                reportedCompletionTokens - lastTimingPredictedTokens,
              );
            }
            lastTimingPredictedTokens = reportedCompletionTokens;
            lastTimingPredictedMs = predictedMs;
          }
        }
      }

      if (framework === "sglang") {
        const reportedCompletionTokens = readTokenCount(event.usage && event.usage.completion_tokens);
        if (reportedCompletionTokens !== null) {
          cumulativeCompletionTokens = Math.max(cumulativeCompletionTokens || 0, reportedCompletionTokens);
        }
      }

      if (cumulativeCompletionTokens !== null && cumulativeCompletionTokens > streamedCompletionTokens) {
        const missingTokens = cumulativeCompletionTokens - streamedCompletionTokens;
        streamedCompletionTokens = cumulativeCompletionTokens;
        exactDelta += missingTokens;
      }
      // Strata reports predicted_n only on the final chunk. It is the whole
      // response, not a new batch emitted since the previous SSE event.
      if (exactDelta > 0 && !hasServerDecodeTimings && !(isStrata && event.usage)) {
        recordDecodeTokens(exactDelta, true, at);
      }
      return exactDelta;
    }

    function render() {
      const currentTime = now();
      const ttftSeconds = firstContentAt === null ? null : (firstContentAt - startedAt) / 1000;
      const wallSeconds = (currentTime - startedAt) / 1000;
      const provisionalCompletionTokens = estimatedCompletionTokens > 0 ? estimatedCompletionTokens : null;
      const visiblePromptTokens = promptTokens === null ? provisionalPromptTokens : promptTokens;
      const visibleCompletionTokens = completionTokens === null
        ? provisionalCompletionTokens
        : completionTokens;
      const promptTokS = promptTimingRate ?? (
        visiblePromptTokens !== null && ttftSeconds && ttftSeconds > 0
          ? visiblePromptTokens / ttftSeconds
          : null
      );
      // llama.cpp's predicted_per_second is its cumulative model-side decode
      // rate and is the best Overall Decode Speed. The live trend uses a short
      // rolling window of verification batches to preserve variation without
      // letting one short MTP batch dominate the visible current rate.
      const decodeTokS = finalDecodeRate ?? latestServerDecodeRate ?? liveDecodeRate;
      const decodeIsProvisional = finalDecodeRate !== null
        ? finalDecodeIsProvisional
        : latestServerDecodeRate === null && (liveDecodeRate === null || liveDecodeIsProvisional);
      const decodeRateStats = decodeRateSummary();
      const reasoningSeconds = firstReasoningAt === null
        ? null
        : Math.max(0, ((firstAnswerAt ?? currentTime) - firstReasoningAt) / 1000);
      const answerSeconds = firstAnswerAt === null
        ? null
        : Math.max(0, ((finishedAt ?? currentTime) - firstAnswerAt) / 1000);
      const thinkingStartSeconds = firstReasoningAt === null
        ? null
        : Math.max(0, (firstReasoningAt - startedAt) / 1000);
      const answerStartSeconds = firstAnswerAt === null
        ? null
        : Math.max(0, (firstAnswerAt - startedAt) / 1000);
      const phase = (tokens, seconds, provisional) => ({
        tokens: tokens > 0 ? tokens : null,
        seconds,
        tok_s: seconds && seconds > 0 && tokens > 0 ? tokens / seconds : null,
        provisional,
      });
      updateMetrics({
        prompt_tokens: visiblePromptTokens,
        prompt_tok_s: promptTokS,
        decode_tok_s: decodeTokS,
        live_decode_tok_s: liveDecodeRate,
        peak_decode_tok_s: decodeRateStats.peak,
        mid_decode_tok_s: decodeRateStats.mid,
        mean_decode_tok_s: decodeRateStats.mean,
        low_decode_tok_s: decodeRateStats.low,
        completion_tokens: visibleCompletionTokens,
        ttft_s: ttftSeconds,
        decode_duration_s: ttftSeconds === null ? 0 : Math.max(0, wallSeconds - ttftSeconds),
        wall_s: wallSeconds,
        prompt_tokens_provisional: promptTokens === null,
        prompt_rate_provisional: promptTimingRate === null,
        decode_provisional: decodeIsProvisional,
        live_decode_provisional: liveDecodeIsProvisional,
        peak_decode_provisional: decodeRateStats.peakProvisional,
        mid_decode_provisional: decodeRateStats.midProvisional,
        mean_decode_provisional: decodeRateStats.meanProvisional,
        low_decode_provisional: decodeRateStats.lowProvisional,
        decode_samples: decodeRateSamples,
        decode_complete: finishedAt !== null,
        thinking_start_s: thinkingStartSeconds,
        answer_start_s: answerStartSeconds,
        completion_provisional: completionTokens === null,
        phases: {
          thinking: phase(reasoningTokens, reasoningSeconds, !reasoningTokensExact),
          answer: phase(answerTokens, answerSeconds, !answerTokensExact),
        },
      });
    }

    const refreshTimer = window.setInterval(render, 100);

    return {
      recordEvent(event, choice, pieces = {}) {
        if (!event || typeof event !== "object") return;
        const eventTime = performance.now();
        recordUsage(event.usage);
        recordUsage(event.metrics);
        recordPromptTimingFields(event.metrics);
        recordPromptTimingFields(choice && choice.metrics);
        if (event.prompt_progress) recordPromptProgress(event.prompt_progress);
        if (choice && choice.prompt_progress) recordPromptProgress(choice.prompt_progress);
        const exactTokenDelta = recordLocalFields(event, choice, eventTime);

        const reasoningPiece = typeof pieces.reasoning === "string" ? pieces.reasoning : "";
        const contentPiece = typeof pieces.content === "string" ? pieces.content : "";
        const pieceTokenCount = choice && countTokenIds(choice.token_ids);
        const estimatedReasoningTokens = estimateTextTokens(reasoningPiece);
        const estimatedAnswerTokens = estimateTextTokens(contentPiece);
        if (reasoningPiece || estimatedReasoningTokens > 0) {
          if (firstReasoningAt === null) firstReasoningAt = eventTime;
          lastReasoningAt = eventTime;
          const hasExactReasoningTokens = pieceTokenCount !== null && pieceTokenCount > 0 && !contentPiece;
          reasoningTokens += hasExactReasoningTokens ? pieceTokenCount : estimatedReasoningTokens;
          reasoningTokensExact = reasoningTokensExact || hasExactReasoningTokens;
        }
        if (contentPiece || estimatedAnswerTokens > 0) {
          if (firstAnswerAt === null) firstAnswerAt = eventTime;
          lastAnswerAt = eventTime;
          const hasExactAnswerTokens = pieceTokenCount !== null && pieceTokenCount > 0 && !reasoningPiece;
          answerTokens += hasExactAnswerTokens ? pieceTokenCount : estimatedAnswerTokens;
          answerTokensExact = answerTokensExact || hasExactAnswerTokens;
        }
        const generatedTokenIds = choice && countTokenIds(choice.token_ids);
        if (firstContentAt === null && (reasoningPiece || contentPiece || (generatedTokenIds || 0) > 0)) {
          firstContentAt = eventTime;
        }
        if (reasoningPiece || contentPiece) recordEstimatedText(reasoningPiece + contentPiece);
        if (exactTokenDelta === 0 && !hasServerDecodeTimings) {
          if (reasoningPiece || contentPiece) recordEstimatedDecodeProgress(eventTime);
        }
      },
      finish({completed = false} = {}) {
        if (finishedAt !== null) return;
        finishedAt = performance.now();
        if (completed && !hasServerDecodeTimings && !decodeRateSamples.length
          && lastEstimatedDecodeObservation && lastDecodeAt > firstDecodeAt
          && estimatedCompletionTokens > lastEstimatedDecodeObservation.tokens) {
          const elapsedMs = lastDecodeAt - firstDecodeAt;
          recordDecodeRateSample(
            (estimatedCompletionTokens - lastEstimatedDecodeObservation.tokens) * 1000 / elapsedMs,
            true, lastDecodeAt, "browser", elapsedMs,
          );
        }
        if (completed) useFinalDecodeRate();
        window.clearInterval(refreshTimer);
        render();
      },
    };
  }

  function resetMetrics() {
    promptTokenCountEl.textContent = "--";
    promptThroughputEl.textContent = "--";
    decodeSpeedEl.textContent = "--";
    peakDecodeSpeedEl.textContent = "--";
    midDecodeSpeedEl.textContent = "--";
    meanDecodeSpeedEl.textContent = "--";
    lowDecodeSpeedEl.textContent = "--";
    latestDecodeSamples = [];
    lastDrawnDecodeSampleCount = 0;
    lastDrawnDecodeComplete = false;
    latestDecodeWallSeconds = 0;
    latestDecodeTTFTSeconds = 0;
    latestDecodeDurationSeconds = 0;
    latestDecodeComplete = false;
    latestDecodeThinkingStartSeconds = null;
    latestDecodeAnswerStartSeconds = null;
    decodeChartMaxEl.textContent = "--";
    decodeChartMinEl.textContent = "--";
    decodeSampleCountEl.textContent = "0";
    decodeChartEmptyEl.hidden = false;
    thinkingTokensEl.textContent = "--";
    thinkingTimeEl.textContent = "--";
    thinkingSpeedEl.textContent = "--";
    answerTokensEl.textContent = "--";
    answerTimeEl.textContent = "--";
    answerSpeedEl.textContent = "--";
    drawDecodeChart();
    tokensEl.textContent = "--";
    ttftEl.textContent = "--";
    wallTimeEl.textContent = "--";
  }

  function ensureEmptyStateCleared() {
    const emptyState = chatEl.querySelector(".emptyState");
    if (emptyState) {
      emptyState.remove();
    }
  }

  function renderEmptyState() {
    chatEl.innerHTML = "";
    const emptyState = document.createElement("div");
    emptyState.className = "emptyState";
    emptyState.textContent = t("emptyState");
    chatEl.appendChild(emptyState);
  }

  function scrollChatToBottom() {
    chatEl.scrollTop = chatEl.scrollHeight;
  }

  function isNearBottom(element) {
    return element.scrollHeight - element.scrollTop - element.clientHeight <= chatScrollThreshold;
  }

  function isChatNearBottom() {
    return isNearBottom(chatEl);
  }

  function renderAssistantMessage(body, text) {
    if (!text || !window.marked || !window.DOMPurify) {
      body.textContent = text;
      return;
    }

    let fragment;
    try {
      const markdownHtml = window.marked.parse(String(text), {breaks: true, gfm: true});
      fragment = window.DOMPurify.sanitize(markdownHtml, {
        USE_PROFILES: {html: true},
        RETURN_DOM_FRAGMENT: true,
      });
    } catch {
      body.textContent = text;
      return;
    }

    if (!fragment.textContent?.trim() && !fragment.querySelector?.("img, audio, video, hr")) {
      body.textContent = text;
      return;
    }
    body.replaceChildren(fragment);

    for (const link of body.querySelectorAll("a")) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }

    for (const code of body.querySelectorAll("pre > code")) {
      const block = code.parentElement;
      const codeActions = document.createElement("div");
      codeActions.className = "codeActions";

      const languageClass = Array.from(code.classList).find((name) => name.startsWith("language-"));
      const language = languageClass ? languageClass.slice("language-".length).toLowerCase() : "";
      const documentLanguage = language === "htm" ? "html" : language;

      if (documentLanguage === "html" || documentLanguage === "svg") {
        const preview = document.createElement("button");
        preview.className = "messageAction previewBtn";
        preview.type = "button";
        preview.textContent = "\u25b6";
        preview.dataset.action = "preview";
        refreshActionButton(preview);
        preview.title = "Open sandboxed preview";
        preview.addEventListener("click", () => openPreview(code.textContent || ""));
        codeActions.appendChild(preview);

        const saveButton = document.createElement("button");
        saveButton.className = "messageAction codeSaveButton";
        saveButton.type = "button";
        saveButton.textContent = "\u21e9";
        saveButton.dataset.action = "save";
        refreshActionButton(saveButton);
        saveButton.addEventListener("click", () => saveCodeBlock(code.textContent || "", documentLanguage));
        codeActions.appendChild(saveButton);
      }

      const copyButton = document.createElement("button");
      copyButton.className = "messageAction codeCopyButton";
      copyButton.type = "button";
      copyButton.textContent = "\u29c9";
      copyButton.dataset.action = "copy";
      refreshActionButton(copyButton);
      copyButton.addEventListener("click", () => copyText(code.textContent || "", copyButton));
      codeActions.appendChild(copyButton);
      block.after(codeActions);
    }
  }

  function renderReasoningMessage(reasoningMessage, piece) {
    const shouldFollowOutput = isNearBottom(reasoningMessage.body);
    reasoningMessage.rawText += piece;
    reasoningMessage.container.hidden = false;
    if (!reasoningMessage.liveTextNode) {
      reasoningMessage.liveTextNode = document.createTextNode("");
      reasoningMessage.body.appendChild(reasoningMessage.liveTextNode);
    }
    reasoningMessage.liveTextNode.appendData(piece);
    if (shouldFollowOutput) reasoningMessage.body.scrollTop = reasoningMessage.body.scrollHeight;
  }

  function messageText(message) {
    return String(message.rawText || "");
  }

  function filenameTimestamp() {
    return new Date().toISOString().replaceAll(":", "-").replace(/\.\d{3}Z$/, "Z");
  }

  function fileDetailsForLanguage(language) {
    return language === "svg"
      ? {extension: "svg", type: "image/svg+xml;charset=utf-8"}
      : {extension: "html", type: "text/html;charset=utf-8"};
  }

  function singleDocumentCodeBlock(text) {
    const match = String(text).trim().match(/^```(html|htm|svg)\s*\r?\n([\s\S]*?)\r?\n?```$/i);
    if (!match) return null;
    const language = match[1].toLowerCase() === "svg" ? "svg" : "html";
    return {text: match[2], ...fileDetailsForLanguage(language)};
  }

  function rawDocumentMarkup(text) {
    const markup = String(text || "").trim();
    if (!markup) return null;
    if (/^<svg\b/i.test(markup)) {
      return {text: markup, ...fileDetailsForLanguage("svg")};
    }
    if (/^(?:<!doctype\s+html[^>]*>\s*)?<html\b/i.test(markup)) {
      return {text: markup, ...fileDetailsForLanguage("html")};
    }
    if (/^<(?:style|main|section|article|div|canvas)\b/i.test(markup)) {
      return {text: markup, ...fileDetailsForLanguage("html")};
    }
    return null;
  }

  function documentMarkup(text) {
    return singleDocumentCodeBlock(text) || rawDocumentMarkup(text);
  }

  function messageFilename(message, extension = null) {
    const role = message.role === "assistant" ? "answer" : message.role;
    const defaultExtension = message.role === "assistant" ? "md" : "txt";
    return `llm-speed-chat-${role}-${filenameTimestamp()}.${extension || defaultExtension}`;
  }

  function downloadTextFile(text, filename, type) {
    const blob = new Blob([text], {type});
    const url = URL.createObjectURL(blob);
    const download = document.createElement("a");
    download.href = url;
    download.download = filename;
    document.body.appendChild(download);
    download.click();
    download.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function setActionState(button, label, state) {
    const originalLabel = button.dataset.label;
    const originalTitle = button.dataset.title;
    button.dataset.state = state;
    button.setAttribute("aria-label", label);
    button.title = label;
    window.setTimeout(() => {
      button.dataset.state = "";
      button.setAttribute("aria-label", originalLabel);
      button.title = originalTitle;
    }, 1200);
  }

  async function copyText(text, button) {
    if (!text) return;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const fallback = document.createElement("textarea");
        fallback.value = text;
        fallback.setAttribute("readonly", "");
        fallback.style.position = "fixed";
        fallback.style.opacity = "0";
        document.body.appendChild(fallback);
        fallback.focus();
        fallback.select();
        const copied = document.execCommand("copy");
        fallback.remove();
        if (!copied) throw new Error("copy failed");
      }
      setActionState(button, t("copied"), "copied");
    } catch {
      setActionState(button, t("copyFailed"), "error");
    }
  }

  async function copyMessage(message, button) {
    return copyText(messageText(message), button);
  }

  function saveMessage(message) {
    const text = messageText(message);
    if (!text) return;
    const documentCode = message.role === "assistant" ? documentMarkup(text) : null;
    downloadTextFile(
      documentCode ? documentCode.text : text,
      messageFilename(message, documentCode && documentCode.extension),
      documentCode ? documentCode.type : "text/plain;charset=utf-8"
    );
  }

  function saveCodeBlock(text, language) {
    const details = fileDetailsForLanguage(language);
    downloadTextFile(text, `llm-speed-chat-code-${filenameTimestamp()}.${details.extension}`, details.type);
  }

  function appendActionButton(actions, icon, action, onClick) {
    const button = document.createElement("button");
    button.className = "messageAction";
    button.type = "button";
    button.textContent = icon;
    button.dataset.action = action;
    refreshActionButton(button);
    button.addEventListener("click", onClick);
    actions.appendChild(button);
    return button;
  }

  function addMessageActions(message) {
    const actions = document.createElement("div");
    actions.className = "messageActions";
    message.actions = actions;
    const copyButton = appendActionButton(actions, "\u29c9", "copy", () => copyMessage(message, copyButton));
    appendActionButton(actions, "\u21e9", "save", () => saveMessage(message));
    if (message.role === "user") {
      appendActionButton(actions, "\u21bb", "retry", () => retryMessage(message));
    }
    updateAssistantPreviewAction(message);
    message.container.appendChild(actions);
  }

  function updateAssistantPreviewAction(message) {
    if (message.role !== "assistant" || !message.actions) return;
    const documentCode = rawDocumentMarkup(messageText(message));
    if (!documentCode) {
      if (message.previewButton) message.previewButton.hidden = true;
      return;
    }
    if (!message.previewButton) {
      message.previewButton = appendActionButton(message.actions, "\u25b6", "preview", () => {
        const currentDocument = rawDocumentMarkup(messageText(message));
        if (currentDocument) openPreview(currentDocument.text);
      });
    }
    message.previewButton.hidden = false;
  }

  function addReasoningActions(reasoningMessage) {
    const actions = document.createElement("div");
    actions.className = "messageActions reasoningActions";
    const copyButton = appendActionButton(actions, "\u29c9", "copy", () => copyMessage(reasoningMessage, copyButton));
    appendActionButton(actions, "\u21e9", "save", () => saveMessage(reasoningMessage));
    reasoningMessage.container.appendChild(actions);
  }

  function appendMessage(role, text = "", extraClass = "") {
    ensureEmptyStateCleared();
    const container = document.createElement("article");
    container.className = `msg ${role}${extraClass ? ` ${extraClass}` : ""}`;

    const body = document.createElement("div");
    body.className = "messageBody";
    if (role === "assistant") renderAssistantMessage(body, text); else body.textContent = text;
    container.appendChild(body);

    const message = {container, body, rawText: text, role};

    if (role === "assistant") {
      const turn = document.createElement("div");
      turn.className = "assistantTurn";

      const reasoningContainer = document.createElement("aside");
      reasoningContainer.className = "reasoningMessage";
      reasoningContainer.hidden = true;
      const reasoningLabel = document.createElement("div");
      reasoningLabel.className = "reasoningLabel";
      reasoningLabel.textContent = t("thinkingLabel");
      const reasoningBody = document.createElement("div");
      reasoningBody.className = "reasoningContent";
      reasoningContainer.append(reasoningLabel, reasoningBody);

      message.reasoning = {container: reasoningContainer, body: reasoningBody, rawText: "", role: "thinking"};
      addReasoningActions(message.reasoning);
      addMessageActions(message);
      turn.append(reasoningContainer, container);
      chatEl.appendChild(turn);
      scrollChatToBottom();
      return message;
    }

    addMessageActions(message);
    chatEl.appendChild(container);
    scrollChatToBottom();
    return message;
  }

  function previewPolicy() {
    if (previewMode === "interactive") {
      return "default-src 'none'; img-src data: blob: http: https:; style-src 'unsafe-inline' http: https:; script-src 'unsafe-inline' http: https:; connect-src http: https:; font-src data: http: https:; media-src data: blob: http: https:; frame-src http: https:; form-action http: https:; base-uri 'none';";
    }
    return "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none';";
  }

  function renderPreview() {
    const sandbox = previewMode === "interactive"
      ? "allow-scripts allow-forms allow-modals allow-popups"
      : "allow-scripts";
    previewFrame.setAttribute("sandbox", sandbox);
    previewFrame.srcdoc = `<meta http-equiv="Content-Security-Policy" content="${previewPolicy()}">${previewMarkup}`;
  }

  function updatePreviewModeUI() {
    if (!previewMetaEl) return;
    const isInteractive = previewMode === "interactive";
    previewMetaEl.textContent = t(isInteractive ? "interactivePreviewMeta" : "htmlPreviewMeta");
    standardPreviewBtn.classList.toggle("active", !isInteractive);
    standardPreviewBtn.setAttribute("aria-pressed", String(!isInteractive));
    interactivePreviewBtn.classList.toggle("active", isInteractive);
    interactivePreviewBtn.setAttribute("aria-pressed", String(isInteractive));
  }

  function setPreviewMode(mode) {
    previewMode = mode === "interactive" ? "interactive" : "standard";
    updatePreviewModeUI();
    if (!previewModal.hidden) renderPreview();
  }

  function openPreview(markup) {
    previewMarkup = markup;
    previewMode = "standard";
    updatePreviewModeUI();
    renderPreview();
    previewModal.hidden = false;
    closePreviewBtn.focus();
  }

  function closePreview() {
    previewModal.hidden = true;
    previewFrame.srcdoc = "";
    previewMarkup = "";
  }

  function renderAttachments() {
    attachmentsEl.textContent = "";
    attachments.forEach((item, index) => {
      const chip = document.createElement("div"); chip.className = "attachmentChip";
      if (item.preview) { const img = document.createElement("img"); img.src = item.preview; chip.append(img); }
      const label = document.createElement("span"); label.textContent = item.name; chip.append(label);
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "x"; remove.title = "Remove attachment";
      remove.addEventListener("click", () => { attachments.splice(index, 1); renderAttachments(); renderRequestSizeHint(); renderControlState(); });
      chip.append(remove); attachmentsEl.append(chip);
    });
  }

  async function addFiles(files) {
    for (const file of files) {
      if (file.size > 8 * 1024 * 1024) throw new Error(`${file.name} exceeds the 8 MB attachment limit.`);
      const dataUrl = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
      let text = null;
      if (file.type.startsWith("text/") || /\.(md|json|csv|html|js|css)$/i.test(file.name)) text = await file.text();
      attachments.push({name: file.name, type: file.type || "application/octet-stream", dataUrl, text, preview: file.type.startsWith("image/") ? dataUrl : null});
    }
    fileInput.value = ""; renderAttachments(); renderRequestSizeHint(); renderControlState();
  }

  function setMessageNote(message, text) {
    const existing = message.container.querySelector(".msgNote");
    if (existing) {
      existing.textContent = text;
      scrollChatToBottom();
      return;
    }

    const note = document.createElement("div");
    note.className = "msgNote";
    note.textContent = text;
    message.container.appendChild(note);
    scrollChatToBottom();
  }

  function buildChatContent(text) {
    const content = [{type: "text", text}];
    for (const item of attachments) {
      if (item.text !== null) content.push({type: "text", text: `\n\n[Attached file: ${item.name}]\n${item.text}`});
      else if (item.type.startsWith("image/")) content.push({type: "image_url", image_url: {url: item.dataUrl}});
      else if (item.type.startsWith("audio/")) content.push({type: "input_audio", input_audio: {data: item.dataUrl.split(",", 2)[1], format: item.type.split("/")[1]}});
    }
    return content.length === 1 ? text : content;
  }

  function buildChatPayload(text, contentOverride = null) {
    const content = contentOverride === null ? buildChatContent(text) : contentOverride;
    const framework = currentFramework();
    // Endpoint capabilities come from detected metadata. The Framework control may
    // be retained from an older session purely as a metrics override.
    const isExLlamaEndpoint = detectedFramework === "exllama" || framework === "exllama";
    const payload = {
      ...buildConnectionPayload(),
      model: currentModel(),
      messages: history.concat([{role: "user", content}]),
      stream: true,
      // OpenAI-compatible servers may return exact final token usage in the stream.
      stream_options: {include_usage: true},
      max_tokens: Math.max(1, Math.trunc(Number(maxTokensEl.value) || CONFIG.defaultMaxTokens)),
      temperature: Number.isFinite(Number(tempEl.value))
        ? Number(tempEl.value)
        : CONFIG.defaultTemperature,
    };

    const advancedCustom = advancedOptionsToggleEl.getAttribute("aria-expanded") === "true";
    if (advancedCustom) {
      const budget = thinkingBudgetTokens();
      if (reasoningEnabled() && !thinkingBudgetDefaultEl.checked) payload.thinking_budget_tokens = budget;
      const topP = Number(topPEl.value);
      const topK = Math.trunc(Number(topKEl.value));
      const minP = Number(minPEl.value);
      const isStrata = framework === "strata";
      if (!topPDefaultEl.checked && Number.isFinite(topP) && topP >= (isStrata ? 0.01 : 0) && topP <= 1) payload.top_p = topP;
      if (!topKDefaultEl.checked && Number.isFinite(topK) && topK >= (isStrata ? 1 : 0) && (!isStrata || topK <= 64)) payload.top_k = topK;
      if (!minPDefaultEl.checked && Number.isFinite(minP) && minP >= 0 && minP <= 1) payload.min_p = minP;
    }

    // Muse Glimmer on vLLM uses reasoning_effort and always reasons.
    if (!isVllmMuseGlimmer()) {
      if (isExLlamaEndpoint) {
        payload.enable_thinking = reasoningEnabled();
      } else if (!modelsWithoutTemplateKwargs.has(templateSupportKey(payload.model))) {
        payload.chat_template_kwargs = {enable_thinking: reasoningEnabled()};
      }
    }
    if (reasoningEffortEl.value !== "off" && reasoningEffortEl.value !== "auto") {
      payload.reasoning_effort = reasoningEffortEl.value;
    }

    if (framework === "sglang") {
      // SGLang chat streams expose exact cumulative usage through this standard extension.
      payload.stream_options.continuous_usage_stats = true;
    }
    if (framework === "llamacpp" || framework === "vllm") {
      // These local servers return request-scoped exact token IDs in their chat stream.
      payload.return_token_ids = true;
    }
    if (framework === "llamacpp") {
      payload.timings_per_token = true;
    }
    if (
      ["strata", "maya", "basalt"].includes(framework)
      || ["strata", "maya", "basalt"].includes(detectedFramework)
    ) {
      payload.return_progress = true;
    }
    return payload;
  }

  function estimateRequestBytes(text) {
    const draft = String(text || "").trim();
    if (!draft || !currentModel()) {
      return 0;
    }
    return textEncoder.encode(JSON.stringify(buildChatPayload(draft))).length;
  }

  function renderRequestSizeHint() {
    const requestBytes = estimateRequestBytes(promptEl.value);
    requestSizeHintEl.dataset.state = requestBytes > CONFIG.maxRequestBytes ? "error" : "";
    requestSizeHintEl.textContent = `Estimated request size: ${formatBytes(requestBytes)} / ${formatBytes(CONFIG.maxRequestBytes)}.`;
  }

  function renderControlState() {
    const hasPrompt = Boolean(promptEl.value.trim());
    const hasTarget = Boolean(currentUpstreamBaseUrl() && currentModel());
    const isRunning = Boolean(activeRequestController);

    sendBtn.disabled = !hasPrompt || !hasTarget || isRunning;
    cancelBtn.disabled = !isRunning;
    clearBtn.disabled = isRunning || (!history.length && !promptEl.value.trim() && chatEl.querySelectorAll(".msg").length === 0);
    connectBtn.disabled = !currentUpstreamBaseUrl() || Boolean(modelLoadController) || isRunning;

    apiBaseUrlEl.disabled = isRunning;
    apiKeyEl.disabled = isRunning;
    modelEl.disabled = isRunning;
    maxTokensEl.disabled = isRunning;
    tempEl.disabled = isRunning;
    reasoningEffortEl.disabled = isRunning;
    thinkingBudgetEl.disabled = isRunning || !reasoningEnabled() || thinkingBudgetDefaultEl.checked;
    topPEl.disabled = isRunning || topPDefaultEl.checked;
    topKEl.disabled = isRunning || topKDefaultEl.checked;
    minPEl.disabled = isRunning || minPDefaultEl.checked;
    samplingTimeEl.disabled = isRunning;
    thinkingBudgetDefaultEl.disabled = isRunning || !reasoningEnabled();
    topPDefaultEl.disabled = isRunning;
    topKDefaultEl.disabled = isRunning;
    minPDefaultEl.disabled = isRunning;
    advancedOptionsToggleEl.disabled = isRunning;
    metricBackendEl.disabled = isRunning;
  }

  function replaceModelOptions(models) {
    modelOptionsEl.innerHTML = "";
    for (const model of models) {
      if (!model || typeof model.id !== "string") continue;
      const option = document.createElement("option");
      option.value = model.id;
      modelOptionsEl.appendChild(option);
    }
  }

  async function readErrorMessage(response) {
    let message = "";
    try {
      const contentType = response.headers.get("Content-Type") || "";
      if (contentType.includes("application/json")) {
        const payload = await response.json();
        if (payload && typeof payload.error === "string") {
          message = payload.error;
        } else {
          message = JSON.stringify(payload);
        }
      } else {
        message = (await response.text()).trim();
      }
    } catch {
      message = "";
    }
    return appendRetryAfterHint(message, response, readRetryAfterSeconds(response));
  }

  async function probeStrataEndpoint(version) {
    const controller = new AbortController();
    frameworkProbeController = controller;
    const timeout = window.setTimeout(() => controller.abort(), 2500);
    try {
      const response = isDirectTransport
        ? await fetch(directEndpoint("/health"), {headers: requestHeaders(), signal: controller.signal})
        : await fetch("/framework", {
          method: "POST",
          headers: requestHeaders({json: true}),
          body: JSON.stringify(buildConnectionPayload()),
          signal: controller.signal,
        });
      if (!response.ok) return;
      const payload = await response.json();
      if (version !== modelLoadVersion || controller.signal.aborted) return;
      const probedFramework = payload && (payload.service || payload.framework);
      if (["strata", "maya", "basalt"].includes(probedFramework)) {
        endpointFramework = probedFramework;
        refreshFrameworkDetection();
        updateFrameworkParameterBounds();
        renderRequestSizeHint();
      }
    } catch {
      // Health probes are optional; model discovery and manual selection still work.
    } finally {
      window.clearTimeout(timeout);
      if (frameworkProbeController === controller) frameworkProbeController = null;
    }
  }

  async function loadModels({reason = "auto"} = {}) {
    if (frameworkProbeController) frameworkProbeController.abort();
    endpointFramework = "universal";
    const upstreamBaseUrl = currentUpstreamBaseUrl();
    if (!upstreamBaseUrl) {
      replaceModelOptions([]);
      modelMetadataById = new Map();
      refreshFrameworkDetection();
      updateFrameworkParameterBounds();
      modelEl.value = "";
      renderRequestSizeHint();
      setApiStatus("Enter an API URL to auto-detect models.");
      renderControlState();
      return;
    }

    persistConnectionState();
    const version = ++modelLoadVersion;
    if (modelLoadController) {
      modelLoadController.abort();
    }
    modelLoadController = new AbortController();
    modelMetadataById = new Map();
    refreshFrameworkDetection();
    updateFrameworkParameterBounds();
    setApiStatus(reason === "manual" ? "Refreshing models..." : "Detecting models...");
    renderControlState();

    try {
      const response = isDirectTransport
        ? await fetch(directEndpoint("/v1/models"), {
          headers: requestHeaders(),
          signal: modelLoadController.signal,
        })
        : await fetch("/models", {
          method: "POST",
          headers: requestHeaders({json: true}),
          body: JSON.stringify(buildConnectionPayload()),
          signal: modelLoadController.signal,
        });

      if (version !== modelLoadVersion) return;

      if (!response.ok) {
        const message = await readErrorMessage(response);
        setApiStatus(`Failed to load models: ${message}`, true);
        renderControlState();
        return;
      }

      const payload = await response.json();
      const models = Array.isArray(payload.data)
        ? payload.data
          .filter((item) => item && typeof item === "object" && typeof item.id === "string" && item.id.trim())
          .map((item) => ({...item, id: item.id.trim()}))
        : [];
      const modelIds = models.map((model) => model.id);

      replaceModelOptions(models);
      modelMetadataById = new Map(models.map((model) => [model.id, model]));
      const current = currentModel();
      if (!current || !modelIds.includes(current)) {
        modelEl.value = modelIds[0] || current;
      }
      refreshFrameworkDetection();
      updateFrameworkParameterBounds();
      persistConnectionState();
      renderRequestSizeHint();

      if (detectedFramework === "universal") void probeStrataEndpoint(version);

      if (modelIds.length) {
        setApiStatus(`Loaded ${models.length} model${models.length === 1 ? "" : "s"}.`);
      } else {
        setApiStatus("No models returned. Type a model name manually.");
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
      if (version !== modelLoadVersion) return;
      setApiStatus(`Failed to load models: ${requestFailureMessage(err)}`, true);
    } finally {
      if (version === modelLoadVersion) {
        modelLoadController = null;
        renderControlState();
      }
    }
  }

  function queueModelLoad({immediate = false, reason = "auto"} = {}) {
    window.clearTimeout(pendingModelLoadTimer);
    if (immediate) {
      loadModels({reason});
      return;
    }
    pendingModelLoadTimer = window.setTimeout(() => {
      loadModels({reason});
    }, autoModelLoadDelayMs);
  }

  async function fetchChat(payload, signal) {
    const url = isDirectTransport ? directEndpoint("/v1/chat/completions") : "/chat";
    const headers = requestHeaders({json: true});
    const key = templateSupportKey(payload.model);
    const send = () => fetch(url, {method: "POST", headers, body: JSON.stringify(payload), signal});

    let response = await send();
    if (response.status === 400 && payload.chat_template_kwargs) {
      const message = await readErrorMessage(response);
      // vLLM reports chat_template even when only chat_template_kwargs was supplied.
      if (!message.includes("chat_template is not supported for Mistral tokenizers")) {
        throw new Error(message);
      }
      modelsWithoutTemplateKwargs.add(key);
      delete payload.chat_template_kwargs;
      response = await send();
    }
    if (!response.ok) throw new Error(await readErrorMessage(response));
    return response;
  }

  function createTaggedReasoningParser() {
    const openingTag = "[THINK]";
    const closingTag = "[/THINK]";
    let phase = "start";
    let pending = "";

    return function read(text, done = false) {
      pending += text;
      if (phase === "start") {
        const start = pending.trimStart();
        if (start.startsWith(openingTag)) {
          pending = start.slice(openingTag.length);
          phase = "thinking";
        } else if (!done && openingTag.startsWith(start)) {
          // Wait until we can distinguish an opening tag from the start of an answer.
          return {reasoning: "", content: ""};
        } else {
          phase = "answer";
        }
      }

      if (phase === "thinking") {
        const end = pending.indexOf(closingTag);
        if (end !== -1) {
          const reasoning = pending.slice(0, end);
          const content = pending.slice(end + closingTag.length);
          pending = "";
          phase = "answer";
          return {reasoning, content};
        }

        // A closing tag may be split across SSE events.
        const lastBracket = pending.lastIndexOf("[");
        const split = !done && lastBracket !== -1 && closingTag.startsWith(pending.slice(lastBracket))
          ? lastBracket
          : pending.length;
        const reasoning = pending.slice(0, split);
        pending = pending.slice(split);
        return {reasoning, content: ""};
      }

      const content = pending;
      pending = "";
      return {reasoning: "", content};
    };
  }

  async function streamAssistantResponse(response, assistantMessage, clientMetrics) {
    if (!response.body) {
      throw new Error(t("streamInterrupted"));
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let assistantText = "";
    const readTaggedReasoning = createTaggedReasoningParser();
    let finishReason = null;
    let sawDone = false;
    let hasReasoning = false;
    let liveTextNode = null;
    let followOutput = isChatNearBottom();
    let scrollFrame = null;
    const scheduleScroll = () => {
      if (scrollFrame !== null) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = null;
        scrollChatToBottom();
      });
    };

    const renderPieces = (reasoningPiece, contentPiece) => {
      if (!reasoningPiece && !contentPiece) return;

      if (reasoningPiece) {
        hasReasoning = true;
        renderReasoningMessage(assistantMessage.reasoning, reasoningPiece);
      }
      if (contentPiece) {
        assistantText += contentPiece;
        assistantMessage.rawText = assistantText;
        if (!liveTextNode) {
          liveTextNode = document.createTextNode("");
          assistantMessage.body.appendChild(liveTextNode);
        }
        liveTextNode.appendData(contentPiece);
      }
      if (followOutput) scheduleScroll();
    };

    const processEventBlock = (block) => {
      const dataLines = block
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim());

      if (!dataLines.length) return;
      const data = dataLines.join("\n");
      if (!data) return;
      if (data === "[DONE]") {
        sawDone = true;
        return;
      }

      let payload;
      try {
        payload = JSON.parse(data);
      } catch {
        return;
      }
      if (!payload || typeof payload !== "object") return;
      if (payload.error) {
        throw new Error(payload.error.message || t("streamInterrupted"));
      }

      const choice = Array.isArray(payload.choices) ? payload.choices[0] : null;
      finishReason = choice?.finish_reason || finishReason;
      const delta = choice && typeof choice === "object" ? choice.delta : null;
      // vLLM streams Qwen reasoning as `reasoning`; other compatible servers
      // commonly use `reasoning_content`.
      const structuredReasoning = delta && typeof delta === "object"
        ? (typeof delta.reasoning_content === "string"
          ? delta.reasoning_content
          : (typeof delta.reasoning === "string" ? delta.reasoning : ""))
        : "";
      const text = typeof delta?.content === "string" ? delta.content : "";
      const {reasoning, content} = readTaggedReasoning(text);
      const reasoningPiece = structuredReasoning + reasoning;
      clientMetrics.recordEvent(payload, choice, {reasoning: reasoningPiece, content});
      renderPieces(reasoningPiece, content);
    };

    try {
      readStream: while (true) {
        const {done, value} = await reader.read();
        if (done) break;

        followOutput = isChatNearBottom();
        buffer += decoder.decode(value, {stream: true});
        buffer = buffer.replaceAll("\r\n", "\n");
        let boundaryIndex = buffer.indexOf("\n\n");
        while (boundaryIndex !== -1) {
          const block = buffer.slice(0, boundaryIndex);
          buffer = buffer.slice(boundaryIndex + 2);
          processEventBlock(block);
          // The proxy may append final metrics after forwarding [DONE].
          if (isDirectTransport && sawDone) {
            buffer = "";
            break readStream;
          }
          boundaryIndex = buffer.indexOf("\n\n");
        }
      }

      buffer += decoder.decode();
      if (buffer.trim()) processEventBlock(buffer.replaceAll("\r", ""));
      const remaining = readTaggedReasoning("", true);
      renderPieces(remaining.reasoning, remaining.content);
      if ((!sawDone && !finishReason) || finishReason === "error") {
        throw new Error(t("streamInterrupted"));
      }
      return {assistantText, finishReason, hasReasoning};
    } finally {
      if (scrollFrame !== null) window.cancelAnimationFrame(scrollFrame);
      if (assistantText) {
        const shouldFollowOutput = isChatNearBottom();
        renderAssistantMessage(assistantMessage.body, assistantText);
        updateAssistantPreviewAction(assistantMessage);
        if (shouldFollowOutput) scrollChatToBottom();
      }
      await reader.cancel().catch(() => {});
    }
  }

  async function sendPrompt({text = promptEl.value, contentOverride = null, preserveDraft = false} = {}) {
    const draftText = String(text || "").trim();
    if (!draftText || activeRequestController) return;

    if (!currentUpstreamBaseUrl()) {
      setApiStatus("Enter an API URL first.", true);
      return;
    }
    if (!currentModel()) {
      setApiStatus("Select or type a model before sending.", true);
      return;
    }

    const requestBytes = estimateRequestBytes(draftText);
    if (requestBytes > CONFIG.maxRequestBytes) {
      appendMessage(
        "assistant",
        `ERROR: Request exceeds the configured limit of ${formatBytes(CONFIG.maxRequestBytes)} (${formatBytes(requestBytes)} estimated). Shorten the prompt before sending.`,
        "err"
      );
      renderRequestSizeHint();
      renderControlState();
      return;
    }

    const framework = currentFramework();
    const payload = buildChatPayload(draftText, contentOverride);
    const userMessage = appendMessage("user", draftText);
    userMessage.requestContent = payload.messages.at(-1).content;
    const assistantMessage = appendMessage("assistant", "");

    if (!preserveDraft) {
      promptEl.value = "";
      persistPromptDraft();
    }
    resetMetrics();
    renderRequestSizeHint();

    const controller = new AbortController();
    const clientMetrics = createClientMetrics({framework, payload});
    let completed = false;
    activeRequestController = controller;
    renderControlState();

    try {
      const response = await fetchChat(payload, controller.signal);
      const {assistantText, finishReason, hasReasoning} = await streamAssistantResponse(
        response, assistantMessage, clientMetrics
      );
      completed = true;
      if (finishReason === "length") {
        const thinkingTruncated = hasReasoning && !assistantText.trim();
        setMessageNote(assistantMessage, t(thinkingTruncated ? "thinkingLimitReached" : "outputLimitReached"));
        if (thinkingTruncated) {
          userMessage.container.dataset.failed = "true";
          return;
        }
      }
      if (!assistantMessage.reasoning.rawText || assistantText.trim()) {
        history.push({role: "user", content: userMessage.requestContent});
        if (assistantText) {
          history.push({role: "assistant", content: assistantText});
        }
      }
      if (contentOverride === null) {
        attachments = [];
        renderAttachments();
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        assistantMessage.container.classList.add("cancelled");
        if (!assistantMessage.rawText) {
          assistantMessage.rawText = "Generation cancelled.";
          assistantMessage.body.textContent = assistantMessage.rawText;
        }
        setMessageNote(assistantMessage, "Generation cancelled. This partial reply was not added to history.");
        return;
      }

      assistantMessage.container.classList.add("err");
      const message = err && err.message ? err.message : t("streamInterrupted");
      if (assistantMessage.rawText) {
        setMessageNote(assistantMessage, message);
      } else {
        assistantMessage.rawText = `ERROR: ${message}`;
        assistantMessage.body.textContent = assistantMessage.rawText;
      }
      if (!preserveDraft) {
        promptEl.value = draftText;
        persistPromptDraft();
      }
      renderRequestSizeHint();
      userMessage.container.dataset.failed = "true";
    } finally {
      clientMetrics.finish({completed});
      if (activeRequestController === controller) {
        activeRequestController = null;
      }
      renderControlState();
    }
  }

  function retryMessage(message) {
    if (activeRequestController || !message.rawText) return;
    sendPrompt({
      text: message.rawText,
      contentOverride: message.requestContent || message.rawText,
      preserveDraft: true,
    });
  }

  function clearConversation() {
    if (activeRequestController) {
      return;
    }
    history = [];
    attachments = [];
    renderAttachments();
    promptEl.value = "";
    persistPromptDraft();
    resetMetrics();
    renderRequestSizeHint();
    renderEmptyState();
    renderControlState();
  }

  connectBtn.addEventListener("click", () => {
    queueModelLoad({immediate: true, reason: "manual"});
  });

  sendBtn.addEventListener("click", () => {
    sendPrompt();
  });

  cancelBtn.addEventListener("click", () => {
    if (activeRequestController) {
      activeRequestController.abort();
    }
  });

  clearBtn.addEventListener("click", clearConversation);

  decodeDetailsToggleEl.addEventListener("click", () => {
    const expanded = decodeDetailsToggleEl.getAttribute("aria-expanded") === "true";
    decodeDetailsToggleEl.setAttribute("aria-expanded", String(!expanded));
    decodeDetailsContentEl.hidden = expanded;
    decodeDetailsToggleEl.querySelector("span").textContent = expanded ? "⌄" : "⌃";
  });

  window.addEventListener("resize", drawDecodeChart);

  languageButton.addEventListener("click", () => {
    languageMenu.hidden = !languageMenu.hidden;
  });
  themeButton.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    storage.setItem(themeStorageKey, theme);
    applyTheme();
  });
  for (const option of languageMenu.querySelectorAll("[data-language]")) {
    option.addEventListener("click", () => setLanguage(option.dataset.language));
  }

  fileInput.addEventListener("change", async () => { try { await addFiles(Array.from(fileInput.files || [])); } catch (err) { appendMessage("assistant", `ERROR: ${err.message || err}`, "err"); } });
  closePreviewBtn.addEventListener("click", closePreview);
  standardPreviewBtn.addEventListener("click", () => setPreviewMode("standard"));
  interactivePreviewBtn.addEventListener("click", () => setPreviewMode("interactive"));
  previewModal.addEventListener("click", (event) => { if (event.target === previewModal) closePreview(); });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closePreview();
      languageMenu.hidden = true;
    }
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".languageControl")) languageMenu.hidden = true;
  });

  apiBaseUrlEl.addEventListener("input", () => {
    persistConnectionState();
    renderRequestSizeHint();
    renderControlState();
    queueModelLoad({reason: "auto"});
  });

  apiBaseUrlEl.addEventListener("blur", () => {
    persistConnectionState();
    queueModelLoad({immediate: true, reason: "auto"});
  });

  apiKeyEl.addEventListener("input", () => {
    persistConnectionState();
    renderControlState();
  });

  apiKeyEl.addEventListener("change", () => {
    persistConnectionState();
    if (currentUpstreamBaseUrl()) {
      queueModelLoad({immediate: true, reason: "manual"});
    }
  });

  modelEl.addEventListener("input", () => {
    persistConnectionState();
    refreshFrameworkDetection();
    updateFrameworkParameterBounds();
    renderRequestSizeHint();
    renderControlState();
  });

  maxTokensEl.addEventListener("input", () => {
    hasCustomMaxTokens = true;
    renderRequestSizeHint();
  });
  tempEl.addEventListener("input", renderRequestSizeHint);
  samplingTimeEl.addEventListener("change", () => {
    const entered = Number(samplingTimeEl.value);
    samplingTimeEl.value = String(Math.min(60, Math.max(0.01,
      Number.isFinite(entered) && entered > 0 ? Math.round(entered * 100) / 100 : 0.2)));
  });
  reasoningEffortEl.addEventListener("change", () => {
    storage.setItem(reasoningEffortStorageKey, reasoningEffortEl.value);
    updateDefaultMaxTokens();
    renderRequestSizeHint();
    renderControlState();
  });
  const parameterControls = [
    [thinkingBudgetEl, thinkingBudgetDefaultEl],
    [topPEl, topPDefaultEl],
    [topKEl, topKDefaultEl],
    [minPEl, minPDefaultEl],
  ];
  for (const [control, defaultToggle] of parameterControls) {
    control.addEventListener("input", () => {
      defaultToggle.checked = false;
      updateAdvancedOptionsUI();
      renderRequestSizeHint();
    });
    defaultToggle.addEventListener("change", () => {
      updateFrameworkParameterBounds();
      updateAdvancedOptionsUI();
      renderRequestSizeHint();
      renderControlState();
    });
  }
  advancedOptionsToggleEl.addEventListener("click", () => {
    const expanded = advancedOptionsToggleEl.getAttribute("aria-expanded") === "true";
    advancedOptionsToggleEl.setAttribute("aria-expanded", String(!expanded));
    updateAdvancedOptionsUI();
    renderRequestSizeHint();
    renderControlState();
  });
  metricBackendEl.addEventListener("change", () => {
    persistConnectionState();
    updateReasoningControl();
    updateFrameworkParameterBounds();
    renderRequestSizeHint();
    renderControlState();
  });

  promptEl.addEventListener("input", () => {
    persistPromptDraft();
    renderRequestSizeHint();
    renderControlState();
  });

  promptEl.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !activeRequestController) {
      event.preventDefault();
      sendPrompt();
    }
  });
})();
