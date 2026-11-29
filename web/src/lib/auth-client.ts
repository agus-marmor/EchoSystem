
import { createAuthClient } from "better-auth/react";
import { deviceAuthorizationClient } from "better-auth/client/plugins";

// use the deployed api when available, otherwise localhost
export const authClient = createAuthClient({
  plugins: [deviceAuthorizationClient()],
  baseURL:
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000",

  fetchOptions: {
    credentials: "include",
  },
});
