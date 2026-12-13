# Architecture Decisions

See [`docs/pa3/decisions.html`](../docs/pa3/decisions.html) for the full PA#3 decision summary.

## 2026-12-13 — PA#3 Delivery Stack & Agent Design

- **Model:** Google Gemini `gemini-3.5-flash-lite` via Go stdlib `net/http` (`LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, optional `LLM_BASE_URL`); zero new Go dependencies.
- **Structured output:** Gemini `responseMimeType: "application/json"` + `responseSchema`, decoded in Go with `DisallowUnknownFields()` and validated against explicit schema rules before `planvalidation`.
- **Agent orchestration:** Code-orchestrated 7 trusted tools + Gemini JSON scoring, day-frame/item proposal, and repair (Brief §5 & Rubric Criterion 2). Hard limits: 2 repair rounds, 12 tool calls, 90 seconds (active processing).
- **Web UI:** Vite + React + TypeScript in `web/` served same-origin from Go `cmd/server` (`__Host-session`, `SameSite=Strict`, exact `PUBLIC_ORIGIN`, no CORS).
- **Hosting (free tier):** Google Cloud Run (`--min-instances=0`) + Supabase Free Tier PostgreSQL (Session Pooler IPv4 port 5432) + PostgreSQL-backed sessions (`005_sessions`, SHA-256 token hashes).
