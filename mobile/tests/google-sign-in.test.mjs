import assert from "node:assert/strict";
import { test } from "node:test";
import { signInWithGoogle } from "../app/google-sign-in.mjs";

test("Google login requests the app callback and confirms the returned session", async () => {
  const user = { id: "demo-user" };
  const result = await signInWithGoogle({
    signIn: { social: async (options) => {
      assert.deepEqual(options, { provider: "google", callbackURL: "echosystem://" });
      return {};
    } },
    getSession: async (options) => {
      assert.deepEqual(options, { query: { disableCookieCache: true } });
      return { data: { user } };
    },
  });
  assert.deepEqual(result, { user });
});

test("a provider error does not proceed to session confirmation", async () => {
  const result = await signInWithGoogle({
    signIn: { social: async () => ({ error: { message: "Provider unavailable" } }) },
    getSession: async () => assert.fail("should not check session after an error"),
  });
  assert.equal(result.error, "Provider unavailable");
});

test("a dismissed browser without a session does not count as a successful login", async () => {
  const result = await signInWithGoogle({
    signIn: { social: async () => undefined },
    getSession: async () => ({ data: null }),
  });
  assert.match(result.error, /cancelled or did not complete/);
});

test("session retrieval errors are reported instead of allowing login", async () => {
  const result = await signInWithGoogle({
    signIn: { social: async () => ({}) },
    getSession: async () => ({ error: { status: 503 } }),
  });
  assert.match(result.error, /Could not confirm/);
});

test("network failures propagate to the login screen's request error handler", async () => {
  await assert.rejects(signInWithGoogle({
    signIn: { social: async () => { throw new Error("Network unavailable"); } },
  }), /Network unavailable/);
});
