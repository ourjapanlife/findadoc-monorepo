import { HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { envVariables } from '../../utils/environmentVariables.js'
import { BOOKING_UPLOAD_MAX_BYTES } from '../booking/limits.js'
import {
    createBookingDownloadUrl,
    isSafeClaimDocumentKey,
    localUploadRoot,
    newUploadId,
    s3Client,
    usesS3,
    type SignedUpload
} from './objectStorage.js'

/**
 * The one document a clinic claimant uploads (docs/listing-claims.md). It is legal paperwork, not
 * patient data, but it names people, so only moderators read it, through a short-lived URL.
 */

/** The local dev upload route takes at most BOOKING_UPLOAD_MAX_BYTES, so claims use the same cap. */
export const CLAIM_DOCUMENT_MAX_BYTES = BOOKING_UPLOAD_MAX_BYTES

export const CLAIM_DOCUMENT_CONTENT_TYPES = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png'
} as const

export type ClaimDocumentContentType = keyof typeof CLAIM_DOCUMENT_CONTENT_TYPES

export function isClaimDocumentContentType(value: string): value is ClaimDocumentContentType {
    return Object.hasOwn(CLAIM_DOCUMENT_CONTENT_TYPES, value)
}

/** uploads/claim/{claimId}/{uploadId}.{ext}. No file name: it could name a person. */
export function claimDocumentObjectKey(claimId: string, contentType: ClaimDocumentContentType): string {
    return `uploads/claim/${claimId}/${newUploadId()}.${CLAIM_DOCUMENT_CONTENT_TYPES[contentType]}`
}

/** True when the key is a claim document key for this claim. */
export function isClaimDocumentKeyFor(claimId: string, objectKey: string): boolean {
    return isSafeClaimDocumentKey(objectKey) && objectKey.startsWith(`uploads/claim/${claimId}/`)
}

function bucketName(): string {
    const bucket = envVariables.s3Bucket()
    if (bucket === undefined || bucket === '') {
        throw new Error('S3_BUCKET is required when STORAGE_BACKEND=s3')
    }
    return bucket
}

/** A short-lived PUT for one claim document. S3 signs the type and length. */
export async function createClaimDocumentUploadTarget(input: {
    claimId: string
    contentType: ClaimDocumentContentType
    byteSize: number
    apiBaseUrl: string
}): Promise<SignedUpload> {
    const objectKey = claimDocumentObjectKey(input.claimId, input.contentType)
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()
    const headers = [{ name: 'Content-Type', value: input.contentType }]
    if (usesS3()) {
        const command = new PutObjectCommand({
            Bucket: bucketName(),
            Key: objectKey,
            ContentType: input.contentType,
            ContentLength: input.byteSize
        })
        const uploadUrl = await getSignedUrl(s3Client(), command, { expiresIn: 15 * 60 })
        return { uploadUrl, objectKey, headers, expiresAt }
    }
    const uploadUrl = `${input.apiBaseUrl.replace(/\/$/, '')}/dev-uploads/${encodeURIComponent(objectKey)}`
    return { uploadUrl, objectKey, headers, expiresAt }
}

/** Byte size of an uploaded claim document, or null when it is missing. */
export async function claimDocumentByteSize(objectKey: string): Promise<number | null> {
    if (!isSafeClaimDocumentKey(objectKey)) {
        return null
    }
    try {
        if (usesS3()) {
            const head = await s3Client().send(new HeadObjectCommand({ Bucket: bucketName(), Key: objectKey }))
            return head.ContentLength ?? null
        }
        return (await stat(join(localUploadRoot(), objectKey))).size
    } catch {
        return null
    }
}

/** A 5-minute GET a moderator opens in the browser. */
export async function claimDocumentDownloadUrl(
    objectKey: string,
    contentType: string,
    apiBaseUrl: string
): Promise<string> {
    const extension = objectKey.split('.').pop() ?? 'pdf'
    const { downloadUrl } = await createBookingDownloadUrl({
        objectKey,
        apiBaseUrl,
        disposition: 'inline',
        fileName: `claim-document.${extension}`,
        contentType
    })
    return downloadUrl
}
