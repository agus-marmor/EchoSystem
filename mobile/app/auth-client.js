import { createAuthClient } from "better-auth/react";
import { expoClient } from "@better-auth/expo/client";
import * as SecureStore from "expo-secure-store";

const apiUrl = (
  process.env.EXPO_PUBLIC_API_URL?.trim() || "http://localhost:5000"
).replace(/\/+$/, "");
const webUrl = (
  process.env.EXPO_PUBLIC_WEB_URL?.trim() || "http://localhost:3000"
).replace(/\/+$/, "");

export const VERIFICATION_RETURN_URL = `${webUrl}/login`;
export const PROFILE_SETTINGS_URL = `${webUrl}/profile`;

export const authClient = createAuthClient({
  baseURL: apiUrl,
  plugins: [
    expoClient({
      scheme: "echosystem",
      storagePrefix: `echosystem_${apiUrl.replace(/[^a-zA-Z0-9_.-]/g, "_")}`,
      storage: SecureStore,
      disableCache: true,
    }),
  ],
});

export async function loadAccount(signal) {
  const cookie = await authClient.getCookie();

  async function get(path) {
    const response = await fetch(`${apiUrl}${path}`, {
      credentials: "omit",
      headers: { Accept: "application/json", Cookie: cookie },
      signal,
    });

    if (!response.ok) {
      const error = new Error(`Request failed (${response.status})`);
      error.status = response.status;
      throw error;
    }

    return response.json();
  }

  const { user } = await get("/api/me");

  try {
    const { profile } = await get("/api/profile/me");
    return { user, profile };
  } catch (error) {
    if (error.status === 404) return { user, profile: null };
    throw error;
  }
}
