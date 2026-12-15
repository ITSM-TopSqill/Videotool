type AccountEmail = {
  email: string;
  name: string;
  url: string;
  purpose: "verify" | "reset-password";
};

export async function sendAccountEmail(message: AccountEmail): Promise<void> {
  const mode = process.env.ACCOUNT_EMAIL_MODE ?? "console";

  if (mode === "console" && process.env.NODE_ENV !== "production") {
    console.info(`[account-email:${message.purpose}] ${message.email}: ${message.url}`);
    return;
  }

  if (mode === "resend") {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.ACCOUNT_EMAIL_FROM?.trim();
    if (!apiKey || !from) {
      throw new Error("Resend email delivery requires RESEND_API_KEY and ACCOUNT_EMAIL_FROM.");
    }

    const verification = message.purpose === "verify";
    const subject = verification
      ? "Verify your Universal AI Studio email"
      : "Reset your Universal AI Studio password";
    const text = verification
      ? `Hi ${message.name},\n\nVerify your email address to finish setting up Universal AI Studio:\n${message.url}\n\nIf you did not create this account, you can ignore this email.`
      : `Hi ${message.name},\n\nUse this link to reset your Universal AI Studio password:\n${message.url}\n\nIf you did not request a password reset, you can ignore this email.`;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [message.email], subject, text }),
      cache: "no-store",
    });

    if (!response.ok) {
      const result = await response.json().catch(() => null) as { message?: unknown } | null;
      const detail = typeof result?.message === "string" ? `: ${result.message}` : "";
      throw new Error(`Resend could not send the account email (HTTP ${response.status})${detail}`);
    }
    return;
  }

  throw new Error(
    `Account email mode "${mode}" is not supported. Use "console" for local development or "resend" with server-side credentials.`
  );
}
