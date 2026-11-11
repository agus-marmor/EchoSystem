#!/usr/bin/env bash
set -Eeuo pipefail

# Connect directly while the replica set is still initializing.
mongo_uri='mongodb://mongo:27017/?directConnection=true&serverSelectionTimeoutMS=2000'

echo "Waiting for MongoDB..."

ready=false
for attempt in {1..30}; do
  if mongosh "$mongo_uri" --quiet --eval \
    'quit(db.adminCommand({ping: 1}).ok ? 0 : 1)' \
    >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 2
done

if [[ "$ready" != true ]]; then
  echo "MongoDB did not become reachable."
  exit 1
fi

mongosh "$mongo_uri" --quiet --eval '
  let initialized = true;

  try {
    const status = rs.status();

    if (status.ok !== 1) {
      throw new Error("Could not read replica set status");
    }
  } catch (error) {
    if (error.codeName !== "NotYetInitialized") {
      throw error;
    }

    initialized = false;
  }

  if (!initialized) {
    const result = rs.initiate({
      _id: "rs0",
      members: [{ _id: 0, host: "mongo:27017" }]
    });

    if (result.ok !== 1) {
      throw new Error("Replica set initialization failed");
    }

    print("Replica set initialized.");
  } else {
    if (rs.conf()._id !== "rs0") {
      throw new Error("Unexpected replica set name");
    }

    print("Replica set already initialized.");
  }
'

# Wait for a writable primary before database setup starts.
echo "Waiting for replica set PRIMARY..."

for attempt in {1..30}; do
  if mongosh "$mongo_uri" --quiet --eval \
    'const hello = db.hello(); quit(hello.setName === "rs0" && hello.isWritablePrimary ? 0 : 1)' \
    >/dev/null 2>&1; then
    echo "Replica set rs0 is PRIMARY."
    exit 0
  fi
  sleep 2
done

echo "Replica set did not become PRIMARY."
exit 1