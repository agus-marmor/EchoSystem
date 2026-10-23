import { setTimeout as delay } from "node:timers/promises";

async function getJson(path) {
    const response = await fetch(
        new URL(path, process.env.MAILPIT_URL),
        { signal: AbortSignal.timeout(5000) }
    );

    if (!response.ok) {
        throw new Error(`Mailpit returned HTTP ${response.status}`);
    }

    return response.json();
}

export async function waitForEmail(recipient, { subject, timeoutMs = 15000 } = {}) {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
        const query = new URLSearchParams({
            query: `to:${recipient}`,
        });

        const result = await getJson(`/api/v1/search?${query}`);

        const message = result.messages?.find((message) => {
            const recipientMatches = message.To?.some(
                (address) =>
                    typeof address.Address === "string" &&
                    address.Address.toLowerCase() === recipient.toLowerCase()
            );

            return recipientMatches &&
                (subject === undefined || message.Subject === subject);
        });

        if (message) {
            return getJson(`/api/v1/message/${message.ID}`);
        }

        await delay(250);
    }

    throw new Error("Timed out waiting for the test email");
}