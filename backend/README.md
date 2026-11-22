# SecureShare: Backend

FastAPI + SQLAlchemy backend for SecureShare. Every uploaded file is fingerprinted (SHA-256), encrypted with
**DES-CBC**, tagged with **HMAC-SHA-256**, and its keys are wrapped with **RSA-2048 (OAEP)**. Passwords use
**Argon2id**. Only ciphertext reaches storage; the RSA private key never touches the database.
It implements the API in `SecureShare_Website_full_Specification.md` §9 and the shapes in `frontend/src/api/types.ts`.

## Quick start (local, no accounts needed)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate                      # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
python -m scripts.setup_local               # writes .env with random secrets + creates the RSA keys
python -m scripts.seed_demo                 # optional: demo users, encrypted files, shares, activity
uvicorn app.main:app --reload --port 8000   # API docs: http://127.0.0.1:8000/api/docs
```

Use the real backend from the frontend: set `VITE_USE_MOCK=false` in `frontend/.env` (or run
`VITE_USE_MOCK=false npm run dev`). Vite proxies `/api` to `127.0.0.1:8000`.
Demo login (after `seed_demo`): `demo@secureshare.dev` / `SecureShare2026`.

Local mode uses SQLite (`secureshare.db`) and the local disk (`storage_data/`). Both are git-ignored.

## Tests

```bash
pytest                      # 241 tests, about 45 s, no network, no external services
```

They cover the crypto (known DES test vectors, tamper detection, HMAC verified before decrypting), every endpoint,
access control, expiry/revocation, lockout, rate limits, storage backends and a check that `sql/schema.sql`
matches the models. To run the whole suite against a real PostgreSQL loaded from `schema.sql`:

```bash
createdb secureshare_test
TEST_DATABASE_URL=postgresql+psycopg://postgres:pw@localhost/secureshare_test pytest
```

This DROPS the `public` schema of that database; it refuses any database whose name does not contain `test`.

## Going live: Supabase + Render

1. **Supabase project** (region ap-south-1). SQL Editor: run `sql/schema.sql` (idempotent). It enables RLS on every
   table and adds no policies, so the browser can never read data through Supabase's Data API.
2. **Storage -> New bucket**: `encrypted-files`, *private*, no policies.
3. **Database URL**: Connect -> *Session pooler* string, rewritten as
   `postgresql+psycopg://postgres.<REF>:<URL-ENCODED-PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require`
   (a plain `postgresql://` URL is also accepted and converted). Use the pooler on port 5432, not 6543.
4. **Keys**: `python -m scripts.generate_rsa_keys --out keys --passphrase "<long passphrase>"`. Keep the private key and
   passphrase safe. **If you lose them, every stored file is unrecoverable.**
5. **Render**: the root `render.yaml` describes the service. Add `server_private.pem` / `server_public.pem` as
   *Secret Files*, and set `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `RSA_KEY_PASSPHRASE`, `CORS_ORIGINS`, `FRONTEND_URL`.
6. **Vercel**: `frontend/vercel.json` already rewrites `/api/*` to the Render URL (edit the hostname).

## Sign in with Google (Supabase Auth)

Email + password login is ours (Argon2id). **Google sign-in** is added on top through Supabase Auth; the browser still only
talks to this API. The server runs the OAuth PKCE flow: `/api/auth/google/start` sends the browser to Supabase and Google,
`/api/auth/google/callback` exchanges the returned code, creates or finds the account, and issues **our own session
token**, so password and Google users share the same sessions, lockout, audit log and rate limits.

Turn it on (the button only appears once the backend has `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY`):

1. **Google Cloud Console** -> APIs & Services -> Credentials -> *OAuth client ID* (type: Web). Authorised redirect URI:
   `https://<REF>.supabase.co/auth/v1/callback`. Copy the client ID and secret.
2. **Supabase** -> Authentication -> Providers -> *Google*: enable, paste the client ID and secret.
3. **Supabase** -> Authentication -> URL Configuration -> *Redirect URLs*: add
   `http://localhost:5173/api/auth/google/callback` and `https://<your-frontend>/api/auth/google/callback`.
4. **Backend env**: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (Project Settings -> API Keys -> *publishable*), and
   `SUPABASE_SECRET_KEY` (already needed for storage; used to delete the Supabase identity when a user deletes their account).
   `FRONTEND_URL` must be the exact origin users visit, because the callback is served on it (Vite proxy / Vercel rewrite).
5. Optional hardening: in Supabase, turn off the *Email* provider / new sign-ups. App accounts are created by this backend only.

How it is kept safe:

- **PKCE + browser-bound cookie** (signed, HttpOnly, SameSite=Lax, 10 minutes). A code obtained in someone else's browser
  cannot be completed in yours (login CSRF), and codes are single-use.
- **No automatic account merging.** If the Google e-mail already belongs to a password account, the sign-in is refused and
  the owner sees an alert. Sign-up here does not verify e-mail, so merging would let someone pre-register a victim's address.
  That user can log in with the password, or use *Forgot password*.
- Only **verified** Google e-mails are accepted. Google-only accounts have no password until the user sets one with *Forgot password*
  (their stored hash is an unusable marker, so no password can ever match it).
- The session token reaches the SPA in the URL **fragment** (never sent to a server) and is removed from the address bar at once.
- Deleting the account also deletes the Supabase identity (best effort; failures are logged, never block the deletion).

## Configuration (`backend/.env`, see `.env.example`)

| Variable | Default | Meaning |
|---|---|---|
| `ENVIRONMENT` | `development` | `production` hides `/api/docs` and refuses weak config |
| `DATABASE_URL` | local SQLite | SQLAlchemy URL; Supabase Session pooler in production |
| `AUTO_CREATE_TABLES` | `false` | create tables from the models (local SQLite only) |
| `STORAGE_BACKEND` | `local` | `local` or `supabase` |
| `JWT_SECRET` | none, **required** | at least 32 characters |
| `RSA_PRIVATE_KEY_PATH`, `RSA_KEY_PASSPHRASE`, `RSA_KEY_ID` | `keys/server_private.pem`, none, `kek-2026-01` | key-encryption key |
| `CIPHER_SUITE` | `DES-CBC-HMAC-SHA256` | or `AES-256-GCM` for new uploads; old files keep decrypting |
| `MAX_UPLOAD_MB` / `STORAGE_QUOTA_MB` | `25` / `500` | per file / per user |
| `MAX_FAILED_LOGINS` / `LOCKOUT_MINUTES` | `5` / `15` | account lockout |
| `TRUST_PROXY_HEADERS` | `false` | use `X-Forwarded-For` for the client IP (only behind your own proxy) |
| `SUPABASE_PUBLISHABLE_KEY` | empty | enables "Continue with Google" (needs `SUPABASE_URL` too) |
| `EMAIL_BACKEND` | `console` | `resend` (with `RESEND_API_KEY`) sends real password-reset e-mails |

## How a file travels

```
upload   file -> SHA-256 fingerprint -> random DES key (8 B) + HMAC key (32 B) + IV (8 B)
              -> DES-CBC encrypt -> HMAC-SHA-256(IV || ciphertext) -> RSA-OAEP wraps both keys
              -> ciphertext to Supabase Storage / disk, metadata + wrapped key + tag to Postgres
download permission check -> RSA unwraps keys -> verify HMAC FIRST -> DES-CBC decrypt -> compare SHA-256 -> send
```

A mismatch anywhere returns `422`, writes `INTEGRITY_FAILURE` to the audit log and notifies the owner.
Deleting a file is a **crypto-shred**: the wrapped key is destroyed, so the ciphertext can never be decrypted even if
removing the storage object fails.

## Scripts (`python -m scripts.<name>`)

| Script | Purpose |
|---|---|
| `setup_local` | first-run `.env` + RSA keys |
| `generate_rsa_keys` | new key pair (refuses to overwrite without `--force`) |
| `seed_demo [--reset]` | demo data, created through the real API |
| `tamper_demo <file-id>` | flip one bit of a stored ciphertext; the next download fails the integrity check |
| `benchmark` | DES vs AES-256-GCM timings for the report |

## Design notes and deviations from the specification

- **DES implementation.** Single DES is computed with `cryptography`'s TripleDES using the 8-byte key repeated three
  times, which is mathematically identical to DES (verified against the standard DES test vectors in `tests/test_crypto.py`).
  It runs about 3x slower than a native DES would (about 34 MB/s vs about 865 MB/s for AES-GCM here). pycryptodome was
  not used: its native DES module was blocked by Windows Application Control on the development machine.
- **Auth is hybrid, by choice.** The specification kept Supabase Auth out so that passwords are hashed with Argon2id. That
  still holds for password accounts. Supabase Auth is used only for the optional Google identity; Supabase tokens are never
  accepted by this API, and Supabase never sees your users' passwords or file data.
- **Schema additions:** `users.prev_login_at` and `users.prev_login_ip` (the sign-in *before* the current one, shown as
  "Last login"), and `users.supabase_user_id` (links a Google account to its Supabase identity). The Supabase-role statements are wrapped so the script also runs on plain Postgres.
- **Sessions.** Tokens carry a stamp of `password_changed_at`, so changing or resetting a password signs out every other
  session immediately (the spec compared `iat`, which has a one-second blind spot).
- **Recipient "remove from my list"** deletes the share row (audit log keeps `SHARE_REMOVED_BY_RECIPIENT`); the owner can share again.
- **`PASSWORD_RESET`** audit event added for the optional reset flow.
- **Rate limits** are in-memory per process (login 10/min, register 5/min, reset 5-10 per 15 min, uploads 30/h per user,
  change-password/delete-account 10/min per user). The contact form limit (5/h per IP) is counted in the database.
- **Not built:** the optional admin area (§7.12). The `users.role` column is in place for it.

## Known limits

- Server-side encryption, not end-to-end: the server decrypts files for authorised downloads.
- Verified: all 241 tests (SQLite + local disk); the full web UI driven end-to-end against this API, including the whole
  Google round trip in a real browser against a fake Supabase Auth that enforces PKCE like the real one; and, on a real
  Supabase project, `python -m scripts.check_supabase` plus a live API smoke test (Postgres schema and row level security,
  private bucket, upload, download, share, revoke, tamper detection, crypto-shred, account deletion).
  **Not yet verified against live services:** Supabase Auth / Google (request shapes were taken from the installed SDK's
  source), Resend e-mail and the Render deployment. Run `check_supabase` after configuring Google, then try the button.
- A 25 MB upload is read into memory (encryption is not streamed); fine for this project's limits.

## Troubleshooting

- *`no such column: users.supabase_user_id` on a local SQLite database created before Google sign-in was added*:
  `create_all` never alters existing tables. Delete `secureshare.db` and `storage_data/` (development data only), then start
  the API again. On Supabase, re-run `sql/schema.sql`: it adds the column idempotently.
- *The "Continue with Google" button does not appear*: `GET /api/auth/providers` must return `{"google": true}`, which needs both
  `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
- *Google sign-in ends on the login page with "did not complete"*: the callback URL is missing from Supabase's Redirect URLs,
  or `FRONTEND_URL` is not the origin you are browsing (the flow cookie is not sent across origins).

- *"DLL load failed ... Application Control policy has blocked this file"* (Windows): the policy blocks some compiled
  Python packages by reputation. This project avoids the known offenders (SQLAlchemy is pinned below 2.1, no pycryptodome).
  If another package is blocked, install a different version of it.
- *Startup says `RSA private key not found`*: run `python -m scripts.setup_local` (development) or mount the key (production).
- *Startup fails with `Could not load the RSA private key`*: `RSA_KEY_PASSPHRASE` does not match the passphrase the key file was created with.
