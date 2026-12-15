import PostalMime from "postal-mime";

export interface Env {
  INGEST_WEBHOOK_URL: string;
  INGEST_SECRET: string;
}

interface ForwardableEmailMessage {
  readonly from: string;
  readonly to: string;
  readonly headers: Headers;
  readonly raw: ReadableStream<Uint8Array>;
  readonly rawSize: number;
  setReject(reason: string): void;
  forward(rcptTo: string, headers?: Headers): Promise<void>;
}

const ALLOWED_RECIPIENTS = new Set([
  "eymen@moin26.dev",
  "sponsors@moin26.dev",
]);

function parseReferences(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/\s+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export default {
  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    const toAddress = message.to.trim().toLowerCase();

    if (!ALLOWED_RECIPIENTS.has(toAddress)) {
      message.setReject(`Recipient ${toAddress} is not configured.`);
      return;
    }

    const rawBuffer = await new Response(message.raw).arrayBuffer();
    const parser = new PostalMime();
    const parsed = await parser.parse(rawBuffer);

    const fromAddress =
      parsed.from?.address?.trim().toLowerCase() ||
      message.from.trim().toLowerCase();
    const fromName = parsed.from?.name?.trim() || null;

    const inReplyTo =
      parsed.inReplyTo?.trim() ||
      message.headers.get("in-reply-to")?.trim() ||
      null;

    const references = parseReferences(
      parsed.references || message.headers.get("references") || undefined
    );

    const payload = {
      messageId:
        parsed.messageId?.trim() ||
        message.headers.get("message-id")?.trim() ||
        undefined,
      fromAddress,
      fromName,
      toAddress,
      subject: parsed.subject?.trim() || "(No Subject)",
      textBody: parsed.text || null,
      htmlBody: parsed.html || null,
      inReplyTo,
      references,
      createdAt: parsed.date || new Date().toISOString(),
    };

    const response = await fetch(env.INGEST_WEBHOOK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-ingest-secret": env.INGEST_SECRET,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      throw new Error(
        `Ingest webhook failed (${response.status}): ${errorText}`
      );
    }
  },
};
