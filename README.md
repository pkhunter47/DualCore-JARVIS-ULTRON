# JARVIS / ULTRON — Dual Core
A personal AI workspace based on two original HTML assistants. Choose a persona and chat with Gemini; use browser voice recognition and speech synthesis, attach supported files, and request web-grounded responses.

## Features
- Two distinct personas and themes, separate browser-local chat history
- Speech-to-text and spoken replies, English/Bangla/Hindi voice options subject to browser support. Automatic JARVIS voice prefers Microsoft Ryan Online (Natural), British English, pitch 0.85 and speed 1.0. Automatic ULTRON voice prefers Microsoft Guy Online (Natural), American English, pitch 0.65 and speed 0.90. Preferences include separate manual voice selections and preview buttons. Microsoft Edge is recommended; actual voices and pitch support depend on the browser/device. No additional TTS API key is needed. These are synthetic voice styles, not exact movie actor voices.
- PDF, image, audio, text/code, CSV, DOCX and XLSX attachments (Office documents are extracted as text; complex layout/formulas may not be represented)
- Google Search grounding when available, with source links
- Local task checklist, downloadable Markdown replies/conversations
- API key held server-side only; no credential in frontend or source

## Run privately on your computer
Install Node.js 22+. Copy .env.example to .env, replace the placeholder with your own Gemini Developer API key, then run:
```sh
npm run build
npm test
npm start
```
Open http://127.0.0.1:8787. The local server binds to loopback only.

## Hosting
The deployment is a Worker with a private Sites access boundary. The source hosting manifest is project-specific; for your own Worker deployment use dist/server/index.js and set GEMINI_API_KEY as a runtime secret. **Do not expose the server publicly without authentication and rate limiting.** Do not commit .env files.

## Limits
This is not a full Gemini product clone: it uses the Gemini API, whose availability, quota, search grounding, billing and model limits depend on your Google project. Browser-native recognition is turn-based rather than full-duplex audio, and requires microphone permission. Chat history and tasks are browser-local, not synced across devices. Attachments are supplied for the current turn; reattach for detailed follow-ups. No email/calendar/account connectors, background jobs or arbitrary computer control are included. Task management is a local checklist, not a reminder service. Responses can be inaccurate; external actions are not claimed as completed.

Original HTML references are preserved in original/. They are not used in production and may require manual key entry if opened independently. Production users should use the combined interface.

API docs: https://ai.google.dev/gemini-api/docs

## Online private assistant
https://jarvis-ultron-personal-ai.bigflounder33.chatgpt.site

## Standalone GitHub Pages edition
The generated static site lives in `docs/`. Rebuild it with `npm run build:pages` after changing the shared web source. Configure GitHub **Settings → Pages → Deploy from a branch → main → /docs**. The expected project URL is https://pkhunter47.github.io/DualCore-JARVIS-ULTRON/ once Pages is enabled and deployed. No ChatGPT Site or backend is required. Each visitor supplies their own Gemini API key in Preferences; the key is held in the current tab's memory and sent directly to Google, never committed or saved to browser storage. For privacy and billing, use a dedicated key restricted to the Gemini API. A public site cannot conceal a shared API key, so do not hard-code one. The server-based edition remains available for private hosting.
