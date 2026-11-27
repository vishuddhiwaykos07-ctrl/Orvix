# Orvix — Build. Collaborate. Deliver.

Phases 1â€“2: React/TypeScript/Vite frontend, Express API, PostgreSQL/Prisma, secure authentication, profiles, multiple workspaces, team roles, project/task CRUD, Kanban/list views, subtasks, assignments, comments, and search/filtering. Real-time collaboration and invitations remain Phase 3.

## About Orvix

Orvix is a futuristic project workspace for teams that want to plan work, coordinate responsibilities, and track progress in one focused place. It combines project management, task workflows, team collaboration, notifications, analytics, and Focus Mode in a bold dark interface.

### Highlights

- Workspaces with owner, admin, member, and guest roles
- Projects with Kanban and list views
- Tasks with priorities, labels, due dates, assignees, subtasks, and dependencies
- Comments, project discussions, activity history, and notifications
- Workspace invitations and member management
- Secure authentication with Argon2id password hashing, sessions, CSRF protection, and rate limits
- Responsive dark futuristic UI with keyboard-friendly Focus Mode
- PostgreSQL persistence through Prisma

## Requirements

- Node.js 24 LTS and npm.
- PostgreSQL 18 (or a compatible supported PostgreSQL server).
- Windows PowerShell users should use `npm.cmd` if execution policy blocks `npm.ps1`.

## Set up

1. Run `npm install` at the repository root.
2. Copy `apps/api/.env.example` to `apps/api/.env`.
3. Create a database and database user you control. Set `DATABASE_URL` in the local environment file. No credentials are committed.
4. Run `npm run db:generate` then `npm run db:migrate`.
5. Run `npm run dev`. Open **http://localhost:5173** (use this exact hostname; cookie mutation origin checks expect it).
6. Register an account. Registration creates your personal workspace atomically.

The API listens at http://localhost:4000. The Vite development server proxies `/api` to it. `WEB_ORIGIN` must match the browser's origin, including scheme and port.

### Database options

Use an existing local PostgreSQL installation or Docker Compose. For Docker, set `POSTGRES_PASSWORD` in your shell and run `docker compose up -d db`. Match that password in `DATABASE_URL`. A running local PostgreSQL server already using port 5432 conflicts with the default Docker mapping; choose one server or adjust the mapping and URL.

Example SQL, executed as your database administrator (replace the placeholder):

```sql
CREATE ROLE git LOGIN PASSWORD 'replace-with-a-local-password';
CREATE DATABASE git_platform OWNER git;
CREATE DATABASE git_platform_test OWNER git;
```

Optional seed: set `SEED_EMAIL` and a unique `SEED_PASSWORD` of at least 12 characters in `apps/api/.env`, then run `npm run db:seed`. Existing seed accounts remain unchanged. Remove the seed password from the file afterward.

## Commands

| Command                    | Purpose                                                                  |
| -------------------------- | ------------------------------------------------------------------------ |
| `npm run dev`              | Start frontend and backend watchers                                      |
| `npm run build`            | Build both applications                                                  |
| `npm run typecheck`        | Type-check frontend and backend                                          |
| `npm run lint`             | ESLint checks                                                            |
| `npm test`                 | Unit/component tests; DB tests skip without explicit test configuration  |
| `npm run test:integration` | Migrate the dedicated test DB and run authentication/authorization tests |
| `npm run db:generate`      | Generate Prisma client                                                   |
| `npm run db:migrate`       | Apply committed migrations                                               |
| `npm run db:seed`          | Create optional development account                                      |

Set `TEST_DATABASE_URL` in `apps/api/.env` to a **separate test database** before running integration tests. The test runner refuses the development database URL. Tests create only uniquely named accounts and clean them up. Database tests cover registration, password hashing, cookie flags, login/logout, expiration, invalid inputs, CSRF, and tenant isolation.

`npm run test:e2e` runs an isolated Microsoft Edge browser session against the local application, covering registration, profile editing, persistence across reloads, theme preferences, command palette, mobile navigation, logout, and login. It creates and removes its own test account. Edge must be installed (or change the Playwright channel to your installed browser).

### Optional isolated local PostgreSQL

If PostgreSQL binaries are installed but your main server credentials are unavailable, run `node scripts/local-db.mjs D:/sql/bin` (substitute your binary path). This initializes an independent instance on **127.0.0.1:55432**, creates development/test databases, and creates the ignored local environment file only if none exists. It does not modify your existing PostgreSQL service. Random credentials and data live under ignored `.local/`; never commit this directory. Restart it with the same command after reboot. Stop it with `D:/sql/bin/pg_ctl.exe -D ".local/postgres" stop` from this project directory.

## Implementation notes

- Passwords use Argon2id. Random session tokens are stored only as SHA-256 digests; tokens stay in HttpOnly, SameSite=Lax cookies. Sessions expire after seven days.
- Production enables Secure cookies and the `__Host-` prefix. Deploy web/API behind the same HTTPS origin and proxy `/api`. Set `NODE_ENV=production` and the exact HTTPS `WEB_ORIGIN`. No deployment is configured by this phase.
- All mutations check the exact Origin; authenticated mutations additionally require the session CSRF token. Rate limits apply to authentication and API traffic. Rate limiting is in-process; a multi-instance deployment needs a shared store.
- Profiles expose only an explicit safe field allowlist. Dashboard queries derive the workspace from authenticated membership, never a client-supplied tenant ID.
- Avatar support uses validated HTTPS URLs. Images are fetched by the browser with no referrer. Task attachments use private authenticated downloads.
- Theme selection persists locally; saved appearance settings also persist on the account. System mode follows OS preference changes.
- A personal workspace is automatically provisioned. Use Workspace & team to create/rename workspaces, add already-registered teammates, manage roles, transfer ownership, or leave. Only owners can appoint admins or transfer ownership; owners must transfer ownership before leaving. Removing a member clears their workspace task assignments and transfers their projects to the workspace owner. In-app invitations are available; email delivery is not configured.
- Statistics reflect persisted memberships and recent activity; no fabricated project/task metrics.
- Password reset, email delivery, full session-device management, and integrations are deferred. There is no placeholder password reset flow.
- UI primitives follow the shadcn approach: local typed components with Radix accessibility primitives and CVA variants. Tailwind is configured; the visual design uses shared CSS variables.

See [development status](DEVELOPMENT_STATUS.md) for actual verification results and outstanding setup.

## Phase 2 workflows

- Open **Projects**, create a project, then create tasks with descriptions, priorities, labels, dates, and multiple workspace assignees. Guests are read-only and cannot be assigned tasks.
- Drag cards between Backlog, To do, In progress, and Done, or change status in list view/task details. All views use the same PostgreSQL records. Filtering supports text/labels, status, priority, and assignee; sorting supports creation date, due date, and title. Tasks are paginated at 50 per page, including in board view; displayed column counts reflect the current page and filters.
- Open a task to edit it, add a first-level subtask, or discuss it. Comment authors and workspace admins can edit/delete comments. Parent deletion also deletes its subtasks and comments; the UI asks for confirmation.
- Project owners and workspace admins can edit, archive, restore, or permanently delete projects. Deletion requires confirmation. Archived projects preserve their task data.
- Every project/task/comment request derives authorization from the authenticated workspace membership. Mutation transactions lock the workspace row so role changes and task assignment validation cannot race with member removal.
- Workspaces are shared spaces: all members can read all projects within their workspace; private project-level membership is not included. Custom workflows, rich-text editing, recurring tasks, dependencies, and templates remain later-phase work.

The database test command now runs both authentication and Phase 2 authorization suites. The browser command runs both foundation and full project/task journeys, including real drag-and-drop and mobile layout checks. The Effect override pins a compatible patched release for Prisma's tooling dependency.

## Phase 6 quality and deployment

- `npm run test` runs unit/component tests; `npm run test:integration` runs against the separate PostgreSQL test database; `npm run test:e2e` runs the three Microsoft Edge journeys.
- `npm run typecheck`, `npm run lint`, and `npm run build` are required checks before deployment. The production build emits only harmless upstream Zod annotation warnings.
- Docker deployment files are [Dockerfile.api](./Dockerfile.api), [Dockerfile.web](./Dockerfile.web), [compose.yaml](./compose.yaml), and [deploy/nginx.conf](./deploy/nginx.conf). Operations and security notes are in [docs/OPERATIONS.md](./docs/OPERATIONS.md) and [docs/SECURITY_REVIEW.md](./docs/SECURITY_REVIEW.md).
- Set `SEED_EMAIL` and `SEED_PASSWORD` before `npm run db:seed` to create a demo account, project, milestone, tasks, and template. Never use demo credentials in production.

## Phase 3 collaboration

- Workspace & team includes invitations: invite by account email, accept/decline, and revoke. Invitations expire after seven days and also appear after a new user registers with the invited email. Email delivery is not configured.
- Project discussion shows the latest 50 persisted messages, with typing indicators. Presence lists online workspace members in the live indicator's tooltip. Guests can read but cannot post.
- Socket.IO uses authenticated WebSocket connections with exact Origin and CSRF checks. Workspace subscriptions check membership; mutations invalidate cached queries. Reconnect reloads persisted state, and a 30-second refresh recovers changes when WebSockets are unavailable. Member removal and logout revoke connected access.
- Notifications persist invitation, assignment, and comment events for their recipients; project discussion notifies the project owner. The inbox displays the newest 50 with unread counts and mark-read actions. Workspace activity is paginated in Workspace & team.
- Task attachments accept PNG/JPEG/PDF and UTF-8 TXT/MD/CSV/JSON, validate signatures or text encoding, and download as attachments through permission-checked routes. Limits: 5 MB/file, 25/task, 100 MB/workspace. Private bytes are stored in PostgreSQL and cascade with task deletion; no public file URLs or separate storage setup.
- Production reverse proxies must forward `/socket.io` WebSocket upgrades as well as `/api`. Real-time rooms/presence and rate-limit state currently run in one API process; multi-instance deployment needs shared adapters. Files are not malware-scanned and are served as downloads, never rendered inline.
- `npm run test:integration` includes collaboration permissions and socket revocation. `npm run test:e2e` includes two-browser invitations, typing, live discussions, offline/reconnect recovery, notifications, upload and download.

