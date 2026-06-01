# X AI Engineer — Local-First Edition

A production-grade autonomous AI engineer persona for X (Twitter).  
Runs **100% locally** — no OpenAI, no Twitter API, no cloud dependencies.

```
Ollama (qwen3 + nomic-embed-text)
  ↓ generation + embeddings
Collector → Classifier → Knowledge → Memory
                                        ↓
                              Comment / Thread agents (LangGraph)
                                        ↓
                               Safety filter
                                        ↓
                          Approval queue (human review)
                                        ↓
                    Publisher → Playwright-service → x.com
                                        ↓
                          Metrics → Learning loop
```

## Requirements

- Node.js 20+
- Docker + Docker Compose
- [Ollama](https://ollama.com) installed and running
- 32 GB RAM recommended (16 GB works with `qwen3:latest`)

## Quick Start

```bash
git clone https://github.com/vansh-choudhary01/x-ai-engineer.git
cd x-ai-engineer

# 1. One-command setup (copies .env, starts infra, migrates DB, pulls models)
npm run setup

# 2. Install dependencies
npm install

# 3. Start all services
npm run dev
```

Open the dashboard: http://localhost:3009

## Manual Setup

```bash
# Copy local env
cp .env.development .env

# Start infrastructure only (postgres, redis, qdrant)
npm run docker:infra

# Push database schema
npm run db:push

# Pull Ollama models
ollama pull qwen3:latest        # ~2.3GB — generation
ollama pull nomic-embed-text    # ~274MB — embeddings

# Start services
npm run dev
```

## Model Selection

Edit `OLLAMA_CHAT_MODEL` in `.env`:

| RAM   | Model          | Quality  |
|-------|----------------|----------|
| 8 GB  | `qwen3:latest` | Good     |
| 16 GB | `qwen3:14b`    | Better   |
| 32 GB | `llama3.3`     | Best     |

Pull alternatives:
```bash
npm run ollama:setup:14b   # qwen3:14b
npm run ollama:setup:llama # llama3.3
```

## Services

| Service            | Port | Purpose                                      |
|--------------------|------|----------------------------------------------|
| collector-service  | 3001 | GitHub, HN, Reddit, arXiv every 30 min       |
| classifier-service | 3002 | Ollama relevance scoring + Qdrant embeddings |
| knowledge-service  | 3003 | LangGraph extraction pipeline                |
| memory-service     | 3004 | Semantic search (nomic-embed-text + Qdrant)  |
| comment-service    | 3005 | LangGraph reply agent                        |
| thread-service     | 3006 | LangGraph thread agent                       |
| publisher-service  | 3007 | Approval queue + learning loop               |
| playwright-service | 3008 | X.com browser automation (collect + post)    |
| dashboard          | 3009 | Local review UI                              |

## X Authentication (First Run)

The playwright-service uses a persistent browser profile. On first run you must log in manually:

```bash
# Set headless=false temporarily
PLAYWRIGHT_HEADLESS=false npm run dev --filter=@xai/playwright-service

# A browser window opens — log in to x.com normally
# Session is saved to ./playwright-profile and survives restarts
```

## Approval Workflow

All generated content requires human approval. Use the dashboard at http://localhost:3009 or the API:

```bash
# List pending
GET http://localhost:3007/approval/pending

# Approve
PATCH http://localhost:3007/approval/:id
{ "status": "APPROVED" }

# Reject
PATCH http://localhost:3007/approval/:id
{ "status": "REJECTED", "reviewNote": "Too generic" }
```

## Human-Like Behavior

Every Playwright action uses randomized delays:
- Reading: 2–10 seconds
- Replying: 5–30 seconds  
- Posting: 30–180 seconds
- Keystrokes: 50–150ms per character

## Architecture Notes

- `packages/utils/ollama.ts` — drop-in replacement for `openai.ts`. Exports identical `embed()`, `chat()`, `chatText()` signatures.
- `apps/playwright-service` — replaces all Twitter API calls. Maintains persistent Chromium session.
- `apps/publisher-service/src/playwright-client.ts` — thin HTTP client that delegates posting to playwright-service.
- Qdrant vector size changed from 1536 (OpenAI) → 768 (nomic-embed-text). Re-run `db:push` and recreate collections on migration.
- Style learning: every approved post is stored as a `StyleExample` with weight 1.2, feeding future generation.

## Zero External Dependencies

The system runs completely offline except for:
- x.com (Playwright browser)
- github.com (trending repos — optional)
- news.ycombinator.com (HN — optional)
- reddit.com (optional)
- arxiv.org (optional)
