const http = require("node:http");

const host = process.env.MOCK_UPSTREAM_HOST || "127.0.0.1";
const port = Number(process.env.MOCK_UPSTREAM_PORT || "18000");
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const server = http.createServer((req, res) => {
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    const bodyText = Buffer.concat(chunks).toString("utf8");

    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders);
      res.end();
      return;
    }

    if (req.method === "GET" && req.url === "/health") {
      if (req.headers.authorization === "Bearer local-strata") {
        // Strata's real health route omits CORS even when /v1/models allows it.
        res.writeHead(200, {"Content-Type": "application/json"});
        res.end(JSON.stringify({service: "strata", status: "ok"}));
      } else {
        res.writeHead(404, corsHeaders);
        res.end();
      }
      return;
    }

    if (req.method === "GET" && req.url === "/v1/models") {
      if ((req.headers.authorization || "") === "Bearer rate-limit-models") {
        res.writeHead(429, {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Retry-After": "11",
        });
        res.end(JSON.stringify({error: "model list rate limit"}));
        return;
      }

      const authorization = req.headers.authorization || "";
      if (authorization === "Bearer local-muse") {
        res.writeHead(200, {...corsHeaders, "Content-Type": "application/json"});
        res.end(JSON.stringify({data: [
          {id: "muse-alias", root: "/models/Muse-Glimmer-1.5-30B-NVFP4", owned_by: "vllm"},
          {id: "local-vllm-model", owned_by: "vllm"},
        ]}));
        return;
      }
      const isLocalVllm = authorization === "Bearer local-vllm";
      const isLocalLlama = authorization === "Bearer local-llama";
      const isLocalExLlama = authorization === "Bearer local-exllama";
      const isLocalStrata = authorization === "Bearer local-strata";
      res.writeHead(200, {...corsHeaders, "Content-Type": "application/json"});
      res.end(JSON.stringify({
        data: isLocalVllm
          ? [{id: "local-vllm-model", owned_by: "vllm"}]
          : isLocalLlama
            ? [{id: "local-llama-model", owned_by: "llamacpp"}]
            : isLocalExLlama
            ? [{id: "local-exllama-model", owned_by: "exllama"}]
            : isLocalStrata
              ? [{
                id: "local-strata-model",
                object: "model",
                status: {value: "loaded"},
                meta: {n_ctx: 262144},
                architecture: {input_modalities: ["text", "image"], output_modalities: ["text"]},
              }]
            : [{id: "demo-model", root: "demo-root"}],
      }));
      return;
    }

    if (req.method === "POST" && req.url === "/v1/chat/completions") {
      let payload = {};
      try {
        payload = bodyText ? JSON.parse(bodyText) : {};
      } catch {
        res.writeHead(400, {...corsHeaders, "Content-Type": "application/json"});
        res.end(JSON.stringify({error: "invalid json"}));
        return;
      }

      const messages = Array.isArray(payload.messages)
        ? payload.messages.filter((item) => item && typeof item === "object")
        : [];
      const userMessages = messages.filter((item) => item.role === "user");
      const lastUserText = extractMessageText(userMessages.at(-1));

      if (lastUserText === "tagged-reasoning" || lastUserText === "tagged-reasoning-cutoff") {
        const chunks = [
          {delayMs: 0, data: {choices: [{delta: {content: " [TH"}}]}},
          {delayMs: 0, data: {choices: [{delta: {content: "INK]Private reasoning."}}]}},
          {delayMs: 0, data: {choices: [{delta: {content: "[/TH"}}]}},
        ];
        if (lastUserText === "tagged-reasoning") {
          chunks.push({delayMs: 0, data: {choices: [{delta: {content: "INK]Answer with a literal `[THINK]`."}, finish_reason: "stop"}]}});
        } else {
          chunks.push({delayMs: 0, data: {choices: [{delta: {}, finish_reason: "length"}]}});
        }
        streamChunks(res, chunks);
        return;
      }

      if (lastUserText === "mistral-template" && payload.chat_template_kwargs) {
        res.writeHead(400, {...corsHeaders, "Content-Type": "application/json"});
        res.end(JSON.stringify({error: {
          message: "chat_template is not supported for Mistral tokenizers. (parameter=chat_template)",
          type: "BadRequestError", param: "chat_template", code: 400,
        }}));
        return;
      }

      if (lastUserText === "thinking-limited-stream") {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {reasoning: "Working through the problem."}}]}},
          {delayMs: 0, data: {choices: [{delta: {}, finish_reason: "length"}]}},
        ]);
        return;
      }

      if (lastUserText === "early-eof-stream") {
        const content = "## Partial answer\n\n**Already received.**\n\n```html\n<main>Partial HTML</main>\n```";
        res.writeHead(200, {...corsHeaders, "Content-Type": "text/event-stream"});
        res.end(`data: ${JSON.stringify({choices: [{delta: {content}}]})}\r\n\r\n`);
        return;
      }

      if (lastUserText === "done-without-eof-stream") {
        const content = "## Completed answer\n\n**Already complete.**";
        res.writeHead(200, {...corsHeaders, "Content-Type": "text/event-stream"});
        reqCloseSafe(res, () => {
          res.write(`data: ${JSON.stringify({choices: [{delta: {content}}]})}\n\n`);
          res.write("data: [DONE]\n\n");
        });
        return;
      }

      if (lastUserText.includes("strata-live-chart")) {
        streamChunks(res, [
          ...Array.from({length: 18}, (_, index) => ({
            delayMs: 120,
            data: {choices: [{delta: {content: index % 2 ? "steady token " : "another token "}}]},
          })),
          {delayMs: 1200, data: {choices: [{delta: {}, finish_reason: "stop"}], usage: {prompt_tokens: 8, completion_tokens: 18}}},
        ]);
        return;
      }

      if (lastUserText.includes("strata-burst-metrics")) {
        streamChunks(res, [
          {delayMs: 100, data: {choices: [{delta: {}}], prompt_progress: {total: 40, cache: 5, processed: 15, time_ms: 200}}},
          {delayMs: 100, data: {choices: [{delta: {}}], prompt_progress: {total: 40, cache: 5, processed: 25, time_ms: 200}}},
          {delayMs: 400, data: {choices: [{delta: {content: "Starting "}}]}},
          ...Array.from({length: 12}, () => ({delayMs: 5, data: {choices: [{delta: {content: "burst test token "}}]}})),
          {delayMs: 1250, data: {choices: [{delta: {content: "after a pause "}}]}},
          {delayMs: 200, data: {choices: [{delta: {content: "and done."}}]}},
          {delayMs: 0, data: {
            choices: [{delta: {}, finish_reason: "stop"}],
            usage: {prompt_tokens: 40, completion_tokens: 60, total_tokens: 100},
            timings: {prompt_n: 40, prompt_per_second: 80, predicted_n: 60, predicted_ms: 1500, predicted_per_second: 40},
          }},
        ]);
        return;
      }

      if (lastUserText.includes("strata-metrics")) {
        streamChunks(res, [
          {delayMs: 100, data: {choices: [{delta: {reasoning_content: "Considering this."}}]}},
          {delayMs: 100, data: {choices: [{delta: {content: "Strata answer."}}]}},
          {delayMs: 0, data: {
            choices: [],
            usage: {prompt_tokens: 12, completion_tokens: 5, total_tokens: 17},
            timings: {prompt_n: 12, prompt_per_second: 60, predicted_n: 5, predicted_ms: 100, predicted_per_second: 50},
          }},
        ]);
        return;
      }

      if (lastUserText.includes("large-markdown-stream")) {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {content: "## Stream heading\n\n"}}]}},
          ...Array.from({length: 250}, () => ({delayMs: 0, data: {choices: [{delta: {content: "more text "}}]}})),
          {delayMs: 500, data: {choices: [{delta: {content: "**bold finish**"}}]}},
          {delayMs: 0, data: {usage: {prompt_tokens: 6, completion_tokens: 500}}},
        ]);
        return;
      }

      if (lastUserText.includes("upstream-rate-limit")) {
        res.writeHead(429, {
          ...corsHeaders,
          "Content-Type": "application/json",
          "Retry-After": "7",
        });
        res.end(JSON.stringify({error: "upstream rate limit"}));
        return;
      }

      if (lastUserText.includes("cancel-me")) {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {content: "Starting long answer. "}}]}},
          {delayMs: 1500, data: {choices: [{delta: {content: "This should be interrupted."}}]}},
          {delayMs: 0, data: {usage: {prompt_tokens: 4, completion_tokens: 6}}},
        ]);
        return;
      }

      if (lastUserText.includes("scroll-position-message")) {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {content: Array.from({length: 80}, (_, index) => `Line ${index + 1}`).join("\n")}}]}},
          {delayMs: 700, data: {choices: [{delta: {content: "\nNew streamed line."}}]}},
          {delayMs: 0, data: {usage: {prompt_tokens: 4, completion_tokens: 81}}},
        ]);
        return;
      }

      if (lastUserText.includes("thinking-message")) {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {reasoning_content: "Line one\nLine two\nLine three\nLine four\nLine five\nLine six"}}]}},
          {delayMs: 0, data: {choices: [{delta: {content: "Answer after thinking."}}]}},
          {delayMs: 0, data: {usage: {prompt_tokens: 7, completion_tokens: 3}}},
        ]);
        return;
      }

      if (lastUserText.includes("vllm-reasoning-message")) {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {reasoning: "vLLM thought one. "}}]}},
          {delayMs: 0, data: {choices: [{delta: {reasoning: "vLLM thought two."}}]}},
          {delayMs: 0, data: {choices: [{delta: {content: "Answer after vLLM thinking."}}]}},
          // Some vLLM-compatible deployments include empty prompt metadata in
          // the terminal chunk. The browser must retain its prompt estimate.
          {delayMs: 0, data: {choices: [], prompt_token_ids: [], usage: {prompt_tokens: 0, completion_tokens: 5}}},
        ]);
        return;
      }

      if (lastUserText.includes("thinking-unlimited")) {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {content: `Thinking budget: ${payload.thinking_budget_tokens}; template thinking: ${payload.chat_template_kwargs && payload.chat_template_kwargs.enable_thinking}`}}]}},
          {delayMs: 0, data: {usage: {prompt_tokens: 4, completion_tokens: 3}}},
        ]);
        return;
      }

      if (lastUserText.includes("thinking-disabled")) {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {content: `Template thinking: ${payload.chat_template_kwargs && payload.chat_template_kwargs.enable_thinking}`}}]}},
          {delayMs: 0, data: {usage: {prompt_tokens: 4, completion_tokens: 3}}},
        ]);
        return;
      }

      if (lastUserText.includes("markdown-message")) {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {content: "## Formatted answer\n\n- **Bold item**\n- `inline code`\n\n```html\n<div class=\"card\">Copy this HTML</div>\n```\n\n> A quote\n\n[Safe link](https://example.com)\n\n<script>window.markdownUnsafe = true</script>"}}]}},
          {delayMs: 0, data: {usage: {prompt_tokens: 6, completion_tokens: 8}}},
        ]);
        return;
      }

      if (lastUserText.includes("html-only-message")) {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {content: "```html\n<!doctype html><title>Saved HTML</title>\n```"}}]}},
          {delayMs: 0, data: {usage: {prompt_tokens: 4, completion_tokens: 8}}},
        ]);
        return;
      }

      if (lastUserText.includes("html-document-message")) {
        streamChunks(res, [
          {delayMs: 0, data: {choices: [{delta: {content: "<!doctype html><html><body><main id=\"online-preview\">Online preview</main></body></html>"}}]}},
          {delayMs: 0, data: {usage: {prompt_tokens: 4, completion_tokens: 10}}},
        ]);
        return;
      }

      if (lastUserText === "svg-source-message") {
        streamChunks(res, [
          {delayMs: 600, data: {choices: [{delta: {content: '<svg xmlns="http://www.w3.org/2000/svg">'}}]}},
          {delayMs: 0, data: {choices: [{delta: {content: '<circle cx="20" cy="20" r="10"/></svg>'}}]}},
          {delayMs: 0, data: {choices: [{delta: {}, finish_reason: "stop"}]}},
        ]);
        return;
      }

      if (lastUserText.includes("no-usage")) {
        streamChunks(res, [
          {delayMs: 100, data: {choices: [{delta: {content: "Response without "}}]}},
          {delayMs: 150, data: {choices: [{delta: {content: "usage metadata."}}]}},
        ]);
        return;
      }

      if (lastUserText.includes("local-live-metrics")) {
        const includeTokenIds = payload.return_token_ids === true;
        streamChunks(res, [
          {
            delayMs: 100,
            data: includeTokenIds
              ? {prompt_token_ids: [1, 2, 3, 4, 5, 6], choices: [{delta: {role: "assistant"}}]}
              : {choices: [{delta: {role: "assistant"}}]},
          },
          {
            delayMs: 400,
            data: {
              choices: [{delta: {content: "Exact local "}, ...(includeTokenIds ? {token_ids: [7]} : {})}],
            },
          },
          {
            delayMs: 500,
            data: {
              choices: [{delta: {content: "metrics stream."}, ...(includeTokenIds ? {token_ids: [8]} : {})}],
            },
          },
          {
            delayMs: 0,
            data: {
              choices: [{delta: {content: " Done."}, ...(includeTokenIds ? {token_ids: [9]} : {})}],
            },
          },
        ]);
        return;
      }

      if (lastUserText.includes("llama-live-metrics")) {
        streamChunks(res, [
          {
            delayMs: 300,
            data: {
              choices: [{delta: {content: "llama "}}],
              timings: {prompt_n: 11, prompt_per_second: 55, predicted_n: 1, predicted_per_second: 0},
            },
          },
          {
            delayMs: 700,
            data: {
              choices: [{delta: {content: "timings."}}],
              timings: {prompt_n: 11, prompt_per_second: 55, predicted_n: 2, predicted_per_second: 25},
            },
          },
          {
            delayMs: 0,
            data: {
              choices: [{delta: {content: " Live."}}],
              timings: {prompt_n: 11, prompt_per_second: 55, predicted_n: 3, predicted_per_second: 25},
            },
          },
        ]);
        return;
      }

      if (lastUserText.includes("llama-mtp-timings")) {
        // MTP/speculative decoding emits several output chunks for a single
        // timed verification batch. The cumulative server rate must remain
        // the primary Decode Speed instead of the last batch-only rate.
        streamChunks(res, [
          {
            delayMs: 100,
            data: {
              choices: [{delta: {content: "MTP "}}],
              timings: {prompt_n: 11, prompt_per_second: 55, predicted_n: 1, predicted_ms: 0.001, predicted_per_second: 0},
            },
          },
          {
            delayMs: 100,
            data: {
              choices: [{delta: {content: "timing "}}],
              timings: {prompt_n: 11, prompt_per_second: 55, predicted_n: 2, predicted_ms: 50, predicted_per_second: 20},
            },
          },
          {
            delayMs: 0,
            data: {
              choices: [{delta: {content: "still "}}],
              timings: {prompt_n: 11, prompt_per_second: 55, predicted_n: 3, predicted_ms: 50, predicted_per_second: 40},
            },
          },
          {
            delayMs: 0,
            data: {
              choices: [{delta: {content: "same "}}],
              timings: {prompt_n: 11, prompt_per_second: 55, predicted_n: 4, predicted_ms: 50, predicted_per_second: 60},
            },
          },
          {
            delayMs: 100,
            data: {
              choices: [{delta: {content: "batch."}}],
              timings: {prompt_n: 11, prompt_per_second: 55, predicted_n: 5, predicted_ms: 75, predicted_per_second: 53.3333333333},
            },
          },
        ]);
        return;
      }

      if (lastUserText.includes("sglang-live-metrics")) {
        const continuousUsage = Boolean(payload.stream_options && payload.stream_options.continuous_usage_stats);
        streamChunks(res, [
          {
            delayMs: 150,
            data: {
              choices: [{delta: {content: "SGLang "}}],
              ...(continuousUsage ? {usage: {prompt_tokens: 9, completion_tokens: 1}} : {}),
            },
          },
          {
            delayMs: 400,
            data: {
              choices: [{delta: {content: "reports usage."}}],
              ...(continuousUsage ? {usage: {prompt_tokens: 9, completion_tokens: 2}} : {}),
            },
          },
        ]);
        return;
      }

      if (lastUserText.includes("exl3-live-metrics")) {
        streamChunks(res, [
          {delayMs: 150, data: {choices: [{delta: {content: "ExLlama "}}]}},
          {delayMs: 300, data: {choices: [{delta: {content: "metrics."}}]}},
          {
            delayMs: 0,
            data: {
              choices: [],
              usage: {prompt_tokens: 12, completion_tokens: 3},
              timings: {prompt_n: 12, prompt_per_second: 48, predicted_n: 3, predicted_per_second: 20},
            },
          },
        ]);
        return;
      }

      if (lastUserText.includes("recall-last-user")) {
        const previousUserText = extractMessageText(userMessages.at(-2)) || "nothing yet";
        streamChunks(res, [
          {
            delayMs: 0,
            data: {
              choices: [
                {
                  delta: {
                    content: `Earlier you said: ${previousUserText}`,
                  },
                },
              ],
            },
          },
          {
            delayMs: 0,
            data: {
              usage: {prompt_tokens: 8, completion_tokens: 7},
            },
          },
        ]);
        return;
      }

      streamChunks(res, [
        {delayMs: 0, data: {choices: [{delta: {content: "Hello "}}]}},
        {delayMs: 100, data: {choices: [{delta: {content: "from the browser test."}}]}},
        {
          delayMs: 0,
          data: {
            usage: {prompt_tokens: 3, completion_tokens: 5},
          },
        },
      ]);
      return;
    }

    res.writeHead(404, {...corsHeaders, "Content-Type": "application/json"});
    res.end(JSON.stringify({error: "not found"}));
  });
});

server.listen(port, host, () => {
  process.stdout.write(`mock-upstream listening on http://${host}:${port}\n`);
});

function extractMessageText(message) {
  if (!message || typeof message !== "object") return "";
  if (typeof message.content === "string") return message.content;
  if (!Array.isArray(message.content)) return "";

  return message.content
    .filter((item) => item && typeof item === "object" && item.type === "text")
    .map((item) => String(item.text || ""))
    .join(" ")
    .trim();
}

function streamChunks(res, chunks) {
  res.writeHead(200, {
    ...corsHeaders,
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  let index = 0;
  const sendNext = () => {
    if (index >= chunks.length) {
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    const chunk = chunks[index];
    index += 1;
    res.write(`data: ${JSON.stringify(chunk.data)}\n\n`);

    if (chunk.delayMs > 0) {
      setTimeout(sendNext, chunk.delayMs);
    } else {
      setImmediate(sendNext);
    }
  };

  reqCloseSafe(res, sendNext);
}

function reqCloseSafe(res, start) {
  if (res.destroyed) return;
  res.on("close", () => {
    if (!res.writableEnded) {
      try {
        res.end();
      } catch {
        // Best-effort shutdown on client disconnect.
      }
    }
  });
  start();
}
