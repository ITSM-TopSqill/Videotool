import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { getDatabase } from "./db";
import { sendAccountEmail } from "./email-delivery";

function createAuthInstance() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("Set BETTER_AUTH_SECRET to a random value with at least 32 characters.");
  }

  const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  /** Local console email cannot deliver real mail — allow sign-in after register without an inbox. */
  const consoleEmailMode = (process.env.ACCOUNT_EMAIL_MODE ?? "console") === "console"
    && process.env.NODE_ENV !== "production";

  return betterAuth({
    appName: "Universal AI Studio",
    secret,
    baseURL,
    trustedOrigins: [baseURL],
    database: prismaAdapter(getDatabase(), { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: !consoleEmailMode,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      sendResetPassword: async ({ user, url }) => {
        await sendAccountEmail({
          email: user.email,
          name: user.name,
          url,
          purpose: "reset-password",
        });
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ user, url }) => {
        await sendAccountEmail({
          email: user.email,
          name: user.name,
          url,
          purpose: "verify",
        });
      },
    },
    advanced: {
      useSecureCookies: process.env.NODE_ENV === "production",
      cookiePrefix: "universal-ai-studio",
    },
  });
}

type AuthInstance = ReturnType<typeof createAuthInstance>;
let authSingleton: AuthInstance | undefined;

/** Returns a process-wide better-auth instance so RSC/pages do not recreate providers on every render. */
export function getAuth(): AuthInstance {
  if (authSingleton) return authSingleton;
  const instance = createAuthInstance();
  authSingleton = instance;
  return instance;
}
