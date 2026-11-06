
import { createAuthClient } from "better-auth/react";

// the backend runs separately from nextjs
export const authClient = createAuthClient({
  baseURL: "http://localhost:5000",

  // cookies are needed for the login session
  fetchOptions: {
    credentials: "include",
  },
});
