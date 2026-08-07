# Par Coach Backend — Production Deployment

## Quick Start (Production)

```bash
# 1. Set required environment variables
export JWT_SECRET="your-strong-secret-here"
export DB_PATH="/data/parcoach.db"
export NODE_ENV="production"
export PORT=3001

# Optional
export STRIPE_SECRET_KEY="sk_live_..."
export STRIPE_WEBHOOK_SECRET="whsec_..."
export CORS_ORIGINS="https://yourapp.com,https://admin.yourapp.com"

# 2. Build
npm run build

# 3. Start
node dist/server.js
```

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `JWT_SECRET` | **Yes** | (dev fallback) | Secret for JWT token signing |
| `DB_PATH` | **Yes** | — | Path to SQLite database file |
| `NODE_ENV` | No | — | Set to `production` for stricter settings |
| `PORT` | No | `3001` | Server listen port |
| `HOST` | No | `0.0.0.0` | Bind address |
| `CORS_ORIGINS` | No | `*` (dev) | Comma-separated allowed origins |
| `STRIPE_SECRET_KEY` | No | — | Stripe API secret key |
| `STRIPE_WEBHOOK_SECRET` | No | — | Stripe webhook signing secret |
| `AI_PROVIDER` | No | `fallback` | `openai` or `fallback` |
| `OPENAI_API_KEY` | No | — | OpenAI API key |

## Database

The backend uses **SQLite** via `better-sqlite3`. In production, set `DB_PATH` to a persistent location (e.g., `/data/parcoach.db`). The server auto-runs migrations and seeds on startup.

### Backups
```bash
# Backup
cp /data/parcoach.db /backups/parcoach-$(date +%Y%m%d).db

# Restore
cp /backups/parcoach-20260729.db /data/parcoach.db
```

## Hosting Options

### Fly.io
```bash
fly launch --name parcoach-api
fly secrets set JWT_SECRET=... DB_PATH=/data/parcoach.db
fly deploy
```

### Railway
```bash
railway up
railway variables set JWT_SECRET=... DB_PATH=/data/parcoach.db
```

### Render
Create a Web Service pointing to this repo with:
- Build Command: `npm install && npm run build`
- Start Command: `node dist/server.js`

## CORS

In production (`NODE_ENV=production`), CORS is restricted to origins listed in `CORS_ORIGINS` (comma-separated):

```
CORS_ORIGINS=https://myapp.com,https://admin.myapp.com
```

In dev mode, all origins are allowed.

## Health Check

```
GET /api/health → {"status":"ok","timestamp":"...","version":"1.0.0"}
```

## API Endpoints (16 tables, 40+ endpoints)

- `POST /api/auth/register` — User registration
- `POST /api/auth/login` — Login (returns JWT access + refresh tokens)
- `GET /api/users/me` — User profile with streak stats
- `POST /api/streaks/check-in` — Daily check-in
- `GET /api/streaks/current` — Current streak info
- `GET/POST/PUT/DELETE /api/rounds` — Score tracking
- `POST /api/assessments` — Skill assessment
- `POST /api/plans/generate` — Practice plan generation
- `POST /api/webhooks/stripe` — Stripe webhooks
- Plus: chat, library, tips, stats, goals, practice endpoints

## Architecture

- **Runtime**: Node.js 22+
- **Framework**: Fastify 5
- **Database**: SQLite (better-sqlite3, WAL mode)
- **Auth**: JWT (access 15min + refresh 30day)
- **TypeScript** → compiled to CommonJS (`dist/`)
