import { Resend } from "resend";

export async function sendReleaseEmail(params: {
  to: string;
  deviceName: string;
  romName: string;
  androidVersion: string | null;
  romVersion: string | null;
  releaseUrl: string;
  unsubscribeUrl: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  const resend = new Resend(apiKey);
  const from = process.env.RESEND_FROM_EMAIL || "ROMRadar <onboarding@resend.dev>";

  try {
    await resend.emails.send({
      from,
      to: params.to,
      subject: `[ROMRadar] ${params.romName} ${params.romVersion ?? ""} for ${params.deviceName}`,
      html: `
        <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#0f1419;color:#e6edf3;border-radius:12px;">
          <h2 style="color:#6ee7b7;margin-top:0;">New ROM Release Available</h2>
          <p><strong>Device:</strong> ${params.deviceName}</p>
          <p><strong>ROM:</strong> ${params.romName} ${params.romVersion ?? ""} (Android ${params.androidVersion ?? "Unknown"})</p>
          <p style="margin:24px 0;">
            <a href="${params.releaseUrl}" style="background:#10b981;color:#052e16;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;">
              View Release &amp; Download Links
            </a>
          </p>
          <hr style="border-color:#26303d;margin:24px 0;" />
          <p style="font-size:12px;color:#8b949e;">
            You received this because you subscribed on ROMRadar.
            <a href="${params.unsubscribeUrl}" style="color:#6ee7b7;">Unsubscribe</a>
          </p>
        </div>
      `,
    });
    return true;
  } catch {
    return false;
  }
}
