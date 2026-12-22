import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib'
import { Policy, PolicyStatement } from 'aws-cdk-lib/aws-iam'
import type { Function } from 'aws-cdk-lib/aws-lambda'
import {
    BlockPublicAccess,
    Bucket,
    BucketEncryption,
    HttpMethods,
    ObjectOwnership,
} from 'aws-cdk-lib/aws-s3'
import type { Construct } from 'constructs'
import { FINDADOC_ENV } from './environment.js'

// Listing claim documents: uploads/claim/{claimId}/{uploadId}.{pdf|jpg|png}.
export const CLAIM_DOCUMENT_PREFIX = 'uploads/claim/'
// Longer than any claim should stay open, plus the 90 days the purge keeps a decided claim's file.
export const CLAIM_DOCUMENT_MAX_AGE_DAYS = 365

export interface UploadsStackProps extends StackProps {
    apiFunction: Function
    // findadoc-booking-purge, which deletes booking uploads past retain_until.
    purgeFunction: Function
}

// Private object storage.
// Browsers upload and download with presigned URLs signed by the API role.
// Booking intake files, clinic assets, payment QR images, and listing claim documents live here.
//
// An empty bucket is $0. Stored bytes are S3 Standard in Tokyo, $0.025/GB-month.
// SSE-S3 is free. A customer-managed KMS key is not used.
export class UploadsStack extends Stack {
    readonly bucket: Bucket

    constructor(scope: Construct, id: string, props: UploadsStackProps) {
        super(scope, id, props)

        // Concrete name, so the Lambda environment does not have to reference this stack.
        const bucketName = `findadoc-uploads-${FINDADOC_ENV.account}`

        this.bucket = new Bucket(this, 'Uploads', {
            bucketName,
            encryption: BucketEncryption.S3_MANAGED,
            blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
            objectOwnership: ObjectOwnership.BUCKET_OWNER_ENFORCED,
            enforceSSL: true,
            versioned: false,
            removalPolicy: RemovalPolicy.RETAIN,
            lifecycleRules: [{
                id: 'abort-incomplete-multipart',
                abortIncompleteMultipartUploadAfter: Duration.days(7),
            }, {
                // A backstop for listing claim documents (apps/server/docs/listing-claims.md). The
                // purge deletes each one 90 days after its claim closes; this catches a file that was
                // uploaded but never attached to a claim, which no database row points at.
                id: 'expire-claim-documents',
                prefix: CLAIM_DOCUMENT_PREFIX,
                expiration: Duration.days(CLAIM_DOCUMENT_MAX_AGE_DAYS),
            }],
            cors: [{
                allowedMethods: [HttpMethods.PUT, HttpMethods.GET, HttpMethods.HEAD],
                allowedOrigins: [
                    'https://findadoc.jp',
                    'https://*.findadoc.jp',
                    'https://*.amplifyapp.com',
                    'http://localhost:3000',
                    'http://*.localhost:3000',
                    'http://localhost:4242',
                    'http://127.0.0.1:3000',
                    'http://127.0.0.1:4242',
                    // Find a Doc for Clinics in development (apps/clinics).
                    'http://localhost:3002',
                    'http://127.0.0.1:3002',
                    // Find a Doc Book in development (apps/book), where patients upload files.
                    'http://localhost:3003',
                    'http://127.0.0.1:3003',
                ],
                allowedHeaders: ['content-type', 'x-amz-*'],
                exposedHeaders: ['ETag'],
                maxAge: 3600,
            }],
        })

        const role = props.apiFunction.role
        if (role === undefined) {
            throw new Error('The API function needs a role so it can sign upload URLs.')
        }

        // Put and Get on uploads/* only. A presigned URL is signed with this role.
        // There is no access key, and no public object.
        new Policy(this, 'ApiUploads', {
            policyName: 'findadoc-api-uploads',
            roles: [role],
            statements: [
                new PolicyStatement({
                    actions: ['s3:PutObject', 's3:GetObject'],
                    resources: [this.bucket.arnForObjects('uploads/*')],
                }),
                // The API deletes a claim document at once when the claimant replaces it or
                // withdraws the claim. It deletes nothing else.
                new PolicyStatement({
                    actions: ['s3:DeleteObject'],
                    resources: [this.bucket.arnForObjects(`${CLAIM_DOCUMENT_PREFIX}*`)],
                }),
            ],
        })

        const purgeRole = props.purgeFunction.role
        if (purgeRole === undefined) {
            throw new Error('The purge function needs a role so it can delete booking uploads.')
        }

        // Delete on booking uploads and claim documents only. The purge never reads or writes a file.
        new Policy(this, 'BookingPurge', {
            policyName: 'findadoc-booking-purge',
            roles: [purgeRole],
            statements: [
                new PolicyStatement({
                    actions: ['s3:DeleteObject'],
                    resources: [
                        this.bucket.arnForObjects('uploads/booking/*'),
                        this.bucket.arnForObjects(`${CLAIM_DOCUMENT_PREFIX}*`),
                    ],
                }),
            ],
        })

        // Booking intake uploads insurance images through API-signed URLs.
        for (const fn of [props.apiFunction, props.purgeFunction]) {
            fn.addEnvironment('STORAGE_BACKEND', 's3')
            fn.addEnvironment('S3_BUCKET', bucketName)
            fn.addEnvironment('S3_REGION', FINDADOC_ENV.region)
        }

        new CfnOutput(this, 'UploadsBucketName', { value: bucketName })
    }
}
