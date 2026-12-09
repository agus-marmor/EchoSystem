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
When enabled, the mobile app can pair with the website using a ten-minute device code. The web app's `NEXT_PUBLIC_API_URL` and the mobile app's `EXPO_PUBLIC_API_URL` must point to the same API. Set `WEB_ORIGIN` to the website where Google sign-in is configured. Run `npm run db:setup` after updating the API to create the device-code indexes.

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

## API reference

With the local API running, open [Swagger UI](http://localhost:5000/docs/)
to browse and try music search, reviews, likes, comments, and friendships,
user search, and public profile retrieval.

The [OpenAPI spec](./openapi.yaml) is the reference for those endpoints.
For operations that require a session, sign in through the local frontend
in the same browser and use `localhost` for both the frontend and the docs.

Run `npm run lint:openapi` from `api/` to validate spec changes.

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
| POST | `/api/me/account-deletion/request` | Email an account deletion confirmation |
| POST | `/api/me/account-deletion/confirm` | Confirm deletion and revoke sessions |
| GET | `/api/profile/me` | Read the authenticated user's profile |
| POST | `/api/profile` | Legacy profile creation; deprecated for new clients |
| PATCH | `/api/profile/me` | Update the authenticated user's profile |
| GET | `/api/profile/search` | Search profiles by username or display name with relevance ranking (authentication required) |
| GET | `/api/public-profiles/:id` | Retrieve a public profile by its MongoDB profile ID |
| GET	| `/api/music/search` |	Search Deezer tracks with pagination
| POST | `/api/reviews` | Create a review for a Deezer track (authentication required) |
| GET | `/api/reviews` | List reviews by song, profile, or Deezer track |
| GET | `/api/feed` | List community reviews with public authors and song metadata |
| GET | `/api/reviews/:reviewId` | Retrieve a review with public author information |
| PATCH | `/api/reviews/:reviewId` | Update an owned review |
| DELETE | `/api/reviews/:reviewId` | Delete an owned review and its likes and comments |
| GET | `/api/reviews/:reviewId/likes` | Read the like count and the caller’s like status |
| PUT | `/api/reviews/:reviewId/like` | Like a review as the authenticated profile |
| DELETE | `/api/reviews/:reviewId/like` | Remove the authenticated profile’s like |
| GET | `/api/reviews/:reviewId/comments` | List comments on a review |
| POST | `/api/reviews/:reviewId/comments` | Create a comment as the authenticated profile |
| PATCH | `/api/reviews/:reviewId/comments/:commentId` | Edit your comment |
| DELETE | `/api/reviews/:reviewId/comments/:commentId` | Delete your comment |
| POST | `/api/friendships` | Send or retry a friend request |
| GET | `/api/friendships` | List friends and friend requests |
| PATCH | `/api/friendships/:friendshipId` | Accept or reject a pending friend request |
| DELETE | `/api/friendships/:friendshipId` | Cancel a pending request or remove an accepted friendship |

### Account deletion

Both endpoints require a verified email and a session created less than 15
minutes ago. The same flow applies to email/password and Google accounts.

The request endpoint sends a link to `/confirm-account-deletion#token=…` on
the web origin. The frontend should read and clear the fragment, then submit
`{ "token": "...", "confirm": true }` only after the user confirms. The
confirmation endpoint returns `204` after cleanup commits and expires the
session cookie. The frontend should clear its cached session at that point.
Reviews remain visible with `author: null` and can be labeled `[deleted-profile]`.

Tokens expire after 15 minutes. Users can request another email after one
minute. A transaction rollback leaves the existing token usable until expiry.

Set `ENABLE_ACCOUNT_DELETION=true` only after applying `npm run db:setup` to the
target database and deploying the confirmation page. The setup step replaces
the old review uniqueness index so multiple anonymous reviews can coexist.

### Music search (Deezer)

#### Genre discovery and Surprise Me

`GET /api/music/discover?genre=rock&page=1` searches MusicBrainz recording tags,
then matches readable Deezer tracks by exact ISRC. Each page checks ten candidate
recordings, so its `tracks` array can be empty while `hasMore` is true.
`recordingTotal` counts MusicBrainz candidates before matching.

Supported genres are indie, rock, pop, electronic, hip hop, rnb, jazz, metal,
latin, classical, and folk. Pages range from 1 to 100.

`GET /api/music/surprise?genre=rock` samples up to three discovery pages from
the first five candidate pages and randomly picks a track with no reviews.
HTTP 404 means that sample has no eligible tracks.

Discovery results are cached for one hour per API process. Concurrent identical
requests share provider work. MusicBrainz requests share a limiter allowing
one request every 1.1 seconds. Deployments with multiple API processes need a
shared limiter to respect the per-IP limit.

Discovery does not save songs. When a new song is saved for a review, optional
recording genres are looked up using its ISRC. Unmatched, ambiguous, or unavailable
metadata leaves the genre fields absent and allows review creation to proceed.
Existing songs can be enriched with `npm run db:backfill-genres`.

Provider failures return 502, temporary unavailability returns 503, and timeouts
return 504. A 503 includes `Retry-After: 5`.

`GET /api/music/search` searches Deezer tracks and returns normalized results.
The route validates query parameters before calling the Deezer service.

**Query parameters:**

| Parameter | Required | Default | Rules |
|---|---|---|---|
| `q` | Yes | — | Nonblank search text, up to 100 characters after trimming; repeated whitespace is normalized |
| `page` | No | `1` | Positive integer from 1 to 1000 |
| `limit` | No | `10` | Positive integer from 1 to 25 |

**Example request:**

```http
GET /api/music/search?q=Bad%20Bunny&page=2&limit=10
```

**Example response shape:**

```json
{
  "provider": "deezer",
  "query": "Bad Bunny",
  "page": 2,
  "pageSize": 10,
  "total": 21,
  "hasMore": true,
  "tracks": [
    {
      "provider": "deezer",
      "trackId": "12345",
      "title": "Example",
      "artist": "Artist",
      "album": "Album",
      "artworkUrl": "https://example.com/a.jpg",
      "durationMs": 210000,
      "explicit": true
    }
  ]
}
```

**Returned track fields:** `provider`, `trackId` (string), `title`,
`artist` (name), `album` (title), `artworkUrl`, `durationMs`, and `explicit`.
The endpoint returns an empty `tracks` array when no matches are found.

**Service behavior:**

- Uses Deezer's `index` offset to implement page-based pagination.
- Caches successful results in memory for **5 minutes**, with up to **200 entries** per service instance.
- Deduplicates identical concurrent searches, sharing one upstream request.
- Rate-limits outbound Deezer calls to **50 requests per 5-second window per backend process**; excess calls wait for capacity.
- Applies a **4-second request timeout** and normalizes upstream failures.
- Does not permanently store Deezer tracks in MongoDB.

**Error responses:**

| HTTP status | Error code | When |
|---|---|---|
| `400` | `INVALID_SEARCH` | Invalid search text, page, or limit |
| `502` | `DEEZER_UNAVAILABLE` | Could not contact Deezer |
| `502` | `DEEZER_UPSTREAM_ERROR` | Deezer returned an upstream error |
| `502` | `DEEZER_BAD_RESPONSE` | Invalid Deezer response |
| `503` | `DEEZER_RATE_LIMITED` | Deezer reports a quota/rate-limit error; includes `Retry-After: 5` |
| `504` | `DEEZER_TIMEOUT` | Deezer request timed out |
| `500` | `INTERNAL_ERROR` | Unexpected server error |


### Create a song review

`POST /api/reviews` allows authenticated users to submit a review
for a Deezer track.

The endpoint validates the request, associates the review with the
authenticated user's profile, and verifies song metadata through
Deezer when the song is not already stored in MongoDB.

**Example request:**

```json
{
  "provider": "deezer",
  "trackId": "123456789",
  "rating": 4.5,
  "text": "Great song!"
}
```

**Validation rules:**

- `provider`: Currently only `deezer` is supported.
- `trackId`: Positive numeric string.
- `rating`: Between 1 and 5 in quarter-star increments.
- `text`: Required, 1–5000 characters after trimming.
- Unexpected request fields are rejected.

**Database behavior:**

- Songs are uniquely identified by provider and providerTrackId.
- Each user profile can review a particular song only once.
- Existing songs are reused instead of creating duplicates.
- Creating a new song and its first review uses a MongoDB
  transaction so both operations succeed or both are rolled back.
- If review creation fails for an existing song, the existing
  song and its previous reviews remain unchanged.
- Concurrent song creation is handled using a unique database
  index and bounded retry logic.

**Response codes:**

| Status | Meaning |
|---|---|
| 201 | Review created successfully |
| 400 | Invalid request data |
| 401 | Authentication required |
| 404 | User profile not found |
| 409 | User has already reviewed this song |
| 502/503/504 | Deezer or upstream service failure |
| 500 | Unexpected server error |

The endpoint uses the authenticated session to determine review
ownership. Clients cannot submit their own profileId or songId.

### Read reviews

Review retrieval and listings are public.

GET /api/reviews/:reviewId returns:

- `review`: review fields, timestamps, and an `author` object.
- Author fields: `_id`, `username`, `displayName`, and optional `avatarUrl`.
- `author` is null when the associated profile no longer exists.
- Authentication records and profile userId are not included.

GET /api/reviews requires exactly one filter:

- `songId`: internal MongoDB song ID.
- `profileId`: internal MongoDB profile ID.

Optional pagination:

- `page`: integer from 1–1000; default 1.
- `limit`: integer from 1–25; default 10.

Provide exactly one filter: `songId`, `profileId`, or `provider=deezer` together with `trackId`. If the Deezer track
has no saved song record, the API returns HTTP 200 with an empty review page. This lookup does not create a song
record.

Examples:

GET /api/reviews?songId=000000000000000000000101&page=1&limit=10
GET /api/reviews?profileId=000000000000000000000102
GET /api/reviews?provider=deezer&trackId=123456789

### Read the community feed

`GET /api/feed?page=1&limit=20` is public. Reviews are ordered by
`createdAt` descending, with `_id` descending to break ties.
Page defaults to 1 and supports values 1–1,000. Limit defaults to 20
and supports values 1–25.

The response includes `reviews`, `page`, `pageSize`, `total`, and
`hasMore`. Each review includes its public `author` and `song` metadata.
An unavailable author or song is represented by `null`. Run
`npm run db:setup` to create the `community_feed_newest` index.

### Update a review

PATCH /api/reviews/:reviewId requires authentication and ownership.

Accepts a nonempty subset of:

- `rating`: 1–5 in quarter-star increments.
- `text`: 1–5000 characters after trimming.

Omitted fields remain unchanged. Unknown fields and changes to IDs,
ownership, song references, or timestamps are rejected.

Success returns HTTP 200 with `{ "review": ... }`.

### Delete a review

DELETE /api/reviews/:reviewId requires authentication and ownership.

Deletes the review, its likes, and its comments in one MongoDB transaction.
The song, author profiles, and unrelated records remain unchanged.
If any deletion fails, all transaction changes roll back.

Success returns HTTP 204 with no response body.

### Review management errors

- HTTP 400: malformed IDs, invalid query parameters, or invalid updates.
- HTTP 401: authentication required for writes.
- HTTP 403: the authenticated user does not own the review.
- HTTP 404: review not found, or the authenticated writer has no profile.
- HTTP 500: unexpected server failure.

Reading a review with a missing author still returns HTTP 200.

### Review likes

All three endpoints return HTTP 200 with the same response shape:

```json
{ "count": 3, "likedByMe": true }
```
### Review comments

GET is public and returns `comments`, `page`, `pageSize`, `total`, and
`hasMore`. Results sort by `createdAt` ascending, then `_id` ascending.
`page` defaults to 1 and accepts 1–1000. `limit` defaults to 10 and accepts
1–25. Author details are limited to `_id`, `username`, `displayName`, and
optional `avatarUrl`. A missing profile is represented as `author: null`.

POST and PATCH accept `{ "text": "My comment" }`. Text must contain
1–2000 characters after trimming. POST returns HTTP 201 and PATCH
returns HTTP 200, both with a `comment` object. DELETE returns HTTP 204.

Writes require authentication. Only the comment author can edit or delete
it. A comment must belong to the review in the URL. Invalid IDs, payloads,
or pagination return 400. Unauthenticated writes return 401, edits and
deletes by non-owners return 403, and missing resources return 404.

Comment creation and review deletion coordinate through MongoDB
transactions to prevent orphan comments.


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

### User search

`GET /api/profile/search?q=music` allows authenticated users
to find other profiles by username or display name.

**Query parameters:**

| Parameter | Required | Rules |
|---|---|---|
| `q` | Yes | Search text containing 2–50 characters after trimming |

**Search behavior:**

- Supports partial username and display name matching.
- Matching is case-insensitive.
- Leading and trailing whitespace is removed.
- Regular expression metacharacters are treated as literal text.
- Returns up to 25 profiles after relevance sorting.
- Returns an empty profiles array when no matches are found.

**Relevance ranking:**

Results are ranked in the following order:

1. Exact username match.
2. Username prefix match.
3. Exact display name match.
4. Display name prefix match.
5. Username substring match.
6. Display name substring match.

Profiles with equal relevance are sorted by username ascending,
then by profile ID ascending.

**Example request:**

```http
GET /api/profile/search?q=music
```

**Example response:**

```json
{
  "profiles": [
    {
      "_id": "507f1f77bcf86cd799439011",
      "username": "music",
      "displayName": "Music Fan",
      "avatarUrl": "https://example.com/avatar.png"
    },
    {
      "_id": "507f1f77bcf86cd799439012",
      "username": "music_lover",
      "displayName": "Alice Smith"
    }
  ]
}
```

Only `_id`, `username`, `displayName`, and optional `avatarUrl`
are returned. Private account information and internal relevance
scores are excluded.

**Response codes:**

| Status | Meaning |
|---|---|
| 200 | Search completed successfully |
| 400 | Missing or invalid search query |
| 401 | Authentication required |
| 500 | Unexpected server error |

### Public profile retrieval

`GET /api/public-profiles/:id` retrieves a specific user's
public profile without requiring authentication.

The endpoint uses the MongoDB profile `_id`, not the authentication
`userId` or username.

**Example request:**

```http
GET /api/public-profiles/507f1f77bcf86cd799439011
```

**Example response:**

```json
{
  "profile": {
    "_id": "507f1f77bcf86cd799439011",
    "username": "music",
    "displayName": "Music Fan",
    "bio": "Discovering new albums.",
    "avatarUrl": "https://example.com/avatar.png",
    "favoriteGenres": ["Jazz", "Rock"]
  }
}
```

**Endpoint behavior:**

- Returns only explicitly allowed public profile fields.
- Optional fields may be absent when not configured.
- Excludes userId, authentication records, timestamps,
  and internal fields.
- Reflects profile updates in subsequent requests.
- Preserves existing profile URLs when a username changes.

Clients can use the profile ID returned by user search,
friendships, or review author information to retrieve the
complete public profile.

Reviews authored by the profile can be retrieved separately
through `GET /api/reviews?profileId=<profile ID>`.

**Response codes:**

| Status | Meaning |
|---|---|
| 200 | Public profile retrieved successfully |
| 400 | Invalid MongoDB profile ID |
| 404 | Profile not found |
| 500 | Unexpected server error |

### Friendships

All friendship endpoints require authentication. The acting profile
is resolved from the authenticated session. Clients cannot specify
their own requester ID.

#### Send a friend request

`POST /api/friendships` creates a pending friend request to an
existing profile.

**Example request:**

```json
{
  "recipientId": "507f1f77bcf86cd799439011"
}
```

**Validation and relationship rules:**

- `recipientId` must be a valid ObjectId referencing an existing profile.
- Self-requests and unexpected request fields are rejected.
- Duplicate pending or accepted relationships in either direction
  return HTTP 409.
- Rejected relationships can be retried in either direction.
- Retrying replaces the rejected relationship with a new pending
  request and a new friendship ID.
- Rejection does not automatically resend a request. A participant
  must explicitly submit another POST request.

Success returns HTTP 201 with `{ "friendship": ... }`.

#### List friendships and friend requests

`GET /api/friendships` returns relationships involving the
authenticated profile.

**Query parameters:**

| Parameter | Required | Default | Rules |
|---|---|---|---|
| `status` | No | `accepted` | `pending`, `accepted`, or `rejected` |
| `direction` | For pending requests only | — | `incoming` or `outgoing`; must be omitted for other statuses |
| `page` | No | `1` | Positive integer from 1 to 1000 |
| `limit` | No | `10` | Positive integer from 1 to 25 |

**Example requests:**

```http
GET /api/friendships
GET /api/friendships?status=pending&direction=incoming
GET /api/friendships?status=pending&direction=outgoing
GET /api/friendships?status=rejected
GET /api/friendships?status=accepted&page=1&limit=10
```

Results are ordered by `updatedAt` descending, with `_id` descending
to break ties.

**Example response shape:**

```json
{
  "friendships": [],
  "page": 1,
  "pageSize": 10,
  "total": 0,
  "hasMore": false
}
```

Each friendship includes its ID, requester and recipient IDs,
status, timestamps, and public requester and recipient details.

Public profile fields are limited to `_id`, `username`,
`displayName`, and optional `avatarUrl`. Missing profiles are
represented as `null`.

Authentication records and internal canonical pair fields are
not included.

#### Accept or reject a friend request

`PATCH /api/friendships/:friendshipId` allows the recipient
to accept or reject a pending request.

**Example request:**

```json
{
  "status": "accepted"
}
```

The status must be either `accepted` or `rejected`.
Only the recipient can respond to a pending request.
Accepted and rejected relationships cannot be updated
through this endpoint.

Success returns HTTP 200 with `{ "friendship": ... }`.

#### Cancel a request or remove a friendship

`DELETE /api/friendships/:friendshipId` requires authentication
and participation in the relationship.

- Only the requester can cancel a pending request.
- Either participant can remove an accepted friendship.
- Rejected relationships cannot be deleted through this endpoint.
  Submit a new POST request to retry a rejected relationship.

Success returns HTTP 204 with no response body.

#### Database behavior and concurrency

- Each relationship is identified by a canonical pair of sorted
  profile IDs (`pairLow` and `pairHigh`).
- A unique compound index prevents duplicate relationships
  regardless of request direction.
- Replacing a rejected relationship uses a MongoDB transaction
  so deletion of the old request and creation of the new request
  succeed or roll back together.
- Conditional atomic updates and deletions enforce participant
  permissions and relationship status requirements.
- Concurrent requests cannot create duplicate relationships
  or successfully perform conflicting pending-state transitions.
- Public participant profiles are retrieved in a single batch
  query to avoid unnecessary database requests.

**Response codes:**

| Status | Meaning |
|---|---|
| 200 | Relationships retrieved or updated successfully |
| 201 | Friend request created successfully |
| 204 | Relationship deleted successfully |
| 400 | Invalid ID, payload, query parameters, or self-request |
| 401 | Authentication required |
| 403 | Participant does not have permission to perform the action |
| 404 | Profile or accessible friendship not found |
| 409 | Duplicate relationship, invalid state transition, rejected relationship deletion, or concurrent modification |
| 500 | Unexpected server error |

Unrelated profiles receive HTTP 404 when attempting to modify
a relationship to avoid exposing private relationship information.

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
- Friendship request creation, acceptance, rejection, cancellation, and removal
- Friendship authorization and participant permissions
- Duplicate and opposite-direction request prevention
- Automatic retry of rejected friend requests
- Friendship pagination and public profile information
- Concurrent friendship creation, retries, updates, and deletions
- Deezer song mapping and pagination, empty results, cache hits and expiration, concurrent-request deduplication, rate limiting, quota/upstream errors, and timeout/network failures

Tests are grouped by feature using Vitest `describe` blocks:

- `health.test.js`: database health checks.
- `auth.test.js`: verification, sessions, password reset, and profile recovery.
- `profile.route.test.js`: profile retrieval, updates, validation, and ownership.
- `helpers/auth.js`: shared registration, verification, login, and cleanup helpers.

Each extracted test creates its own account and cleans up its records.



**Deezer music service tests:** Run the focused Vitest suite from `api/`:

```bash
`npm run test:music`
```

Run the Express music route HTTP tests:

```bash
npm run test:music:route
```

The music search feature includes two types of automated tests:

- **Service unit tests (`music.test.js`):** Verify track normalization, pagination, caching, request deduplication, rate limiting, timeouts, and upstream error handling.
- **HTTP route tests (`music.route.test.js`):** Verify successful responses, query validation, pagination parameters, HTTP error status codes, and error handling.

Both test suites use mocked Deezer responses and do not require a live Deezer connection. The Deezer service and Express route are tested separately.

A live API request is recommended to verify the complete integration with Deezer.

Mailpit lets tests inspect generated emails without sending real messages.
Tests clean up their user, profile, account, and session records.

These tests also run in GitHub Actions. Google login and production email
delivery require separate manual verification.


### Review endpoint tests

The review endpoint uses Vitest, Supertest, and a dedicated
MongoDB test database to verify request handling and database
transactions.

Run the review endpoint tests from `api/`:

```bash
npm run test:reviews:route
```

The tests cover:

- Creating a new Song and its first Review.
- Rolling back Song creation when the first Review fails.
- Adding a Review to an existing Song.
- Preserving an existing Song and its reviews after a failed
  Review submission.
- Rejecting duplicate reviews from the same user.
- Rejecting invalid review requests.
- Handling Deezer metadata retrieval failures.
- Handling concurrent reviews without duplicating Songs.

Authentication and Deezer responses are mocked. MongoDB is real
so transaction rollback and database constraints can be verified.

Tests use the separate `echosystem_test` database. Test data is
cleared automatically and must not contain important records.

Run the complete API test suite:

```bash
npm test
```

### Friendship endpoint tests

The friendship endpoints use Vitest, Supertest, and a dedicated
MongoDB test database to verify request handling, authorization,
database transactions, and concurrent operations.

Run the friendship endpoint tests from `api/`:

```bash
npm run test:friendships:route
```

The tests cover:

- Authentication and profile resolution.
- Creating pending friend requests.
- Rejecting invalid requests and self-requests.
- Preventing duplicate and opposite-direction relationships.
- Enforcing acceptance, rejection, cancellation, and removal permissions.
- Preventing unrelated profiles from modifying relationships.
- Automatically retrying rejected requests in either direction.
- Rejecting operations using outdated friendship IDs after retry.
- Returning paginated results with public profile information.
- Handling concurrent creation and retry requests without duplicates.
- Handling concurrent acceptance, rejection, and cancellation.

Authentication is mocked. MongoDB is real so transactions,
unique indexes, and atomic conditional operations can be verified.

Tests use the separate `echosystem_test` database.
Test records are cleaned up automatically.

### Public profile and user search endpoint tests

The public profile and user search endpoints use Vitest,
Supertest, and a dedicated MongoDB test database.

Run the public profile retrieval tests from `api/`:

```bash
npm run test:public-profiles:route
```

The public profile tests cover:

- Retrieving profiles without authentication.
- Returning only explicitly allowed public fields.
- Retrieving profiles without optional fields.
- Rejecting malformed MongoDB profile IDs.
- Returning 404 for valid but nonexistent profile IDs.
- Reflecting authenticated profile edits and username changes.
- Preserving public profile IDs after updates.

Run the user search tests:

```bash
npm run test:profile-search:route
```

The user search tests cover:

- Authentication requirements.
- Missing, short, long, blank, and repeated search queries.
- Partial username and display name matching.
- Case-insensitive matching and whitespace normalization.
- Returning only allowed search fields.
- Returning an empty array when no profiles match.
- Escaping regular expression metacharacters.
- Ranking all six match types by relevance.
- Alphabetical tie-breaking for equal relevance scores.
- Applying the 25-result limit after relevance sorting.

The tests use real MongoDB operations and existing authentication
helpers. Temporary test records are cleaned up automatically.

All tests use the isolated `echosystem_test` database.

Run the complete API test suite:

```bash
npm test
```

## Code organization

| Path | Responsibility |
|---|---|
| `server.js` | Connect databases and start the HTTP server |
| `app.js` | Configure Express and mount routes |
| `auth.js` | Configure Better Auth |
| `email.js` | Send authentication emails |
| `middleware/` | Reusable session checks |
| `routes/` | EchoSystem-specific endpoints |
| `routes/music.js` | Validate music search requests and return normalized results or errors |
| `models/` | Mongoose models |
| `tests/` | API integration tests and helpers |
| `database/validators.js` | MongoDB collection validators |
| `scripts/db-setup.js` | Create collections, apply validators, and create indexes |
| `../database/` | Database documentation and optional demo seeds |
| `services/ensure-profile.js` | Allocate usernames and create missing profiles |
| `services/deezer.js` | Deezer API integration, data mapping, caching, request deduplication, rate limiting, and errors |
| `tests/unit/music.test.js` | Mock-based Deezer service unit tests |
| `tests/integration/reviews.route.test.js` | Integration tests for review creation, transaction rollback, and concurrency |
| `routes/friendships.js` | Friendship endpoints, participant authorization, and relationship state transitions |
| `tests/integration/friendships.route.test.js` | Integration tests for friendships, automatic retries, permissions, and concurrency |
| `routes/profile.js` | Authenticated profile settings and relevance-ranked user search |
| `routes/public-profiles.js` | Public profile retrieval by MongoDB profile ID |
| `tests/integration/profile-search.route.test.js` | Integration tests for user search, validation, privacy, relevance ranking, and result limits |
| `tests/integration/public-profiles.route.test.js` | Integration tests for public profile retrieval, validation, privacy, and profile updates |

The Better Auth handler must be mounted before `express.json()`.

MongoDB validators enforce database constraints. Mongoose models support
application queries and validation. Keep their definitions consistent.

## Production

See the [production deployment guide](DEPLOYMENT.md) for server access,
configuration, updates, logs, and rollback.
