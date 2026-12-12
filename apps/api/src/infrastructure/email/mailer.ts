import { Err, Ok, type Result } from "oxide.ts";

/** An image shown inside the email body, referenced from the HTML as `cid:<contentId>`. */
export type InlineImage = {
  contentId: string;
  filename: string;
  contentType: string;
  content: Uint8Array;
};

export type Email = {
  to: string;
  subject: string;
  html: string;
  text: string;
  inlineImages?: InlineImage[];
  /** Same key, same email: a retried request doesn't send it twice (Resend keeps keys 24 h). */
  idempotencyKey?: string;
};

export class EmailNotConfiguredError extends Error {
  readonly code = "EMAIL_NOT_CONFIGURED";
  readonly kind = "unavailable";
  constructor() {
    super("Email sending is not configured; set RESEND_API_KEY and RESEND_FROM");
  }
}

export class EmailSendFailedError extends Error {
  readonly code = "EMAIL_SEND_FAILED";
  readonly kind = "unavailable";
  constructor(readonly providerStatus?: number) {
    super("The email provider did not accept the email");
  }
}

export type SendEmailError = EmailNotConfiguredError | EmailSendFailedError;

export interface Mailer {
  send(email: Email): Promise<Result<{ id: string }, SendEmailError>>;
}

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

/** Sends through Resend's REST API (https://resend.com/docs/api-reference/emails/send-email). */
export class ResendMailer implements Mailer {
  constructor(
    private readonly config: { apiKey: string; from: string; replyTo?: string },
    private readonly fetchFn: Fetch = fetch,
  ) {}

  async send(email: Email): Promise<Result<{ id: string }, SendEmailError>> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.config.apiKey}`,
      "Content-Type": "application/json",
    };
    if (email.idempotencyKey) headers["Idempotency-Key"] = email.idempotencyKey;

    const body = {
      from: this.config.from,
      to: [email.to],
      subject: email.subject,
      html: email.html,
      text: email.text,
      ...(this.config.replyTo ? { reply_to: this.config.replyTo } : {}),
      ...(email.inlineImages?.length
        ? {
            attachments: email.inlineImages.map((image) => ({
              content: Buffer.from(image.content).toString("base64"),
              filename: image.filename,
              content_type: image.contentType,
              content_id: image.contentId,
            })),
          }
        : {}),
    };

    let response: Response;
    try {
      response = await this.fetchFn("https://api.resend.com/emails", {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      console.error("Resend request failed", error);
      return Err(new EmailSendFailedError());
    }

    if (!response.ok) {
      // The body explains why (unverified domain, quota…); log it, never send it to the client.
      console.error(`Resend answered ${response.status}`, await response.text().catch(() => ""));
      return Err(new EmailSendFailedError(response.status));
    }
    const { id } = (await response.json()) as { id: string };
    return Ok({ id });
  }
}

/** Reports that email isn't set up, so the rest of the app can still start and work. */
class UnconfiguredMailer implements Mailer {
  async send(): Promise<Result<{ id: string }, SendEmailError>> {
    return Err(new EmailNotConfiguredError());
  }
}

export function createMailer(env: Record<string, string | undefined>): Mailer {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.RESEND_FROM?.trim();
  if (!apiKey || !from) return new UnconfiguredMailer();
  return new ResendMailer({ apiKey, from, replyTo: env.RESEND_REPLY_TO?.trim() || undefined });
}

let mailer: Mailer | undefined;

/** The app's mailer, made from the environment the first time it's needed. */
export function getMailer(): Mailer {
  mailer ??= createMailer(process.env);
  return mailer;
}
