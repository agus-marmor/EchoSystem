import { describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { mobileDeviceAuth } from "../../services/mobile-device-auth.js";

describe("mobile browser sign-in", () => {
  it("creates a phone session only after browser approval and consumes the code once", async () => {
    const auth = betterAuth({
      baseURL: "http://localhost:5000",
      secret: "testing-only-secret-with-sufficient-length",
      database: memoryAdapter({ user: [], account: [], session: [], verification: [], deviceCode: [] }),
      emailAndPassword: { enabled: true },
      plugins: mobileDeviceAuth("http://localhost:3000"),
      trustedOrigins: ["http://localhost:3000"],
    });
    async function post(path, body, cookie, mobile = false) {
      return auth.handler(new Request("http://localhost:5000/api/auth" + path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          ...(cookie ? { cookie } : {}),
          ...(mobile ? { "x-echosystem-client": "mobile" } : {}),
        },
        body: JSON.stringify(body),
      }));
    }
    await post("/sign-up/email", { name: "Alice", email: "alice@example.test", password: "password123" });
    const signedIn = await post("/sign-in/email", { email: "alice@example.test", password: "password123" });
    const browserCookie = signedIn.headers.get("set-cookie").split(";")[0];

    const invalid = await post("/device/code", { client_id: "another-app" });
    expect(invalid.status).toBe(400);
    const issued = await post("/device/code", { client_id: "echosystem-mobile" });
    const code = await issued.json();
    expect(code.verification_uri).toBe("http://localhost:3000/mobile-login");

    const tokenBody = {
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      device_code: code.device_code,
      client_id: "echosystem-mobile",
    };
    const pending = await post("/device/token", tokenBody, undefined, true);
    expect(pending.headers.get("set-cookie")).toBeNull();
    expect((await pending.json()).error).toBe("authorization_pending");

    const check = await auth.handler(new Request(
      "http://localhost:5000/api/auth/device?user_code=" + code.user_code,
      { headers: { cookie: browserCookie } },
    ));
    expect((await check.json()).client_id).toBe("echosystem-mobile");
    expect((await post("/device/approve", { userCode: code.user_code }, browserCookie)).status).toBe(200);

    // The plugin enforces its minimum polling interval.
    await new Promise((resolve) => setTimeout(resolve, 5100));
    const redeemed = await post("/device/token", tokenBody, undefined, true);
    expect(redeemed.status).toBe(200);
    const phoneCookie = redeemed.headers.get("set-cookie");
    expect(phoneCookie).toContain("session_token");
    const session = await auth.handler(new Request("http://localhost:5000/api/auth/get-session", {
      headers: { cookie: phoneCookie.split(";")[0] },
    }));
    expect((await session.json()).user.email).toBe("alice@example.test");
    expect((await post("/device/token", tokenBody, undefined, true)).status).toBe(400);
  }, 10000);
});
