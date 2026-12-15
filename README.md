# Wynn.ai — Virtual Assistant

**Live demo: [wynn-virtual-assistant.vercel.app](https://wynn-virtual-assistant.vercel.app/)**

Wynn is a conversational assistant with typed chat, optional browser dictation, and spoken replies. The modern browser demo uses **Groq**, with `openai/gpt-oss-20b` as its default model. It replaces the original retired GPT-3 `text-davinci-001` integration.

## Original interface

The public demo preserves the original SVG sphere, blob animation, colors, typography, microphone button and creator credits (Pranjal, Prince and Riya). Browser chat/transcripts and voice settings are in an optional dialog; the Groq migration does not replace the original design. Original visual assets remain in `static/` and are copied to `web/static/`.

## Current implementation

- The page is served statically; `api/chat.mjs` and `api/transcribe.mjs` are Vercel Node.js functions that calls Groq. The API key stays server-side.
- Conversations are isolated in each browser tab's memory. The application does not persist or log chat content. Sending shares text and recent conversation context with Groq; the provider's data policies still apply.
- Messages are limited to 2,000 characters. Recent context is bounded and older/long messages may be shortened. The assistant has no browsing, device control, or external tools.
- Dictation uses microphone recording through MediaRecorder, then Groq Whisper (`whisper-large-v3-turbo`) for transcription. Tap the microphone again or Stop to finish; recordings stop automatically after 30 seconds and must be under 2 MB. Audio is sent to Groq, is not saved by this application, and the transcript stays for review before sending to chat. Browser SpeechRecognition is no longer required. Typed chat is available without a microphone. Speech playback uses the browser's available voices.
- Clear/New chat cancels a pending request and clears local conversation. Stop cancels waiting, dictation, or speech playback. Hiding the tab stops dictation and playback.
- Model requests have server and browser timeouts. Missing keys, capacity/quota errors, unavailable services, and unsupported browser voice features get explicit messages rather than indefinite loading.

## Deploy on Vercel

Import the repository root and choose framework **Other**. `vercel.json` selects no dependency installation, `npm run build`, output `web`, and the `api/chat.mjs` serverless function. It does not deploy the original Flask application.

Add **GROQ_API_KEY** as a sensitive server-side environment variable. Do not paste the key into chat, commit it, use a public environment prefix, or put it in browser JavaScript. Redeploy after changing the secret.

Optional: `GROQ_MODEL` defaults to `openai/gpt-oss-20b`. Request options use `reasoning_effort: low` and 1,024 completion tokens for this model; switching to unrelated models may require adapting those fields. Provider free-tier eligibility and limits depend on your account and may change. A ChatGPT subscription is not used by this deployment.

The endpoint performs origin checks and input validation, with a best-effort eight-requests-per-minute throttle per hashed client IP in each function instance. This is not a durable global usage cap or authentication. Keep provider billing limits appropriate for a public demo. No raw IP address is retained by application code; hosting infrastructure has its own logs.

## Local development and checks

Node 22+ is sufficient; there are no runtime npm dependencies. To run the static page and function together, use the official Vercel CLI (`vercel dev`) with `GROQ_API_KEY` configured through local environment settings. A plain static file server can render the interface but cannot serve `/api/chat`.

```sh
node --check web/app.js
node --check lib/chat.mjs
node --test tests/*.test.mjs
```

Tests mock Groq responses and cover validation, model requests, configuration secrecy, origin/method rejection, quotas, errors, and context trimming. Real inference and browser voice behavior need live testing after the deployment key is added.

## Original Python prototype

`app.py`, `wynn.py`, `templates/`, and `static/` are retained as legacy project code. The old Flask routes used the server's microphone/speaker and a shared bot instance, so they are not suitable for the public browser demo. The old API credential was removed from current code; revoke it if it was still active because Git history retains it. Legacy configuration now reads `OPENAI_API_KEY` from the environment but its retired completion call is not used by the deployment.

Historical README: [docs/ORIGINAL_README.md](docs/ORIGINAL_README.md).
