# Friday Emails

API-only email/SMS relay service built with Next.js, Nodemailer, and Supabase. Deploys to Vercel with zero config.

## Setup

### 1. Supabase

Create a project at [supabase.com](https://supabase.com), then run the migration:

```sql
-- Run in Supabase SQL Editor (or use the file at supabase/migration.sql)
CREATE TABLE messages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at timestamptz DEFAULT now(),
  direction text NOT NULL,
  channel text NOT NULL,
  sender text NOT NULL,
  recipient text NOT NULL,
  subject text,
  body text,
  status text NOT NULL,
  error text
);

CREATE INDEX idx_messages_created_at ON messages (created_at DESC);
CREATE INDEX idx_messages_direction ON messages (direction);
```

### 2. Gmail App Password

1. Enable 2FA on your Google account
2. Go to [App Passwords](https://myaccount.google.com/apppasswords)
3. Generate a new app password for "Mail"
4. Use the 16-character password as `GMAIL_APP_PASSWORD`

### 3. Environment Variables

Copy `.env` and fill in real values:

| Variable | Description |
|----------|-------------|
| `API_SECRET` | Random string for authenticating requests |
| `GMAIL_USER` | Gmail address (jarvis.friday.coms@gmail.com) |
| `GMAIL_APP_PASSWORD` | 16-char app password from step 2 |
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_ANON_KEY` | Your Supabase anon/public key |

### 4. Install & Run

```bash
yarn install
yarn dev
```

### 5. Deploy to Vercel

```bash
# Push to GitHub, then:
vercel --prod
# Or connect the repo in the Vercel dashboard
# Set all env vars in Vercel project settings
```

## API Endpoints

### POST /api/send

Send an email or SMS (via carrier gateway).

```bash
curl -X POST https://your-app.vercel.app/api/send \
  -H "Content-Type: application/json" \
  -d '{
    "to": "someone@example.com",
    "subject": "Hello",
    "body": "Message content",
    "type": "email",
    "secret": "your-api-secret"
  }'
```

For SMS, set `type: "sms"` and use a carrier gateway address as `to`:
```json
{ "to": "8055551234@tmomail.net", "type": "sms", ... }
```

### POST /api/receive

Webhook for inbound messages (future use).

```bash
curl -X POST https://your-app.vercel.app/api/receive \
  -H "Content-Type: application/json" \
  -d '{
    "from": "sender@example.com",
    "to": "you@gmail.com",
    "subject": "Re: Hello",
    "body": "Reply content",
    "channel": "email",
    "secret": "your-api-secret"
  }'
```

### GET /api/logs

Query message history. Accepts secret via `Authorization: Bearer <secret>` header (preferred) or `?secret=` query param.

```bash
curl -H "Authorization: Bearer your-api-secret" \
  "https://your-app.vercel.app/api/logs?limit=20&direction=outbound&search=hello"
```

### GET /api/health

Health check (no auth required).

```bash
curl https://your-app.vercel.app/api/health
# => { "status": "ok", "timestamp": "2024-01-01T00:00:00.000Z" }
```

## Rate Limiting

All authenticated endpoints are rate-limited to 30 requests per minute per IP.
