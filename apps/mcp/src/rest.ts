import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { SpecialtyCategory } from '@findadoc/graphql'
import { searchHealthcareProfessionals, getHealthcareProfessional } from './core/professionals.js'
import { searchFacilities, getFacility } from './core/facilities.js'
import { listSpecialties, listLanguages } from './core/taxonomy.js'
import { facilitiesQuerySchema, idSchema, invalidFields, professionalsQuerySchema } from './core/inputSchemas.js'
import { classifyUpstreamError, invalidInputMessage, upstreamFailureMessage } from './core/upstreamError.js'

// REST + OpenAPI layer for clients that use REST Actions rather than MCP
// (e.g. ChatGPT custom GPTs). These routes are thin wrappers over the same
// core functions the MCP tools use — the GraphQL queries are not duplicated.

/** `true` or `false`; missing is false. Anything else is null, which the route refuses. */
function toBoolean(value: unknown): boolean | null {
    if (value === undefined || value === 'false') { return false }
    if (value === 'true') { return true }

    return null
}

const SPECIALTY_CATEGORIES = new Set<string>(Object.values(SpecialtyCategory))

function isSpecialtyCategory(value: unknown): value is SpecialtyCategory {
    return typeof value === 'string' && SPECIALTY_CATEGORIES.has(value)
}

function fail(reply: FastifyReply, status: number, message: string): { error: string } {
    reply.code(status)

    return { error: message }
}

/** An API failure as 400 or 502. The upstream message holds the request and response, so it is not sent. */
function failUpstream(reply: FastifyReply, error: unknown): { error: string } {
    const failure = classifyUpstreamError(error)

    return fail(reply, failure.status === 404 ? 502 : failure.status, upstreamFailureMessage(failure))
}

/** The `:id` path parameter when it is a UUID, otherwise null. */
function pathId(params: unknown): string | null {
    const id = typeof params === 'object' && params !== null && 'id' in params ? params.id : undefined
    const parsed = idSchema.safeParse(id)

    return parsed.success ? parsed.data : null
}

export async function registerRestRoutes(app: FastifyInstance): Promise<void> {
    app.get('/api/healthcare-professionals', async (req, reply) => {
        const query = professionalsQuerySchema.safeParse(req.query)

        if (!query.success) { return fail(reply, 400, invalidInputMessage(invalidFields(query.error))) }

        try {
            return await searchHealthcareProfessionals(query.data)
        } catch (error) {
            return failUpstream(reply, error)
        }
    })

    app.get('/api/healthcare-professionals/:id', async (req, reply) => {
        const id = pathId(req.params)

        if (id === null) { return fail(reply, 400, invalidInputMessage(['id'])) }

        try {
            const professional = await getHealthcareProfessional(id)

            if (!professional) { return fail(reply, 404, `No healthcare professional found with ID "${id}".`) }

            return professional
        } catch (error) {
            return failUpstream(reply, error)
        }
    })

    app.get('/api/facilities', async (req, reply) => {
        const query = facilitiesQuerySchema.safeParse(req.query)

        if (!query.success) { return fail(reply, 400, invalidInputMessage(invalidFields(query.error))) }

        try {
            return await searchFacilities(query.data)
        } catch (error) {
            return failUpstream(reply, error)
        }
    })

    app.get('/api/facilities/:id', async (req, reply) => {
        const id = pathId(req.params)

        if (id === null) { return fail(reply, 400, invalidInputMessage(['id'])) }

        try {
            const facility = await getFacility(id)

            if (!facility) { return fail(reply, 404, `No facility found with ID "${id}".`) }

            return facility
        } catch (error) {
            return failUpstream(reply, error)
        }
    })

    app.get('/api/specialties', async (req, reply) => {
        const { category } = req.query as Record<string, unknown>

        if (category !== undefined && !isSpecialtyCategory(category)) {
            return fail(reply, 400, 'category must be a SpecialtyCategory code, such as MENTAL_HEALTH.')
        }

        try {
            return await listSpecialties(category)
        } catch (error) {
            return failUpstream(reply, error)
        }
    })

    app.get('/api/languages', async (req, reply) => {
        const includeUnpublished = toBoolean((req.query as Record<string, unknown>).includeUnpublished)

        if (includeUnpublished === null) {
            return fail(reply, 400, 'includeUnpublished must be true or false.')
        }

        try {
            return await listLanguages(includeUnpublished)
        } catch (error) {
            return failUpstream(reply, error)
        }
    })

    // Serve the OpenAPI manifest so ChatGPT (and other OpenAPI clients) can
    // import it directly from the running server.
    // OPENAPI_PATH is set where the file is bundled elsewhere, such as the Lambda.
    const openapiPath = process.env.OPENAPI_PATH ?? fileURLToPath(new URL('../openapi.yaml', import.meta.url))

    app.get('/openapi.yaml', async (req, reply) => {
        try {
            const yaml = await readFile(openapiPath, 'utf8')

            reply.header('Content-Type', 'application/yaml')

            return yaml
        } catch {
            return fail(reply, 500, 'Could not read the OpenAPI manifest.')
        }
    })
}
