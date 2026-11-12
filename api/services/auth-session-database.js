import { guardAccountWrite } from "./account-write-guard.js";

// Preserve the driver object as the receiver when forwarding proxied methods.
function bindMethod(target, property) {
    const value = Reflect.get(target, property, target);
    return typeof value === "function" ? value.bind(target) : value;
}

export function createAuthSessionDatabase(client) {
    const db = client.db();

    // Intercept inserts for auth records that reference a user. Forward other operations.
    return new Proxy(db, {
        get(target, property) {
            if (property !== "collection") {
                return bindMethod(target, property);
            }

            return (name, options) => {
                const collection = target.collection(name, options);

                if (name !== "session" && name !== "account") {
                    return collection;
                }

                return new Proxy(collection, {
                    get(targetCollection, operation) {
                        if (operation !== "insertOne") {
                            return bindMethod(targetCollection, operation);
                        }

                        return async (document, insertOptions) => {
                            async function insertWithGuard(session) {
                                await guardAccountWrite(document.userId, session, db);
                                return targetCollection.insertOne(document, {
                                    ...insertOptions,
                                    session,
                                });
                            }

                            // Join an existing transaction or start one on the adapter's own client.
                            if (insertOptions?.session?.inTransaction()) {
                                return insertWithGuard(insertOptions.session);
                            }

                            const session = insertOptions?.session ?? client.startSession();

                            try {
                                return await session.withTransaction(
                                    () => insertWithGuard(session)
                                );
                            } finally {
                                if (!insertOptions?.session) {
                                    await session.endSession();
                                }
                            }
                        };
                    },
                });
            };
        },
    });
}