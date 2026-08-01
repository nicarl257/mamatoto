// Thin wrapper around a locally-running Ollama server (https://ollama.com).
// Keeps clinical note text and facility data on our own infrastructure
// instead of sending it to a third-party API - see visitNotesAI.js and
// dashboardAI.js for what actually builds prompts and calls this.
const OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2:3b';
// Only needed once Ollama moves off localhost - Ollama's own API has no auth,
// so a remote box fronts it with a reverse proxy that requires this as a
// bearer token. Unset locally: no header is sent, nothing changes for local dev.
const OLLAMA_API_KEY = process.env.OLLAMA_API_KEY || '';
// A cold model (just started, or evicted from memory after Ollama's idle
// timeout) can take 30-40s just to load before it even starts generating on
// CPU-only hardware - measured ~45s+ on a fresh pull. Subsequent warm calls
// finish in ~15-20s. server.js pings once at boot to pay that cost early
// rather than on a clinician's first real request.
const REQUEST_TIMEOUT_MS = 90000;

// format: 'json' forces syntactically valid JSON out of Ollama - it does NOT
// guarantee our schema is followed. Small models drift from instructions, so
// every caller must still validate/coerce the parsed result itself rather
// than trusting it directly.
async function generate({ system, prompt, json = false, temperature = 0.15, numCtx = 4096 }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(OLLAMA_API_KEY ? { Authorization: `Bearer ${OLLAMA_API_KEY}` } : {}),
      },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        system,
        prompt,
        stream: false,
        format: json ? 'json' : undefined,
        options: { temperature, num_ctx: numCtx },
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('The local AI model timed out. Is Ollama running (ollama serve)?');
    }
    throw new Error('Could not reach the local AI model. Is Ollama running (ollama serve)?');
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    if (response.status === 404) {
      throw new Error(`Model "${OLLAMA_MODEL}" isn't pulled yet. Run: ollama pull ${OLLAMA_MODEL}`);
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('Rejected by the AI host - OLLAMA_API_KEY is missing or wrong.');
    }
    throw new Error(`Ollama returned an error (${response.status}): ${body.slice(0, 200)}`);
  }

  const data = await response.json();
  return data.response || '';
}

module.exports = { generate, OLLAMA_MODEL, OLLAMA_BASE_URL };
