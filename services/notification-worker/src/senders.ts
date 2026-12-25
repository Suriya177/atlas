import { SendEmailCommand, SESv2Client } from "@aws-sdk/client-sesv2";
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import { integer, oneOf, optional, required } from "@atlas/shared";
import { createTransport } from "nodemailer";
import type { Sender } from "./process.js";

const client = { requestHandler: { requestTimeout: 5000 }, maxAttempts: 1 };

/** MESSAGE_TRANSPORT=aws uses SES and SNS. "smtp" captures both locally. */
export function createSender(): Sender {
  const from = required("EMAIL_FROM");

  if (oneOf("MESSAGE_TRANSPORT", ["aws", "smtp"], "aws") === "smtp") {
    const smtp = createTransport({
      host: required("SMTP_HOST"),
      port: integer("SMTP_PORT", 1025),
      connectionTimeout: 2000,
      socketTimeout: 5000,
    });
    return {
      email: async (to, subject, text) => void (await smtp.sendMail({ from, to, subject, text })),
      // There is no real SMS locally: capture it as a mail to a placeholder address.
      sms: async (to, text) =>
        void (await smtp.sendMail({ from, to: "sms-capture@example.com", subject: `SMS to ${to}`, text })),
    };
  }

  const ses = new SESv2Client(client);
  const sns = new SNSClient(client);
  const configurationSet = optional("SES_CONFIGURATION_SET", "");
  return {
    async email(to, subject, text) {
      await ses.send(
        new SendEmailCommand({
          FromEmailAddress: from,
          Destination: { ToAddresses: [to] },
          ConfigurationSetName: configurationSet || undefined,
          Content: { Simple: { Subject: { Data: subject }, Body: { Text: { Data: text } } } },
        }),
      );
    },
    async sms(to, text) {
      await sns.send(
        new PublishCommand({
          PhoneNumber: to,
          Message: text,
          MessageAttributes: { "AWS.SNS.SMS.SMSType": { DataType: "String", StringValue: "Transactional" } },
        }),
      );
    },
  };
}
