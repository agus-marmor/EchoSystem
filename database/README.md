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

## Apply schemas

With MongoDB running, execute from the repository root in a host terminal:

```powershell
docker compose exec mongo mongosh --quiet --file /database/schemas/profiles.js
docker compose exec mongo mongosh --quiet --file /database/schemas/friendships.js
```

These scripts create collections or update their validators and ensure
the indexes exist. Existing documents are not automatically repaired.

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

Schema and seed files are version-controlled; database contents are not.
You all must apply the schemas and run the seed yourselves.

Container recreation preserves data in the named volume.
Running `docker compose down -v` deletes local data and dependency volumes.