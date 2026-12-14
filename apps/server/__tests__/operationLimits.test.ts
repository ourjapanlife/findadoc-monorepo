import { describe, expect, it } from 'vitest'
import { buildASTSchema, buildSchema, getIntrospectionQuery, parse, specifiedRules, validate, type GraphQLSchema } from 'graphql'
import loadSchema from '../src/schema.js'
import { ErrorCode } from '../src/result.js'
import { OPERATION_LIMITS, operationLimitsRule } from '../src/validation/operationLimits.js'

let schema: GraphQLSchema | undefined

function errorsFor(query: string) {
    // Built on first use, after the test setup has started the logger that loadSchema writes to.
    schema ??= buildASTSchema(loadSchema())
    return validate(schema, parse(query), [...specifiedRules, operationLimitsRule])
}

const tooLarge = { extensions: { errors: [{ field: 'operation', errorCode: ErrorCode.OPERATION_TOO_LARGE, httpStatus: 400 }] } }

describe('operation limits', () => {
    it('lets a page of facilities with their count and professionals through', () => {
        expect(errorsFor(`query {
            facilities(filters: { limit: 100 }) { id nameEn contact { address { addressLine1En } } }
            facilitiesTotalCount(filters: {})
            healthcareProfessionals(filters: { limit: 100 }) { id names { firstName lastName } }
        }`)).toEqual([])
    })

    it('lets moderation look up fifty facilities by id under aliases', () => {
        const fields = Array.from({ length: 50 }, (_, index) =>
            `f${index}: facility(id: "00000000-0000-0000-0000-00000000000${index % 10}") { id nameEn }`)

        expect(errorsFor(`query { ${fields.join('\n')} }`)).toEqual([])
    })

    it('lets the standard introspection query through, so local tools keep working', () => {
        expect(errorsFor(getIntrospectionQuery())).toEqual([])
    })

    it('refuses the same list field twice under aliases', () => {
        const errors = errorsFor(`query {
            a: facilities(filters: { limit: 1000 }) { id }
            b: facilities(filters: { limit: 1000, offset: 1000 }) { id }
        }`)

        expect(errors).toHaveLength(1)
        expect(errors[0]).toMatchObject(tooLarge)
    })

    it('refuses more root fields than the cap', () => {
        const fields = Array.from({ length: OPERATION_LIMITS.rootFields + 1 }, () => '__typename')

        expect(errorsFor(`query { ${fields.join(' ')} }`)[0]).toMatchObject(tooLarge)
    })

    it('refuses more aliases than the cap, nested ones included', () => {
        const aliases = Array.from({ length: OPERATION_LIMITS.aliases + 1 }, (_, index) => `n${index}: nameEn`)

        expect(errorsFor(`query { facilities(filters: {}) { ${aliases.join(' ')} } }`)[0]).toMatchObject(tooLarge)
    })

    it('counts root fields spread from a fragment', () => {
        const fields = Array.from({ length: OPERATION_LIMITS.rootFields + 1 }, () => '__typename')

        expect(errorsFor(`query { ...Root } fragment Root on Query { ${fields.join(' ')} }`)[0]).toMatchObject(tooLarge)
    })

    it('refuses a query nested deeper than the cap, and stops at a fragment cycle', () => {
        // The directory schema has no type that nests itself, so a small one shows the depth rule.
        const nestedSchema = buildSchema('type Node { child: Node, name: String } type Query { node: Node }')
        const nestedQuery = (levels: number) =>
            `query { node { ${'child { '.repeat(levels)}name${' }'.repeat(levels)} } }`
        const nestedErrors = (query: string) => validate(nestedSchema, parse(query), [operationLimitsRule])

        expect(nestedErrors(nestedQuery(OPERATION_LIMITS.depth - 1))).toEqual([])
        expect(nestedErrors(nestedQuery(OPERATION_LIMITS.depth))[0]).toMatchObject(tooLarge)
        expect(nestedErrors('query { node { ...A } } fragment A on Node { child { ...A } }')).toEqual([])
    })

    it('measures fragments spread many times in linear time and counts every spread', () => {
        const levels = 30
        const fragments = Array.from({ length: levels }, (_, index) =>
            `fragment F${index} on Query { ...F${index + 1} ...F${index + 1} }`)
        const query = `query { ...F0 } ${fragments.join(' ')} fragment F${levels} on Query { __typename }`
        const started = performance.now()
        const errors = validate(schema ??= buildASTSchema(loadSchema()), parse(query), [operationLimitsRule])

        expect(performance.now() - started).toBeLessThan(1000)
        expect(errors[0]).toMatchObject(tooLarge)
    })

    it('checks each of many operations in one document in linear time', () => {
        const operations = Array.from({ length: 20000 }, (_, index) => `query Q${index} { __typename }`)
        const fields = Array.from({ length: OPERATION_LIMITS.rootFields + 1 }, () => '__typename')
        const document = parse(`${operations.join(' ')} query Big { ...Root } fragment Root on Query { ${fields.join(' ')} }`)
        schema ??= buildASTSchema(loadSchema())
        const started = performance.now()
        const errors = validate(schema, document, [operationLimitsRule])

        expect(performance.now() - started).toBeLessThan(1000)
        expect(errors).toHaveLength(1)
        expect(errors[0]).toMatchObject(tooLarge)
    })

    it('lets a fragment spread twice under different parents through', () => {
        expect(errorsFor(`query {
            facilities(filters: { limit: 10 }) { ...Names }
            healthcareProfessionals(filters: { limit: 10 }) { facilityIds }
            facility(id: "00000000-0000-0000-0000-000000000001") { ...Names }
        } fragment Names on Facility { id nameEn nameJa }`)).toEqual([])
    })
})
