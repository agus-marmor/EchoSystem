import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../email.js", () => ({
  sendEmail: vi.fn(),
}));

import { auth } from "../../auth.js";
import { sendEmail } from "../../email.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
describe("Authentication email delivery failures", () => {
  it.each([
    {
      name: "verification",
      getCallback: () =>
        auth.options.emailVerification.sendVerificationEmail,
      expectedLog: "Authentication email failed: email verification.",
    },
    {
      name: "password reset",
      getCallback: () =>
        auth.options.emailAndPassword.sendResetPassword,
      expectedLog: "Authentication email failed: password reset.",
    },
  ])("handles $name email failures without logging sensitive data", async ({
    getCallback,
    expectedLog,
  }) => {
    const sensitiveDetails =
      "recipient@example.com token=private-token key=private-key";

    sendEmail.mockRejectedValueOnce(new Error(sensitiveDetails));

    const errorLog = vi
      .spyOn(console, "error")
      .mockImplementation(() => { });

    await expect(
      getCallback()({
        user: {
          name: "Email Failure Test",
          email: "recipient@example.com",
        },
        url: "https://example.com/auth?token=private-token",
        token: "private-token",
      })
    ).resolves.toBeUndefined();

    await vi.waitFor(() => {
      expect(errorLog).toHaveBeenCalledExactlyOnceWith(expectedLog);
    });

    expect(sendEmail).toHaveBeenCalledTimes(1);
  });
});