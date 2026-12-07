const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434';
const DEFAULT_OLLAMA_MODEL = 'llama3.2:3b';

/**
 * Checks if a local Ollama server is reachable and returns installed models.
 */
async function checkOllamaStatus(baseUrl = DEFAULT_OLLAMA_URL, fetchFn = fetch) {
  const cleanUrl = String(baseUrl || DEFAULT_OLLAMA_URL).replace(/\/+$/, '');
  try {
    const res = await fetchFn(`${cleanUrl}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      return { running: false, url: cleanUrl, models: [], error: `HTTP ${res.status}` };
    }
    const json = await res.json();
    const models = Array.isArray(json?.models)
      ? json.models.map((m) => String(m.name || m.model || '')).filter(Boolean)
      : [];
    return { running: true, url: cleanUrl, models };
  } catch (err) {
    return {
      running: false,
      url: cleanUrl,
      models: [],
      error: err instanceof Error ? err.message : 'Ollama not reachable',
    };
  }
}

function buildSystemPrompt({ tone, appProcess, dictionaryTerms = [], preserveMathAndCode = true, isCommand = false }) {
  const dictLine =
    dictionaryTerms.length > 0
      ? `Preserve exact spelling/casing for these user vocabulary terms: ${dictionaryTerms.slice(0, 40).join(', ')}.`
      : '';
  const mathLine = preserveMathAndCode
    ? 'Keep shell variables ($VAR), CLI flags (--flag), code identifiers, URLs, numbers, and math/LaTeX equations verbatim.'
    : '';

  if (isCommand) {
    return [
      'You are an inline text editor. Rewrite or transform ONLY the provided selected text according to the user voice command.',
      'Return ONLY the final replacement text with no explanations, quotes, or markdown code fences unless requested.',
      dictLine,
      mathLine,
    ]
      .filter(Boolean)
      .join(' ');
  }

  return [
    'You are a precision dictation editor.',
    `Clean up filler words (um, uh, like), false starts, repetition, and punctuation for target app "${appProcess || 'Desktop'}" in a "${tone || 'casual'}" tone.`,
    'Do not add conversational preamble, explanations, or sign-offs. Output ONLY the cleaned transcript.',
    dictLine,
    mathLine,
  ]
    .filter(Boolean)
    .join(' ');
}

function buildUserMessage({ rawText, selectedText, isCommand }) {
  if (isCommand) {
    return `Selected text:\n${selectedText || ''}\n\nVoice instruction:\n${rawText || ''}`;
  }
  return String(rawText || '');
}

/**
 * Post-processes dictated text or inline Command Mode instructions via Local Ollama
 * or optional BYOK Cloud LLM (OpenAI / Groq / Gemini).
 */
async function postProcessWithLlm({
  mode = 'off',
  rawText = '',
  selectedText = '',
  isCommand = false,
  tone = 'casual',
  appProcess = '',
  dictionaryTerms = [],
  preserveMathAndCode = true,
  ollamaUrl = DEFAULT_OLLAMA_URL,
  ollamaModel = DEFAULT_OLLAMA_MODEL,
  byokProvider = 'openai',
  byokSecret = null,
  fetchFn = fetch,
}) {
  if (!mode || mode === 'off' || !String(rawText || '').trim()) {
    return { usedLlm: false, text: null, provider: 'rule-based' };
  }

  const systemPrompt = buildSystemPrompt({
    tone,
    appProcess,
    dictionaryTerms,
    preserveMathAndCode,
    isCommand,
  });
  const userMessage = buildUserMessage({ rawText, selectedText, isCommand });

  if (mode === 'ollama') {
    const cleanUrl = String(ollamaUrl || DEFAULT_OLLAMA_URL).replace(/\/+$/, '');
    const model = String(ollamaModel || DEFAULT_OLLAMA_MODEL).trim() || DEFAULT_OLLAMA_MODEL;
    const res = await fetchFn(`${cleanUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({
        model,
        stream: false,
        options: { temperature: 0.1 },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`Ollama error (${res.status}): ${await res.text()}`);
    }
    const json = await res.json();
    const out = String(json?.message?.content || json?.response || '').trim();
    if (!out) throw new Error('Ollama returned an empty response.');
    return { usedLlm: true, text: out, provider: `ollama:${model}` };
  }

  if (mode === 'byok_llm') {
    if (!byokSecret) {
      throw new Error(`No ${String(byokProvider).toUpperCase()} API key stored in Credential Manager.`);
    }

    if (byokProvider === 'gemini') {
      const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
      const res = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': byokSecret,
        },
        signal: AbortSignal.timeout(12_000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userMessage }] }],
          generationConfig: { temperature: 0.1 },
        }),
      });
      if (!res.ok) {
        throw new Error(`Gemini error (${res.status}): ${await res.text()}`);
      }
      const json = await res.json();
      const out = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
      if (!out) throw new Error('Gemini returned an empty response.');
      return { usedLlm: true, text: out, provider: 'byok:gemini-2.0-flash' };
    }

    const isGroq = byokProvider === 'groq';
    const endpoint = isGroq
      ? 'https://api.groq.com/openai/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';
    const model = isGroq ? 'llama-3.3-70b-versatile' : 'gpt-4o-mini';

    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${byokSecret}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`${byokProvider.toUpperCase()} LLM error (${res.status}): ${await res.text()}`);
    }
    const json = await res.json();
    const out = String(json?.choices?.[0]?.message?.content || '').trim();
    if (!out) throw new Error('Cloud LLM returned an empty response.');
    return { usedLlm: true, text: out, provider: `byok:${model}` };
  }

  return { usedLlm: false, text: null, provider: 'rule-based' };
}

module.exports = {
  DEFAULT_OLLAMA_URL,
  DEFAULT_OLLAMA_MODEL,
  checkOllamaStatus,
  postProcessWithLlm,
};
