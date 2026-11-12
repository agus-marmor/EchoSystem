import { createAuthClient } from "better-auth/react";
import { expoClient } from "@better-auth/expo/client";
import * as SecureStore from "expo-secure-store";

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL?.trim() || "http://localhost:5000"
).replace(/\/+$/, "");
const webUrl = (
  process.env.EXPO_PUBLIC_WEB_URL?.trim() || "http://localhost:3000"
).replace(/\/+$/, "");

export const VERIFICATION_RETURN_URL = `${webUrl}/login`;
export const PASSWORD_RESET_URL = `${webUrl}/reset-password`;

const scheme = "echosystem";
export const GOOGLE_RETURN_URL = `${scheme}://`;

export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    expoClient({
      scheme,
      storagePrefix: `echosystem_${API_URL.replace(/[^a-zA-Z0-9_.-]/g, "_")}`,
      storage: SecureStore,
      disableCache: true,
    }),
  ],
});
