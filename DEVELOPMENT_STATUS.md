# Development status

## Phase 6 — implemented and locally verified

- Added Docker production images for API and web, an Nginx SPA/API/WebSocket reverse proxy, and a Compose production stack. `/api/health` is liveness; `/api/ready` checks database readiness.
- Added security and operations runbooks covering cookies, CSRF, Origin checks, tenant isolation, uploads, WebSockets, backups, scaling, and deployment secrets.
- Seed data now creates a demo project with tasks, a milestone, and a reusable template when `SEED_EMAIL` and `SEED_PASSWORD` are supplied.
- Existing unit, integration, browser, type-check, lint, and production-build commands remain the verification path. The current app is still a single-process deployment for real-time state and in-process rate limits.
- Final verification: Prisma generation, type-check, lint, production build, 20 database integration tests, and all 3 Microsoft Edge browser journeys passed. Both `/api/health` and `/api/ready` return successfully. The app remains running at `http://localhost:5173/projects`.

## Phase 5 — implemented and locally verified

- Project Pulse computes delivery health, completion and overdue work, with optional authenticated GitHub repository links. This stores a repository URL only; OAuth, issue sync and webhooks remain unconfigured.
- Focus Mode opens a distraction-free task view. Team Balance shows active and completed assignment counts per member.
- Workspace templates save starter task sets and can be applied to projects through the API. Achievements are computed from persisted workspace activity.
- Added the additive premium migration for project GitHub links and reusable templates.
- Verification: Prisma generation/migrations, type-check, lint, production build, integration tests, and browser journeys pass. The collaboration browser journey was rerun after the premium migration and passed.

## Phase 4 — implemented and locally verified

- Advanced planning data: milestones, task dependencies with same-project and cycle checks, project planning feed, and due-date calendar/timeline view.
- Workspace analytics and per-project reports expose task totals, completion rate, status distribution, overdue work, and priority counts.
- Project documents provide authenticated, workspace-scoped Markdown notes with create/read/update/delete support.
- Phase 4 uses an additive migration and preserves existing project/task data. Rich calendar drag editing and external calendar sync remain future enhancements.
- Verification: Prisma client generation, type-check, lint, production build, 20 PostgreSQL integration tests, and all 3 browser journeys pass. The Phase 4 migration is applied to both development and test databases. API health is `ok`, and the dev app remains running at `http://localhost:5173/projects`.

## Phase 3 — implemented and locally verified

- Expiring account-email invitations with accept/decline/revoke and owner-only admin invitations. In-app delivery works for existing accounts and after registration; email delivery remains unconfigured.
- Authenticated Socket.IO WebSockets, membership-checked workspace/project rooms, online presence and typing indicators. Saved mutations refresh other clients; reconnect reloads persisted data, event IDs deduplicate updates, and periodic refresh covers unavailable sockets. Logout/removal revoke socket access.
- Persisted assignment/comment/invitation notifications, project-owner discussion notifications, unread counts and mark-read actions. Latest 50 shown; workspace activity paginated at 30.
- Project discussions with the latest 50 saved messages. Private task attachments with authenticated downloads, filename/type/signature checks, 5 MB/file, 25/task and 100 MB/workspace limits; bytes stored in PostgreSQL with cascaded deletion.
- Third migration applied to development and test databases without data resets. Added two-user browser and permission/socket integration coverage.
- Verification: build/type-check/lint passed; 7 unit/component tests, 20 PostgreSQL integration tests, and all 3 Edge browser journeys passed (30 total). Collaboration browser coverage includes invitation acceptance, two-way live messages, presence/typing, offline/reconnect without duplicates, notifications and file upload/download. Database tests cover invitation identity/expiry/replay/revocation, private files/type/size rejection, notification ownership, room authorization and immediate member-removal revocation. Earlier phases remain passing.
- Fixed same-origin polling rejection by using WebSocket transport with strict Origin checks. Coalesced live invalidations to reduce refetch bursts. API limits return readable JSON errors and separate authenticated-user limits; sign-in limits exclude read-only session checks. Browser drag tests wait for the saved task/dialog transition before dragging.
- Single API process only for socket room/presence and rate limits. Production needs WebSocket proxy support and shared state before scaling to multiple instances. Uploaded files are not malware-scanned and are downloaded rather than rendered inline. Avatars remain HTTPS URLs.

## Phase 2 — implemented and locally verified

- Workspace creation, rename, persistent switching, existing-account member addition, Owner/Admin/Member/Guest roles, ownership transfer, member removal, and leave flow.
- Project CRUD, description/color/status/due date, progress from saved tasks, archive/restore, and delete confirmation.
- Task CRUD, four statuses, four priorities, descriptions, labels, due dates, multiple assignees, first-level subtasks, and comments with author/admin editing/deletion.
- dnd-kit Kanban drag-and-drop and synchronized list/status editing; search, status/priority/assignee filters, sorting, and 50-item pagination.
- Server-side tenant and role checks on every endpoint; transactional mutation/assignment validation; guest read-only access; parent and assignee tenant validation; cascaded task/project deletion.
- Workspace-scoped activity and dashboard, responsive screens, accessible dialogs, error/empty/loading states.
- Additive core migration applied without resetting existing accounts or user data.

Current validation: build, type-check, and lint pass; 7 unit/component tests pass; 15 PostgreSQL integration tests pass; both Playwright journeys pass. The Phase 2 browser journey verifies workspace/project creation, assignments, comments, fresh subtask forms, drag-and-drop, preserved fields, list synchronization, search, reload persistence, archive/restore, and mobile overflow. Screenshots inspected at desktop and 390px widths. Dependency installation reported zero vulnerabilities.

The app is left running at **http://localhost:5173/projects**. All workspace members can access workspace projects. Workflows currently use four fixed statuses; rich text and advanced planning features are deferred. Board counts reflect the current page/filter, as labeled in the UI.

## Phase 1 — implemented and locally verified

- npm-workspaces monorepo: React/TypeScript/Vite frontend, Express/TypeScript API, shared Zod schemas and types.
- PostgreSQL/Prisma models and initial SQL migration for users, hashed sessions, personal workspaces, memberships, and activity.
- Registration, login, logout, seven-day sessions, Argon2id passwords, safe public user fields, HttpOnly cookies, production Secure cookie flag, origin checks, session CSRF tokens, validation, rate limits, security headers, and safe errors.
- Editable name, bio, skills, HTTPS avatar URL, and saved appearance preferences.
- Responsive dashboard, database-backed workspace statistics and activity, profile settings, collapsible sidebar, mobile menu, account menu, accessible Radix dialogs, command palette (Ctrl/Cmd+K), empty/loading/error states, and light/dark/system appearance.
- Separate frontend feature/layout/page modules; local shadcn-style button primitive; Tailwind and CSS design tokens.
- Environment template, optional idempotent seed, database helper, Docker configuration, VS Code tasks, and setup documentation.

## Verification — 2026-11-23

- `npm run build`: passed, both applications. Vite reports harmless upstream Zod comment-annotation warnings; builds finish successfully.
- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm test`: 4 passed. The 6 database tests intentionally skip in this unconfigured unit invocation.
- `npm run test:integration`: all 6 passed against a separate PostgreSQL database. Covers registration, Argon2id hashing, cookies, session persistence/expiry, login/logout, profile validation, CSRF, and workspace isolation.
- `npm run test:e2e`: 1 complete Playwright journey passed in Microsoft Edge. Covers registration, immediate navigation after auth, profile persistence, saved and quick-switch themes across reloads, command palette, mobile navigation, logout, and login. Browser test account is removed afterward.
- Desktop dashboard and mobile dark profile screenshots inspected; no horizontal overflow at 390px.
- Dependency audit after compatible Effect override: 0 vulnerabilities reported.
- Initial migration applied to both local databases. Repeated migrate deploy reports no pending migrations.

## Local setup and commands

The isolated PostgreSQL instance uses `127.0.0.1:55432`; the existing PostgreSQL service was not modified. Database data and generated credentials are in ignored `.local/`. An ignored `apps/api/.env` contains the working development and separate test URLs. No credentials are committed.

After a reboot: `node scripts/local-db.mjs D:/sql/bin`.

Start app: `npm.cmd run dev`; open **http://localhost:5173**. The API listens on port 4000. Use `localhost` in the browser because it matches the configured mutation origin. On other machines, follow README setup using your own database URLs.

Schema/client: `npm run db:generate`, `npm run db:migrate`.

Seed (optional): set `SEED_EMAIL` and `SEED_PASSWORD` locally, then `npm run db:seed`.

Stop the isolated database when desired: `D:/sql/bin/pg_ctl.exe -D ".local/postgres" stop`.

## Pending — do not start until instructed

Phase 4: calendar, timeline, dependencies, milestones, analytics, reports and documents.

Later phases: calendars/timelines, advanced analytics, documents, integrations, achievements, templates, custom workflows, and optional AI.

Password reset/email delivery and advanced account/session management are not implemented. Avatar support currently accepts HTTPS image URLs, not uploads.

Local verification is not a production-readiness certification. Deployment, multi-instance rate-limit storage, wider browser/accessibility audits, backups, and production operations remain future work.
