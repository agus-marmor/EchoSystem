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

### Sessions and profile setup

Protected endpoints verify the session on the backend.

After authentication, users create a profile by choosing a unique username
and display name. The backend derives the authentication user ID from the
session, rather than trusting an ID submitted by the client.

Browser requests to the API must include cookies, for example:

```js
fetch("http://localhost:5000/api/me", {
  credentials: "include",
});
```

Mobile authentication integration has not yet been verified.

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
| POST | `/api/profile` | Create the authenticated user's profile |

Profile creation accepts:

```json
{
  "username": "music_fan",
  "displayName": "Music Fan"
}
```

Usernames are trimmed and converted to lowercase. They must contain
3–30 lowercase letters, numbers, or underscores. Display names are
trimmed and must contain 1–80 characters.

| Status | Profile endpoint meaning |
|---|---|
| `200` | Profile retrieved |
| `201` | Profile created |
| `400` | Invalid input |
| `401` | Authentication required |
| `403` | Email verification required for creation |
| `404` | Current user has no profile |
| `409` | Username taken or user already has a profile |

Apply the profile schema and indexes before using these endpoints.
See the [database guide](../database/README.md) for schema and seed commands.

## Testing

With MongoDB and Mailpit running, execute in the Dev Container terminal:

```bash
cd /workspace/api
npm test
```

Tests load `test.env.example` and use the separate `echosystem_test`
database. The setup refuses a different configured MongoDB URI.

Automated coverage includes:

- Database health and unauthenticated access rejection
- Registration and email verification
- Login and logout
- Profile creation, retrieval, and duplicate prevention
- Session identity overriding a submitted profile user ID
- Password reset and rejection of the old password
- Reset token reuse rejection
- Session revocation after password reset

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
| `../database/` | MongoDB validators, indexes, and seed scripts |

The Better Auth handler must be mounted before `express.json()`.

MongoDB validators enforce database constraints. Mongoose models support
application queries and validation. Keep their definitions consistent.

## Production configuration

The current email transport targets local Mailpit. Before deployment:

- Configure a real email provider, SMTP authentication, and appropriate TLS.
- Configure and verify the sender address/domain.
- Store production secrets in Azure configuration.
- Set the deployed backend URL and allowed frontend origin.
- Register the deployed Google callback URL.
- Verify session cookies work across the Vercel frontend and Azure backend.
- Complete Expo redirect, session storage, and authentication testing.
- Test real verification and reset email delivery.

Mailpit is a development inbox and does not deliver production emails.