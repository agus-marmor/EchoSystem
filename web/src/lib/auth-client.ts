import { createAuthClient } from "better-auth/react";

// connect the frontend to our express backend
export const authClient = createAuthClient({
  baseURL: "http://localhost:5000",

  // include cookies so login sessions work
  fetchOptions: {
    credentials: "include",
  },
});