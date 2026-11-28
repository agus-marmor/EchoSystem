import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { expo } from "@better-auth/expo"
import { MongoClient, ObjectId } from "mongodb";
import { sendEmail } from "./email.js";
import { ensureProfile } from "./services/ensure-profile.js";
import { createAuthSessionDatabase } from "./services/auth-session-database.js";
import { mobileDeviceAuth } from "./services/mobile-device-auth.js";

if (!process.env.MONGODB_URI) {
  throw new Error("MONGODB_URI is required");
}

if (!process.env.BETTER_AUTH_SECRET) {
  throw new Error("BETTER_AUTH_SECRET is required");
}

if (!process.env.BETTER_AUTH_URL) {
  throw new Error("BETTER_AUTH_URL is required");
}

export const authMongoClient = new MongoClient(process.env.MONGODB_URI);
const webOrigin = process.env.WEB_ORIGIN || "http://localhost:3000";
const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const auth = betterAuth({
  // Guard session and linked account inserts against concurrent account cleanup.
  database: mongodbAdapter(createAuthSessionDatabase(authMongoClient)),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  plugins: [expo(), ...(googleEnabled ? mobileDeviceAuth(webOrigin) : [])],
  trustedOrigins: [webOrigin, "echosystem://"],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    autoSignIn: false,
    resetPasswordTokenExpiresIn: 3600, // 1 hour
    revokeSessionsOnPasswordReset: true,
    // Email delivery runs in the background. Keep provider errors and tokens out of logs.
    sendResetPassword: async ({ user, url }) => {
      void sendEmail({
        to: user.email,
        subject: "Reset your password",
        text: `Reset your password using this link:\n\n${url}\n\nIf you did not request this, ignore this email.`,
      }).catch(() => {
        console.error("Authentication email failed: password reset.");
      });
    }
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: false,
    autoSignInAfterVerification: false,
    expiresIn: 3600, // 1 hour
    sendVerificationEmail: async ({ user, url }) => {
      void sendEmail({
        to: user.email,
        subject: "Verify your email",
        text: `Please verify your email by clicking the following link: ${url}`,
      }).catch(() => {
        console.error("Authentication email failed: email verification.");
      });
    }
  },
  socialProviders: {
    ...(googleEnabled
      ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        },
      }
      : {}),
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          try {
            await ensureProfile(user);
          } catch (error) {
            console.error("Automatic profile creation failed.");
          }
        },
      },
    },
    session: {
      create: {
        // Retry profile provisioning at sign-in if the signup hook could not finish.
        before: async (session) => {
          try {
            const user = await authMongoClient.db()
              .collection("user")
              .findOne({
                _id: new ObjectId(session.userId),
              });

            if (!user) {
              throw new Error("Authentication user is missing");
            }
            await ensureProfile({
              id: user._id.toString(),
              email: user.email,
              name: user.name,
            });

          } catch {
            console.error("Profile preparation before login failed.");

            throw new APIError("INTERNAL_SERVER_ERROR", {
              message: "Unable to prepare your profile. Please try again later."
            });
          }

          return { data: session };
        }
      }
    }
  },

});
