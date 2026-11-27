# Vercel + Supabase deployment

Orvix can run without Render by deploying the Vite frontend and Express API on Vercel and using Supabase as the PostgreSQL provider.

## Supabase

1. Create a Supabase project.
2. Open **Connect** and copy the transaction pooler connection string.
3. Add it as `DATABASE_URL` in Vercel.
4. Run the Prisma migrations against the Supabase connection string:

```bash
npm run db:migrate -w @git/api
```

## Vercel

1. Import `https://github.com/vishuddhiwaykos07-ctrl/Orvix`.
2. Keep the repository root as the project root.
3. Add `DATABASE_URL`, `NODE_ENV=production`, and `WEB_ORIGIN` set to the Vercel deployment URL.
4. Deploy.

The root `vercel.json` builds `apps/web` and routes `/api/*` to the Express function in `api/index.ts`. Socket.IO presence updates are not available through Vercel serverless functions; the normal REST collaboration features continue to work.
