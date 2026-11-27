# Production operations

Build and run the production stack with Docker Compose after setting `POSTGRES_PASSWORD`, `WEB_ORIGIN`, and a strong database URL in the API environment. Apply Prisma migrations before accepting traffic:

```powershell
docker compose up -d db
docker compose run --rm api npm run db:migrate
docker compose up -d api web
```

The web container serves the SPA and reverse-proxies `/api` and `/socket.io` to the API. The API must use HTTPS in production so its `__Host-git_session` cookie is accepted. Set `WEB_ORIGIN` to the public HTTPS origin.

The current rate limiter and Socket.IO presence state are process-local. Run one API replica, or add shared Redis adapters and a shared rate-limit store before scaling horizontally. PostgreSQL backups, TLS termination, log retention, and attachment malware scanning belong at the deployment boundary.

Health checks use `GET /api/health`; readiness includes a database query. Never commit `.env`, `.local`, database passwords, session secrets, or seed credentials.
