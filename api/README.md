# EchoSystem API

Express backend using Better Auth, MongoDB, and Mongoose.

For Docker startup, Dev Container setup, and general troubleshooting,
see the [root README](../README.md).

## Environment configuration

Before starting Compose for the first time, copy the environment example
from the repository root. Skip this command if `api/.env` already exists:

```powershell
Copy-Item api/.env.example api/.env
```

Generate an authentication secret using Docker:

```powershell
docker run --rm node:24-trixie-slim node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Set `BETTER_AUTH_SECRET` in `api/.env` to the generated value.

| Variable | Purpose / local value |
|---|---|
| `BETTER_AUTH_SECRET` | Private, randomly generated authentication secret |
| `BETTER_AUTH_URL` | `http://localhost:5000` |
| `SMTP_HOST` | `mailpit` |
| `SMTP_PORT` | `1025` |
| `MAIL_FROM` | `EchoSystem <noreply@echosystem.test>` |
| `GOOGLE_CLIENT_ID` | Optional Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Optional Google OAuth client secret |

Compose supplies `PORT`, `WEB_ORIGIN`, and `MONGODB_URI`.

Leave both Google variables blank unless Google login is configured.
Google login is enabled only when both values are present.

Never commit `.env`, real credentials, session cookies, or authentication
tokens. Commit only placeholder configuration in `.env.example`.

After editing `.env`, reload the API environment from the host terminal:

```powershell
docker compose up -d --no-deps --force-recreate api
```

## Authentication

Better Auth manages authentication under `/api/auth`.
EchoSystem profiles remain separate from authentication records.

### Email and password

1. Register with a name, email, and password.
2. Open the verification email in [Mailpit](http://localhost:8025).
3. Follow the link to verify the email address.
4. Sign in after verification.

Verification emails are sent at signup, not automatically on login.
Users can request another verification email if needed.

Verification links expire after one hour. Verifying an email does not
automatically sign the user in.

### Password reset

Users request a reset email and follow its link to choose a new password.

Reset links expire after one hour and cannot be reused after a successful
reset. Resetting a password revokes existing sessions.

The backend flow is implemented; frontend reset screens are separate work.

### Google login

In Google Cloud, create a Web application OAuth client and register:

```text
http://localhost:5000/api/auth/callback/google
```

Configure the consent screen and add test users when applicable.
Store the client ID and secret in `api/.env`, then recreate the API
container to load them.

Google sign-in uses the same local authentication system as email/password.
Account linking is a separate operation; clients should not merge users
based solely on matching email addresses.

### Sessions and profiles

Profiles are created automatically when users register through
email/password or first sign in with Google.

The initial username is derived from the email prefix, normalized to
lowercase letters, numbers, and underscores. Invalid short prefixes
use a fallback, and collisions receive a random suffix.

Existing profiles and user edits are preserved on subsequent logins.
If a profile is missing, the backend attempts to create it before
issuing a new session.

Users can edit their profile through PATCH /api/profile/me.
Ownership is derived from the authenticated session.

Browser requests must include cookies:

```js
fetch("http://localhost:5000/api/profile/me", {
  credentials: "include",
});
```

Mobile authentication integration still requires separate verification.

## API endpoints

### Better Auth endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/auth/ok` | Authentication service health |
| POST | `/api/auth/sign-up/email` | Register |
| POST | `/api/auth/sign-in/email` | Sign in |
| POST | `/api/auth/sign-out` | Sign out |
| GET | `/api/auth/get-session` | Read current session |
| POST | `/api/auth/send-verification-email` | Request verification email |
| POST | `/api/auth/request-password-reset` | Request reset email |
| POST | `/api/auth/reset-password` | Set a new password |
| POST | `/api/auth/sign-in/social` | Start Google login |

Use the Better Auth client SDK for frontend integration where appropriate.
Do not log or commit returned session tokens.

### EchoSystem endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Check API and database connectivity |
| GET | `/api/me` | Read authenticated user information |
| GET | `/api/profile/me` | Read the authenticated user's profile |
| POST | `/api/profile` | Legacy profile creation; deprecated for new clients |
| PATCH | `/api/profile/me` | Update the authenticated user's profile |

### Profile updates

PATCH /api/profile/me accepts any nonempty subset of:

| Field | Rules |
|---|---|
| username | 3–30 lowercase letters, numbers, or underscores; must be unique |
| displayName | 1–80 characters after trimming |
| bio | String up to 500 characters |
| avatarUrl | HTTP/HTTPS URL without embedded credentials, up to 2048 characters |
| favoriteGenres | Up to 10 genres, each 1–50 characters after trimming; case-insensitive duplicates rejected |

Usernames are trimmed and lowercased. An empty string clears bio or
avatarUrl; an empty array clears favoriteGenres.

Example:

```json
{
  "username": "music_fan",
  "displayName": "Music Fan",
  "bio": "Discovering new albums.",
  "favoriteGenres": ["Jazz", "Latin Rock"]
}
```

Profile updates require a verified email. Unknown fields and attempts
to change internal IDs, ownership, or timestamps return HTTP 400.

A taken username returns HTTP 409. Changing a username preserves the
profile ID and existing friendship references.

POST /api/profile remains available for compatibility.
New clients should retrieve the automatically created profile and use
PATCH for changes.

| Status | Profile endpoint meaning |
|---|---|
| `200` | Profile retrieved or updated |
| `201` | Profile created through the legacy POST endpoint |
| `400` | Invalid input, unsupported fields, or attempted internal-field changes |
| `401` | Authentication required |
| `403` | Email verification required for creation or updates |
| `404` | Profile not found |
| `409` | Username taken, or profile already exists when using legacy POST |

Local Compose applies collection validators and indexes before the API starts.
See the [database guide](../database/README.md) for setup and optional demo data.

## Testing

API integration tests use Vitest as the test runner and Supertest
to send requests directly to the Express application.
With MongoDB and Mailpit running, execute in the Dev Container terminal:

```bash
cd /workspace/api
npm test
```

To rerun tests automatically while editing:

```bash
npm run test:watch
```

Tests load `test.env.example` and use the separate `echosystem_test`
database. The setup refuses a different configured MongoDB URI.

Automated coverage includes:

- Automatic profile creation and email-prefix username allocation
- Username collisions and concurrent profile creation
- Profile updates, validation, optional-field clearing, and username conflicts
- Rejection of ownership and internal-field changes
- Preservation of profile edits across logins
- Recovery of missing profiles during login
- Database health and unauthenticated access rejection
- Registration, email verification, login, and logout
- Password reset, token reuse rejection, and session revocation
- Email delivery failure handling without sensitive logs
- Friendship pair generation and self-request rejection

Mailpit lets tests inspect generated emails without sending real messages.
Tests clean up their user, profile, account, and session records.

These tests also run in GitHub Actions. Google login and production email
delivery require separate manual verification.

## Code organization

| Path | Responsibility |
|---|---|
| `server.js` | Connect databases and start the HTTP server |
| `app.js` | Configure Express and mount routes |
| `auth.js` | Configure Better Auth |
| `email.js` | Send authentication emails |
| `middleware/` | Reusable session checks |
| `routes/` | EchoSystem-specific endpoints |
| `models/` | Mongoose models |
| `tests/` | API integration tests and helpers |
| `database/validators.js` | MongoDB collection validators |
| `scripts/db-setup.js` | Create collections, apply validators, and create indexes |
| `../database/` | Database documentation and optional demo seeds |
| `services/ensure-profile.js` | Allocate usernames and create missing profiles |

The Better Auth handler must be mounted before `express.json()`.

MongoDB validators enforce database constraints. Mongoose models support
application queries and validation. Keep their definitions consistent.

## Production

See the [production deployment guide](DEPLOYMENT.md) for server access,
configuration, updates, logs, and rollback.