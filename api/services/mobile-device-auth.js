import { createAuthMiddleware } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { deviceAuthorization } from "better-auth/plugins";

export function mobileDeviceAuth(webOrigin) {
  return [
    deviceAuthorization({
      verificationUri: new URL("/mobile-login", webOrigin).href,
      expiresIn: "10m",
      validateClient: (clientId) => clientId === "echosystem-mobile",
    }),
    {
      id: "mobile-device-session",
      rateLimit: [{
        pathMatcher: (path) => path === "/device/code",
        window: 60,
        max: 10,
      }],
      hooks: {
        after: [{
          matcher: (ctx) => ctx.path === "/device/token",
          handler: createAuthMiddleware(async (ctx) => {
            // Only an approved, consumed grant sets newSession. The Expo client
            // stores the signed cookie through its existing SecureStore plugin.
            const session = ctx.context.newSession;
            if (session && ctx.headers?.get("x-echosystem-client") === "mobile") {
              await setSessionCookie(ctx, session);
            }
          }),
        }],
      },
    },
  ];
}
