import { Duration } from 'aws-cdk-lib'
import { PolicyStatement, Role, type IRole } from 'aws-cdk-lib/aws-iam'
import { Construct } from 'constructs'

/** Every SNS ARN: topics, platform applications, and platform endpoints. */
export const SNS_ARN_PATTERN = 'arn:aws:sns:*:*:*'

/** The role the API assumes to text a patient (apps/server/src/sms/snsSmsClient.ts). */
export const SMS_SENDER_ROLE_NAME = 'findadoc-booking-sms-sender'

/**
 * Lets the holder text a phone number in one region and nothing else in SNS. A publish to a
 * phone number names no ARN, so it is allowed on every resource that is not an SNS ARN. A
 * topic or a mobile push endpoint is an SNS ARN, so this statement never covers one.
 */
export function smsPublishStatement(region: string): PolicyStatement {
    return new PolicyStatement({
        actions: ['sns:Publish'],
        notResources: [SNS_ARN_PATTERN],
        conditions: { StringEquals: { 'aws:RequestedRegion': region } },
    })
}

/**
 * The only identity that can text a patient. The API role may assume it and holds no SNS
 * publish of its own, so SMS is one role to audit (its sessions show in CloudTrail) and one
 * trust to cut. The submissions topic keeps its own grant on the API role (`grantPublish`).
 */
export class SmsSenderRole extends Construct {
    readonly role: Role

    constructor(scope: Construct, id: string, props: { assumedBy: IRole, region: string }) {
        super(scope, id)
        this.role = new Role(this, 'Role', {
            roleName: SMS_SENDER_ROLE_NAME,
            description: 'Texts booking patients through SNS, for the API only',
            assumedBy: props.assumedBy,
            maxSessionDuration: Duration.hours(1),
        })
        this.role.addToPolicy(smsPublishStatement(props.region))
        this.role.grantAssumeRole(props.assumedBy)
    }
}
