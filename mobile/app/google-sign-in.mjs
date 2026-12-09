// A dismissed browser can resolve without an error, so confirm the session
// before allowing the login screen to report success.
export async function signInWithGoogle(client) {
  const result = await client.signIn.social({
    provider: "google",
    callbackURL: "echosystem://",
  });
  if (result?.error) {
    return { error: result.error.message || "Could not sign in with Google. Please try again." };
  }

  const session = await client.getSession({ query: { disableCookieCache: true } });
  if (session.error) {
    return { error: "Could not confirm your session. Please try signing in again." };
  }
  if (!session.data?.user) {
    return { error: "Google sign-in was cancelled or did not complete. Please try again." };
  }
  return { user: session.data.user };
}
