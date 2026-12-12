import { describe, expect, mock, test } from "bun:test";

import { createMailer, ResendMailer } from "./mailer.js";

const email = {
  to: "maria@correo.com",
  subject: "Tu recibo",
  html: "<p>Hola</p>",
  text: "Hola",
};

function fakeFetch(response: Response | Error) {
  return mock(async (_url: string, _init: RequestInit) => {
    if (response instanceof Error) throw response;
    return response;
  });
}

describe("ResendMailer", () => {
  test("sends the email to Resend with the key, inline images and idempotency key", async () => {
    const fetchFn = fakeFetch(Response.json({ id: "email-1" }));
    const mailer = new ResendMailer(
      { apiKey: "re_test", from: "Currucucú <recibos@currucucu.mx>", replyTo: "hola@currucucu.mx" },
      fetchFn,
    );

    const result = await mailer.send({
      ...email,
      idempotencyKey: "key-1",
      inlineImages: [
        {
          contentId: "logo",
          filename: "logo.png",
          contentType: "image/png",
          content: new Uint8Array([1, 2, 3]),
        },
      ],
    });

    expect(result.unwrap()).toEqual({ id: "email-1" });
    const [url, init] = fetchFn.mock.lastCall!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({
      Authorization: "Bearer re_test",
      "Idempotency-Key": "key-1",
    });
    expect(JSON.parse(init.body as string)).toEqual({
      from: "Currucucú <recibos@currucucu.mx>",
      to: ["maria@correo.com"],
      subject: "Tu recibo",
      html: "<p>Hola</p>",
      text: "Hola",
      reply_to: "hola@currucucu.mx",
      attachments: [
        { content: "AQID", filename: "logo.png", content_type: "image/png", content_id: "logo" },
      ],
    });
  });

  test("reports a failure when Resend refuses the email or can't be reached", async () => {
    const consoleError = console.error;
    console.error = () => {};
    try {
      const refused = new ResendMailer(
        { apiKey: "re_test", from: "a@b.mx" },
        fakeFetch(Response.json({ message: "domain not verified" }, { status: 403 })),
      );
      const refusedError = (await refused.send(email)).unwrapErr();
      expect(refusedError.code).toBe("EMAIL_SEND_FAILED");
      expect(refusedError.kind).toBe("unavailable");

      const offline = new ResendMailer(
        { apiKey: "re_test", from: "a@b.mx" },
        fakeFetch(new TypeError("fetch failed")),
      );
      expect((await offline.send(email)).unwrapErr().code).toBe("EMAIL_SEND_FAILED");
    } finally {
      console.error = consoleError;
    }
  });
});

test("without RESEND_API_KEY and RESEND_FROM the mailer says email isn't configured", async () => {
  for (const env of [
    {},
    { RESEND_API_KEY: "re_test" },
    { RESEND_FROM: "a@b.mx", RESEND_API_KEY: " " },
  ]) {
    const error = (await createMailer(env).send(email)).unwrapErr();
    expect(error.code).toBe("EMAIL_NOT_CONFIGURED");
  }
  expect(createMailer({ RESEND_API_KEY: "re_test", RESEND_FROM: "a@b.mx" })).toBeInstanceOf(
    ResendMailer,
  );
});
