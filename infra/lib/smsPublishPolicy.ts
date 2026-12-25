import { PolicyStatement } from 'aws-cdk-lib/aws-iam'

/** Every SNS ARN: topics, platform applications, and platform endpoints. */
export const SNS_ARN_PATTERN = 'arn:aws:sns:*:*:*'

/**
 * Lets the API text a phone number and nothing else in SNS. A publish to a phone number names
 * no ARN, so it is allowed on every resource that is not an SNS ARN. A topic or a mobile push
 * endpoint is an SNS ARN, so this statement never covers one. The submissions topic keeps
 * its own grant (`grantPublish`).
 */
export function smsPublishStatement(): PolicyStatement {
    return new PolicyStatement({
        actions: ['sns:Publish'],
        notResources: [SNS_ARN_PATTERN],
    })
}
