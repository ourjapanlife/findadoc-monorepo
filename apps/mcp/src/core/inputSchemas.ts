import { z } from 'zod'

/**
 * Input limits shared by the MCP tools and the REST routes, so both public surfaces
 * accept the same values. The API checks its own inputs too; these keep junk from
 * reaching it and give the caller a clear refusal.
 */
export const LIMIT_MAX = 50
export const OFFSET_MAX = 10000
export const NAME_MAX = 128
export const PREFECTURE_MAX = 20
export const LIST_MAX = 5

const UUID_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/u

export const limitSchema = z.number().int().min(1).max(LIMIT_MAX)
export const offsetSchema = z.number().int().min(0).max(OFFSET_MAX)
export const nameSchema = z.string().max(NAME_MAX)
export const prefectureSchema = z.string().max(PREFECTURE_MAX)
export const languageCodesSchema = z.array(z.string().max(10)).max(LIST_MAX)
export const specialtyCodesSchema = z.array(z.string().max(40)).max(LIST_MAX)
export const degreeCodesSchema = z.array(z.string().max(10)).max(LIST_MAX)
export const idSchema = z.string().regex(UUID_PATTERN, 'Must be a UUID')

/** A query-string number: missing stays missing, anything else must parse as a number. */
function fromQueryNumber(value: unknown): unknown {
    if (value === undefined) { return undefined }
    if (typeof value !== 'string' || value.trim() === '') { return value }

    return Number(value)
}

/**
 * A query-string list. Repeated params arrive as an array; a single param arrives as a
 * string, optionally comma-separated.
 */
function fromQueryList(value: unknown): unknown {
    if (value === undefined) { return undefined }

    const parts = Array.isArray(value) ? value : [value]

    return parts.flatMap(part => (typeof part === 'string' ? part.split(',') : [part]))
        .map(part => (typeof part === 'string' ? part.trim() : part))
        .filter(part => part !== '')
}

const queryLimit = z.preprocess(fromQueryNumber, limitSchema.optional())
const queryOffset = z.preprocess(fromQueryNumber, offsetSchema.optional())

/** REST query for /api/healthcare-professionals. */
export const professionalsQuerySchema = z.object({
    limit: queryLimit,
    offset: queryOffset,
    spokenLanguages: z.preprocess(fromQueryList, languageCodesSchema.optional()),
    specialties: z.preprocess(fromQueryList, specialtyCodesSchema.optional()),
    degrees: z.preprocess(fromQueryList, degreeCodesSchema.optional())
})

/** REST query for /api/facilities. */
export const facilitiesQuerySchema = z.object({
    limit: queryLimit,
    offset: queryOffset,
    nameEn: nameSchema.optional(),
    nameJa: nameSchema.optional(),
    healthcareProfessionalName: nameSchema.optional(),
    prefecture: prefectureSchema.optional(),
    spokenLanguages: z.preprocess(fromQueryList, languageCodesSchema.optional()),
    specialties: z.preprocess(fromQueryList, specialtyCodesSchema.optional())
})

/** The names of the fields that failed, for a short error message. */
export function invalidFields(error: z.ZodError): string[] {
    return [...new Set(error.issues.map(issue => issue.path.map(String).join('.')))]
}
