# Security review

- Passwords use Argon2id; session cookies are HttpOnly, SameSite=Lax, Secure and `__Host-` in production.
- Mutations require an exact Origin and session CSRF token. Authenticated tenant routes derive workspace access from membership and guests are read-only.
- Socket.IO handshakes validate the session cookie, CSRF token, Origin, workspace membership, and event rate. Revoked members are removed from rooms.
- Uploads are memory-limited, type/signature checked, private, quota-limited, and downloaded with `nosniff`, `no-store`, and attachment disposition.
- Zod validates request bodies; errors return safe messages without stack traces. Helmet and strict CORS are enabled.

Before public deployment, add external penetration testing, dependency scanning in CI, centralized rate limiting, Redis Socket.IO adapters, encrypted backups, and malware scanning for uploaded files.
