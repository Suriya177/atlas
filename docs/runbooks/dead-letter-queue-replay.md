# Dead-letter queue replay

| Queue | Holds | Replay |
|---|---|---|
| `atlas-<env>-notifications-dlq` | Events the worker failed on 5 times | Move task |
| `atlas-<env>-subscription-dlq` | Events SNS could not deliver to the queue | Copy by hand |

Messages are deleted after 14 days. Replay is safe: the worker skips a channel already marked as sent. [Access setup](README.md#get-access-first).

## 1. Fix the cause first

```bash
url() { aws sqs get-queue-url --queue-name "atlas-$ENV-$1" --query QueueUrl --output text; }
aws sqs get-queue-attributes --queue-url "$(url notifications-dlq)" --attribute-names ApproximateNumberOfMessages
# Peek. The messages reappear after 30 seconds.
aws sqs receive-message --queue-url "$(url notifications-dlq)" --visibility-timeout 30 --max-number-of-messages 5
aws logs tail /atlas/$ENV/apps --since 24h --filter-pattern '"message will be retried"'
```

Usual causes: `user-service` down, SES throttling or rejection, or a message the worker cannot parse (which fails again after replay).

## 2. Replay the worker's queue

```bash
ARN=arn:aws:sqs:$AWS_REGION:$ACCOUNT:atlas-$ENV-notifications-dlq
aws sqs start-message-move-task --source-arn "$ARN" --max-number-of-messages-per-second 5
aws sqs list-message-move-tasks --source-arn "$ARN"
```

## 3. Replay the subscription queue

SQS cannot move these, because SNS put them there.

```bash
from=$(url subscription-dlq) to=$(url notifications)
while msg=$(aws sqs receive-message --queue-url "$from" --wait-time-seconds 5 --output json) && [ -n "$msg" ]; do
  body=$(jq -r '.Messages[0].Body // empty' <<<"$msg"); [ -n "$body" ] || break
  aws sqs send-message --queue-url "$to" --message-body "$body" >/dev/null &&
    aws sqs delete-message --queue-url "$from" --receipt-handle "$(jq -r '.Messages[0].ReceiptHandle' <<<"$msg")"
done
```

## 4. Confirm

Both queues are empty and the alarm returns to OK. A message that will never succeed can be deleted once you have recorded its `event_id`.
