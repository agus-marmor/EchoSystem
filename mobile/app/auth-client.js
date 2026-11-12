import { createAuthClient } from "better-auth/react";
import { expoClient } from "@better-auth/expo/client";
import * as SecureStore from "expo-secure-store";

const apiUrl = (
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

export const authClient = createAuthClient({
  baseURL: apiUrl,
  plugins: [
    expoClient({
      scheme: "echosystem",
      storagePrefix: `echosystem_${apiUrl.replace(/[^a-zA-Z0-9_.-]/g, "_")}`,
      storage: SecureStore,
    }),
  ],
});