// Creates the topic, queues and subscription that Terraform creates in AWS.
import { CreateTopicCommand, SNSClient, SubscribeCommand } from "@aws-sdk/client-sns";
import { CreateQueueCommand, GetQueueAttributesCommand, SQSClient } from "@aws-sdk/client-sqs";

const sns = new SNSClient({});
const sqs = new SQSClient({});

const arnOf = async (QueueUrl) =>
  (await sqs.send(new GetQueueAttributesCommand({ QueueUrl, AttributeNames: ["QueueArn"] }))).Attributes.QueueArn;

const { TopicArn } = await sns.send(new CreateTopicCommand({ Name: "atlas-local-order-events" }));
const dead = await sqs.send(new CreateQueueCommand({ QueueName: "atlas-local-notifications-dlq" }));
const main = await sqs.send(
  new CreateQueueCommand({
    QueueName: "atlas-local-notifications",
    Attributes: {
      VisibilityTimeout: "60",
      ReceiveMessageWaitTimeSeconds: "20",
      RedrivePolicy: JSON.stringify({ deadLetterTargetArn: await arnOf(dead.QueueUrl), maxReceiveCount: 5 }),
    },
  }),
);
await sns.send(
  new SubscribeCommand({
    TopicArn,
    Protocol: "sqs",
    Endpoint: await arnOf(main.QueueUrl),
    Attributes: { RawMessageDelivery: "true" },
  }),
);
console.log("messaging ready");
