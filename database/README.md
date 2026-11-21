# EchoSystem Database

MongoDB runs through Docker Compose. Each dev has a separate local
database, persisted in the `mongo_data` volume.

## Collections

### profiles
Stores usernames, display names, bios, avatar URLs, favorite genres,
timestamps, and a reference to the authentication user.

Unique indexes:
- `username`: one profile per username
- `userId`: one profile per authentication user

Authentication is managed by Better Auth. Real profiles reference
authentication user IDs; demo userId values are placeholder ObjectIds.

### friendships
Stores friend requests and accepted or rejected relationships.

- `requesterId` and `recipientId` reference `profiles._id`.
- `pairLow` and `pairHigh` store those IDs in ascending order.
- A unique pair index prevents duplicate relationships in either direction.
- Validation prevents self-requests and mismatched pair fields.

MongoDB does not automatically enforce that referenced profiles exist.

## Songs

The songs collection stores provider metadata for tracks referenced
by reviews. Search results alone do not create permanent song records.

The Mongoose model is api/models/song.js. MongoDB validation is defined
in api/database/validators.js and applied through npm run db:setup.

Songs include provider IDs, title, optional ISRC and version, artist,
release, duration, explicit flag, external URL, and metadata timestamps.
The release object represents an album, EP, or single.

Optional genre fields are `genres`, `genreSource` (musicbrainz),
`musicBrainzRecordingId`, and `genresFetchedAt`. Genres are derived from
supported tags on an unambiguous recording with the song's ISRC.
Old song documents remain valid when these fields are absent.

After deploying the genre changes, run `npm run db:setup` to apply the additive
validator update. Then enrich existing songs with
`npm run db:backfill-genres -- --limit=100` in the API environment.
Use `--dry-run` to preview matches without writing.
Each run processes at most the specified number of eligible songs in ID order.
Songs with existing genre metadata are skipped, including on repeated runs.
Unmatched songs remain eligible for a later retry.
The summary reports provider errors under `failed`, separately from `unmatched`.
MusicBrainz 429/503 responses receive up to two retries with backoff. Short
`Retry-After` delays are honored; delays over 30 seconds are surfaced as failures.

When more than the limit
remain unmatched at the beginning of the collection, increase the limit to reach
later songs (maximum 10000).

The backfill calls MusicBrainz through the shared limiter and cache. It updates
only optional genre metadata, rechecks eligibility before writing, and preserves
the original creation and update timestamps. Run it separately from database
setup so deployment does not depend on the external metadata service.

Provider IDs are strings. A unique compound index on provider and
providerTrackId prevents duplicate provider entries.

Song persistence during review creation is tracked separately in #20
and is not implemented by the schema alone.

## Reviews, comments, and likes

The reviews collection stores one editable main review per active profile/song.
Account cleanup keeps the review and clears its profile ID. The partial unique
index excludes those anonymous reviews, and other users' likes and comments
remain attached.
Ratings range from 1 to 5 in increments of 0.25. Review text is required
and limited to 5,000 characters.

Run `npm run db:setup` when upgrading an existing database to remove retired
lyric annotations from saved reviews. This cleanup is idempotent.

reviewComments stores flat comments on reviews, with required text of
up to 2,000 characters and creation/update timestamps.

reviewLikes stores one like per profile/review, enforced by a unique
compound index, and records its creation date.

All references use internal MongoDB ObjectIds. Database setup applies
validators and indexes for all three collections.

API endpoints, ownership and reference-existence checks, and cleanup
when deleting reviews are separate implementation work.

## Authentication indexes

Better Auth manages the user, session, account, and verification
documents. Database setup adds explicit indexes without modifying
their fields or adding application-owned validators.

- user.email: unique
- session.token: unique
- session.userId: lookup
- account.userId: lookup
- account.providerId + account.accountId: non-unique lookup
- verification.identifier: lookup

No TTL indexes are added.

Before applying unique indexes to an existing database, check for
duplicates and missing or incorrectly typed fields. Review these
indexes when upgrading Better Auth.

## Database setup

Local Docker Compose runs db-setup after MongoDB becomes healthy.
The API starts only after setup completes successfully.

Setup creates collections, applies MongoDB validators, and creates
indexes for the registered models. It can be rerun without deleting data.

To run setup manually:

```powershell
docker compose run --rm db-setup
```

Definitions are maintained in:

- api/models/: Mongoose models and indexes
- api/database/validators.js: MongoDB validators
- api/scripts/db-setup.js: setup command

Production setup runs explicitly during deployment using an account
with the required permissions. The API runtime account remains readWrite.

Demo seeding is separate and is never run automatically.

## Collection and index setup

With the local API container running, execute from the repository root:

```bash
docker compose exec api npm run db:setup
```

The command creates missing model collections and declared indexes.
It can be rerun and does not remove existing indexes or modify validators.

MongoDB validators still require the scripts in database/schemas.
Demo seeding remains a separate operation.

## Load development sample data

```powershell
docker compose exec mongo mongosh --quiet --file /database/seeds/demo.js
```

The script creates or updates:
- Four fictional profiles
- Two accepted friendships
- One pending friend request

Fixed IDs prevent duplicate demo records when rerunning the script.
Rerunning restores demo field values and friendship statuses while
preserving original creation timestamps. Unrelated records are left alone.

Use this script only against a development database.

## Inspect data

```powershell
docker compose exec mongo mongosh echosystem
```

Inside the MongoDB shell:

```js
db.profiles.find()
db.friendships.find()
db.profiles.getIndexes()
db.friendships.getIndexes()
```

Type `exit` to leave the shell.

## Persistence

Database definitions and seed scripts are version-controlled;
database contents are not. Local setup runs automatically through Compose.
Each developer loads optional demo data separately.

Container recreation preserves data in named volumes.
Running docker compose down -v deletes local data and dependency volumes.
