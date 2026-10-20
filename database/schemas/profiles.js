const appDb = db.getSiblingDB('echosystem');
const collectionName = "profiles";

const validator = {
    $jsonSchema: {
        bsonType: "object",
        required: [
            "userId",
            "username",
            "displayName",
            "createdAt",
            "updatedAt",
        ],
        properties: {
            _id: {
                bsonType: "objectId",
            },
            userId: {
                bsonType: "objectId",
                description: "References the authentication user's _id",
            },
            username: {
                bsonType: "string",
                minLength: 3,
                maxLength: 30,
                pattern: "^[a-z0-9_]+$",
                description: "Lowercase letters, numbers, and underscores only",
            },
            displayName: {
                bsonType: "string",
                minLength: 1,
                maxLength: 80,
            },
            bio: {
                bsonType: "string",
                maxLength: 500,
            },
            avatarUrl: {
                bsonType: "string",
                description: "URL to the user's avatar image",
            },
            favoriteGenres: {
                bsonType: "array",
                maxItems: 10,
                uniqueItems: true,
                items: {
                    bsonType: "string",
                    minLength: 1,
                    maxLength: 50,
                },
            },
            createdAt: {
                bsonType: "date",
            },
            updatedAt: {
                bsonType: "date",
            },
        }
    }
};

const options = {
    validator,
    validationLevel: "strict",
    validationAction: "error",
};

if(appDb.getCollectionInfos({ name: collectionName }).length === 0) {
    appDb.createCollection(collectionName, options);
} else {
    assert.commandWorked(
        appDb.runCommand({
            collMod: collectionName,
            ...options
        })
    );
}

appDb.profiles.createIndex(
    { username: 1 },
    { unique: true, name: "unique_username" }
);

appDb.profiles.createIndex(
    { userId: 1 },
    { unique: true, name: "unique_user_profile" }
);

print(`Collection '${collectionName}' is set up with validation and indexes.`);