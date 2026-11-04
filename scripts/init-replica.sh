#!/bin/bash
set -e

echo "Waiting for MongoDB..."

until mongosh --host mongo:27017 --quiet \
  --eval 'db.adminCommand({ ping: 1 })' > /dev/null 2>&1; do
  sleep 2
done

echo "MongoDB is responding."

mongosh --host mongo:27017 --quiet --eval '
  try {
    rs.status();
    print("Replica set already initialized.");
  } catch (e) {
    if (e.codeName === "NotYetInitialized") {
      print("Initializing replica set...");
      rs.initiate({
        _id: "rs0",
        members: [
          { _id: 0, host: "mongo:27017" }
        ]
      });
    } else {
      throw e;
    }
  }
'