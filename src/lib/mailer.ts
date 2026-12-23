import { google } from "googleapis";

function getGmailClient() {
  const clientId     = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const refreshToken = process.env.GMAIL_SENDER_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Missing Gmail send env vars: GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET / GMAIL_SENDER_REFRESH_TOKEN"
    );
  }
  const oauth2 = new google.auth.OAuth2(clientId, clientSecret);
  oauth2.setCredentials({ refresh_token: refreshToken });
  return google.gmail({ version: "v1", auth: oauth2 });
}

function buildRawMessage(opts: { from: string; to: string; subject: string; html: string }) {
  const { from, to, subject, html } = opts;
  const message = [
    `From: ${from}`,
    `To: ${to}`,
    "Content-Type: text/html; charset=utf-8",
    "MIME-Version: 1.0",
    `Subject: ${subject}`,
    "",
    html,
  ].join("\r\n");

  return Buffer.from(message)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function sendManagerAccessEmail(opts: {
  to: string;
  managerName: string;
  team: string;
}) {
  const { to, managerName, team } = opts;
  const from = process.env.GMAIL_SENDER_EMAIL ?? "shruti@popclub.co";
  const baseUrl = (process.env.NEXTAUTH_URL ?? "https://pop-hr-dashboard.vercel.app").replace(/\/+$/, "");
  const loginUrl = `${baseUrl}/login`;

  const gmail = getGmailClient();
  const raw = buildRawMessage({
    from,
    to,
    subject: "You've been given access to POP Attendance",
    html: `
      <p>Hi ${managerName},</p>
      <p>You have been given access to your team (<strong>${team}</strong>) on POP Attendance.</p>
      <p>
        <a href="${loginUrl}"
           style="display:inline-block;padding:10px 20px;border-radius:8px;background:#FF4D00;color:#ffffff;text-decoration:none;font-weight:bold;">
          Open Attendance Platform
        </a>
      </p>
    `,
  });

  await gmail.users.messages.send({ userId: "me", requestBody: { raw } });
}
