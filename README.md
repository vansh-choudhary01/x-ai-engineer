# X AI Engineer

A production-grade autonomous AI engineer persona system for X (Twitter). Continuously learns from AI research, GitHub, Hacker News, Reddit, and arXiv — generates insightful replies and threads with human approval before posting.

## Architecture

```
collector → classifier → knowledge → memory
                                        ↓
                              comment/thread agents
                                        ↓
                               safety filter
                                        ↓
                             approval queue (human review)
                                        ↓
                               publisher → metrics → learning loop
```

## Services

| Service | Port | Purpose |
|---|---|---|
| collector-service | 3001 | Fetches content from all sources every 30min |
| classifier-service | 3002 | Scores relevance, stores embeddings in Qdrant |
| knowledge-service | 3003 | Extracts summaries/insights via LangGraph |
| memory-service | 3004 | Semantic search over memories and knowledge |
| comment-service | 3005 | Generates replies via LangGraph agent |
| thread-service | 3006 | Generates 8-15 tweet threads via LangGraph |
| publisher-service | 3007 | Approval queue, posting, metrics, learning loop |

## Quick Start

### 1. Clone and configure

```bash
git clone https://github.com/vansh-choudhary01/x-ai-engineer.git
cd x-ai-engineer
cp .env.example .env
# Fill in your API keys in .env
```

### 2. Start infrastructure

```bash
npm run docker:up
```

### 3. Run database migrations

```bash
cd packages/shared
npx prisma migrate dev --name init
npx prisma generate
```

### 4. Install dependencies and build

```bash
npm install
npm run build
```

### 5. Start all services (dev)

```bash
npm run dev
```

## Approval Workflow

All generated content requires human approval before posting. Use the publisher API:

```bash
# List pending items
GET http://localhost:3007/approval/pending

# Approve a single item
PATCH http://localhost:3007/approval/:id
{ "status": "APPROVED" }

# Reject with note
PATCH http://localhost:3007/approval/:id
{ "status": "REJECTED", "reviewNote": "Too generic" }

# Bulk approve
POST http://localhost:3007/approval/bulk-approve
{ "ids": ["id1", "id2"] }
```

## Manually trigger content generation

```bash
# Trigger collection from all sources
POST http://localhost:3001/collect/all

# Generate a reply to a tweet
POST http://localhost:3005/reply
{
  "tweetId": "123456",
  "tweetContent": "Flash Attention is overrated",
  "tweetAuthor": "someuser",
  "tweetUrl": "https://twitter.com/i/web/status/123456"
}

# Generate a thread from a paper/repo
POST http://localhost:3006/thread
{
  "sourceUrl": "https://arxiv.org/abs/2405.00000",
  "sourceType": "paper",
  "title": "Flash Attention 3",
  "summary": "New attention algorithm with 3x speedup..."
}
```

## Environment Variables

See `.env.example` for all required variables. Key ones:

- `OPENAI_API_KEY` — GPT-4o for generation, text-embedding-3-small for embeddings
- `X_BEARER_TOKEN` — For reading tweets
- `X_API_KEY/SECRET/ACCESS_TOKEN/SECRET` — For posting
- `GITHUB_TOKEN` — For GitHub trending
- `HUMAN_APPROVAL_MODE=true` — Never auto-posts (recommended)

## Tech Stack

- **Runtime**: Node.js 20, TypeScript
- **Framework**: Fastify
- **Agent Framework**: LangGraph
- **Database**: PostgreSQL + Prisma
- **Vector DB**: Qdrant
- **Queue**: Redis + BullMQ
- **AI**: OpenAI GPT-4o + text-embedding-3-small
- **Containers**: Docker + Docker Compose
- **Monorepo**: Turborepo

## Safety

- All content passes a toxicity/safety LLM filter before entering the approval queue
- Human approval required before any post goes live (`HUMAN_APPROVAL_MODE=true`)
- Rate limiting: 10 replies/hour, 3 threads/day, 10 posts/day
- Duplicate detection via Jaccard similarity
- No political content, no personal attacks, no spam patterns
