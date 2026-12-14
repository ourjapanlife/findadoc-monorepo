import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import Fastify, { type FastifyInstance } from 'fastify'
import { FacilityVerificationStatus, SpecialtyCategory } from '@findadoc/graphql'

vi.mock('../src/graphql.js', () => ({
    gqlClient: {
        request: vi.fn()
    }
}))

import { gqlClient } from '../src/graphql.js'
import { registerRestRoutes } from '../src/rest.js'
import { UPSTREAM_ERROR_MESSAGE } from '../src/core/upstreamError.js'
import {
    FACILITY_ID,
    MISSING_ID,
    PROFESSIONAL_ID,
    UPSTREAM_SECRET,
    badEnumError,
    invalidInputError,
    notFoundError
} from './apiErrors.js'

const mockRequest = vi.mocked(gqlClient.request)

// request() is overloaded, so the mock types each call as the one-argument form. The variables are the second.
function variablesOf(call: number): unknown {
    return (mockRequest.mock.calls[call] as unknown[])[1]
}

describe('REST routes', () => {
    let app: FastifyInstance

    beforeEach(async () => {
        vi.clearAllMocks()
        app = Fastify()
        await registerRestRoutes(app)
    })

    it('GET /api/healthcare-professionals returns results and forwards array filters', async () => {
        mockRequest.mockResolvedValueOnce({
            healthcareProfessionals: [{ id: 'hp-1' }],
            healthcareProfessionalsTotalCount: 1
        })

        const res = await app.inject({
            method: 'GET',
            url: '/api/healthcare-professionals?limit=5&spokenLanguages=en_US&specialties=DENTISTRY,PEDIATRICS'
        })

        expect(res.statusCode).toBe(200)
        expect(res.json().totalCount).toBe(1)
        expect(mockRequest).toHaveBeenCalledWith(expect.anything(), {
            filters: { limit: 5, offset: 0, spokenLanguages: ['en_US'], specialties: ['DENTISTRY', 'PEDIATRICS'] }
        })
    })

    it('GET /api/facilities forwards prefecture, language, and specialty filters', async () => {
        mockRequest.mockResolvedValueOnce({ facilities: [{ id: 'f-1' }], facilitiesTotalCount: 1 })

        const res = await app.inject({
            method: 'GET',
            url: '/api/facilities?prefecture=Okinawa&spokenLanguages=en_US&specialties=INTERNAL_MEDICINE'
        })

        expect(res.statusCode).toBe(200)
        expect(res.json().totalCount).toBe(1)
        expect(variablesOf(0)).toEqual({
            filters: {
                limit: 10,
                offset: 0,
                prefecture: 'Okinawa',
                spokenLanguages: ['en_US'],
                specialties: ['INTERNAL_MEDICINE']
            }
        })
    })

    it('GET /api/facilities/:id returns 404 when not found', async () => {
        mockRequest.mockResolvedValueOnce({ facility: null })

        const res = await app.inject({ method: 'GET', url: `/api/facilities/${MISSING_ID}` })

        expect(res.statusCode).toBe(404)
        expect(res.json().error).toContain('No facility found')
    })

    it('GET /api/facilities/:id returns 404 when the API answers NOT_FOUND', async () => {
        mockRequest.mockRejectedValueOnce(notFoundError())

        const res = await app.inject({ method: 'GET', url: `/api/facilities/${MISSING_ID}` })

        expect(res.statusCode).toBe(404)
        expect(res.json()).toEqual({ error: `No facility found with ID "${MISSING_ID}".` })
    })

    it('GET /api/healthcare-professionals/:id returns 404 when the API answers NOT_FOUND', async () => {
        mockRequest.mockRejectedValueOnce(notFoundError())

        const res = await app.inject({ method: 'GET', url: `/api/healthcare-professionals/${MISSING_ID}` })

        expect(res.statusCode).toBe(404)
        expect(res.json().error).toContain('No healthcare professional found')
    })

    it('GET /api/facilities/:id refuses an id that is not a UUID without calling the API', async () => {
        const res = await app.inject({ method: 'GET', url: '/api/facilities/not-a-uuid' })

        expect(res.statusCode).toBe(400)
        expect(res.json()).toEqual({ error: 'Invalid input: id.' })
        expect(mockRequest).not.toHaveBeenCalled()
    })

    it('GET /api/healthcare-professionals/:id refuses an id that is not a UUID', async () => {
        const res = await app.inject({ method: 'GET', url: '/api/healthcare-professionals/not-a-uuid' })

        expect(res.statusCode).toBe(400)
        expect(mockRequest).not.toHaveBeenCalled()
    })

    it('GET /api/facilities/:id returns the facility when found', async () => {
        mockRequest.mockResolvedValueOnce({
            facility: { id: FACILITY_ID, nameEn: 'A-ONE Dental Clinic', verificationStatus: 'UNVERIFIED' }
        })

        const res = await app.inject({ method: 'GET', url: `/api/facilities/${FACILITY_ID}` })

        expect(res.statusCode).toBe(200)
        expect(res.json().nameEn).toBe('A-ONE Dental Clinic')
        expect(res.json().verificationStatus).toBe('UNVERIFIED')
        expect(String(mockRequest.mock.calls[0][0])).toContain('verificationStatus')
    })

    it('GET /api/healthcare-professionals/:id returns the professional when found', async () => {
        mockRequest.mockResolvedValueOnce({ healthcareProfessional: { id: PROFESSIONAL_ID } })

        const res = await app.inject({ method: 'GET', url: `/api/healthcare-professionals/${PROFESSIONAL_ID}` })

        expect(res.statusCode).toBe(200)
        expect(variablesOf(0)).toEqual({ id: PROFESSIONAL_ID })
    })

    it('GET /api/facilities asks for verificationStatus', async () => {
        mockRequest.mockResolvedValueOnce({ facilities: [], facilitiesTotalCount: 0 })

        await app.inject({ method: 'GET', url: '/api/facilities' })

        expect(String(mockRequest.mock.calls[0][0])).toContain('verificationStatus')
    })

    it.each([
        ['/api/healthcare-professionals?limit=1000', 'limit'],
        ['/api/healthcare-professionals?limit=0', 'limit'],
        ['/api/facilities?limit=abc', 'limit'],
        ['/api/facilities?limit=2.5', 'limit'],
        ['/api/facilities?limit=', 'limit'],
        ['/api/facilities?offset=-1', 'offset'],
        ['/api/facilities?offset=100001', 'offset'],
        [`/api/facilities?nameEn=${'a'.repeat(129)}`, 'nameEn'],
        [`/api/facilities?healthcareProfessionalName=${'a'.repeat(129)}`, 'healthcareProfessionalName'],
        [`/api/facilities?prefecture=${'a'.repeat(21)}`, 'prefecture'],
        ['/api/facilities?spokenLanguages=en_US,ja_JP,zh_CN,ko_KR,vi_VN,fr_FR', 'spokenLanguages'],
        ['/api/healthcare-professionals?degrees=MD&degrees=DO&degrees=PhD&degrees=MPH&degrees=DDS&degrees=DMD', 'degrees'],
        [`/api/healthcare-professionals?specialties=${'A'.repeat(41)}`, 'specialties.0']
    ])('refuses %s with 400 without calling the API', async (url, field) => {
        const res = await app.inject({ method: 'GET', url })

        expect(res.statusCode).toBe(400)
        expect(res.json().error).toContain(field)
        expect(mockRequest).not.toHaveBeenCalled()
    })

    it('accepts limit=50 and passes it as an integer', async () => {
        mockRequest.mockResolvedValueOnce({ healthcareProfessionals: [], healthcareProfessionalsTotalCount: 0 })

        const res = await app.inject({ method: 'GET', url: '/api/healthcare-professionals?limit=50&offset=20' })

        expect(res.statusCode).toBe(200)
        expect(variablesOf(0)).toEqual({ filters: { limit: 50, offset: 20 } })
    })

    it('accepts repeated list parameters', async () => {
        mockRequest.mockResolvedValueOnce({ healthcareProfessionals: [], healthcareProfessionalsTotalCount: 0 })

        await app.inject({ method: 'GET', url: '/api/healthcare-professionals?degrees=MD&degrees=PhD' })

        expect(variablesOf(0)).toEqual({ filters: { limit: 10, offset: 0, degrees: ['MD', 'PhD'] } })
    })

    it('returns 400 with the field name when the API refuses a filter', async () => {
        mockRequest.mockRejectedValueOnce(invalidInputError('prefecture'))

        const res = await app.inject({ method: 'GET', url: '/api/facilities?prefecture=Nowhere' })

        expect(res.statusCode).toBe(400)
        expect(res.json()).toEqual({ error: 'Invalid input: prefecture.' })
    })

    it('returns 400 when the API refuses an enum value', async () => {
        mockRequest.mockRejectedValueOnce(badEnumError())

        const res = await app.inject({ method: 'GET', url: '/api/facilities?spokenLanguages=xx_XX' })

        expect(res.statusCode).toBe(400)
        expect(res.body).not.toContain(UPSTREAM_SECRET)
    })

    it('never sends the upstream request or response', async () => {
        for (const error of [notFoundError(), invalidInputError('prefecture'), badEnumError()]) {
            mockRequest.mockRejectedValueOnce(error)

            const res = await app.inject({ method: 'GET', url: '/api/facilities' })

            expect(res.body).not.toContain(UPSTREAM_SECRET)
        }
    })

    it('GET /api/specialties returns specialties and categories with labels', async () => {
        const dentistry = { code: 'DENTISTRY', nameEn: 'Dentist', nameJa: '歯科', categories: ['DENTAL'] }
        const dental = { code: 'DENTAL', nameEn: 'Dental', nameJa: '歯科', specialties: ['DENTISTRY'] }

        mockRequest.mockResolvedValueOnce({ specialties: [dentistry], specialtyCategories: [dental] })

        const res = await app.inject({ method: 'GET', url: '/api/specialties' })

        expect(res.statusCode).toBe(200)
        expect(res.json()).toEqual({ count: 1, specialties: [dentistry], categories: [dental] })
    })

    it('GET /api/specialties filters by category', async () => {
        mockRequest.mockResolvedValueOnce({
            specialties: [
                { code: 'DENTISTRY', nameEn: 'Dentist', nameJa: '歯科', categories: ['DENTAL'] },
                { code: 'PSYCHIATRY', nameEn: 'Psychiatrist', nameJa: '精神科・心療内科', categories: ['MENTAL_HEALTH'] }
            ],
            specialtyCategories: [
                { code: 'DENTAL', nameEn: 'Dental', nameJa: '歯科', specialties: ['DENTISTRY'] },
                { code: 'MENTAL_HEALTH', nameEn: 'Mental Health', nameJa: 'メンタルヘルス', specialties: ['PSYCHIATRY'] }
            ]
        })

        const res = await app.inject({ method: 'GET', url: '/api/specialties?category=MENTAL_HEALTH' })

        expect(res.statusCode).toBe(200)
        expect(res.json().specialties.map((specialty: { code: string }) => specialty.code)).toEqual(['PSYCHIATRY'])
        expect(res.json().categories.map((category: { code: string }) => category.code)).toEqual(['MENTAL_HEALTH'])
    })

    it('GET /api/specialties refuses an unknown category without calling the API', async () => {
        const res = await app.inject({ method: 'GET', url: '/api/specialties?category=NOPE' })

        expect(res.statusCode).toBe(400)
        expect(mockRequest).not.toHaveBeenCalled()
    })

    it('GET /api/languages asks for published languages unless includeUnpublished is true', async () => {
        mockRequest.mockResolvedValue({ languages: [] })

        expect((await app.inject({ method: 'GET', url: '/api/languages' })).statusCode).toBe(200)
        expect(variablesOf(0)).toEqual({ publishedOnly: true })

        await app.inject({ method: 'GET', url: '/api/languages?includeUnpublished=true' })
        expect(variablesOf(1)).toEqual({ publishedOnly: false })
    })

    it('GET /api/languages refuses an includeUnpublished that is not true or false', async () => {
        const res = await app.inject({ method: 'GET', url: '/api/languages?includeUnpublished=yes' })

        expect(res.statusCode).toBe(400)
        expect(mockRequest).not.toHaveBeenCalled()
    })

    it('returns 502 with a fixed message when the upstream GraphQL call fails', async () => {
        mockRequest.mockRejectedValueOnce(new Error('Connection refused'))

        const res = await app.inject({ method: 'GET', url: '/api/languages' })

        expect(res.statusCode).toBe(502)
        expect(res.json().error).toBe(UPSTREAM_ERROR_MESSAGE)
    })

    it('lists every SpecialtyCategory in the OpenAPI category parameter', () => {
        // ChatGPT Actions refuse a value missing from the enum, and the YAML is written by hand.
        const yaml = readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8')
        const listed = /name: category[\s\S]*?enum: \[([^\]]+)\]/u.exec(yaml)?.[1]

        expect(listed?.split(',').map(code => code.trim()).sort()).toEqual(Object.values(SpecialtyCategory).sort())
    })

    it('lets the OpenAPI PersonName.middleName be null, as the API returns it', () => {
        const yaml = readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8')

        expect(yaml).toMatch(/middleName:\s+type: \['string', 'null'\]/u)
    })

    it('lists every FacilityVerificationStatus in the OpenAPI VerificationStatus enum', () => {
        const yaml = readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8')
        const listed = /VerificationStatus:\s+type: string\s+enum: \[([^\]]+)\]/u.exec(yaml)?.[1]

        expect(listed?.split(',').map(code => code.trim().replace(/'/gu, '')).sort())
            .toEqual(Object.values(FacilityVerificationStatus).sort())
    })

    it('serves the OpenAPI manifest', async () => {
        const res = await app.inject({ method: 'GET', url: '/openapi.yaml' })

        expect(res.statusCode).toBe(200)
        expect(res.headers['content-type']).toContain('yaml')
        expect(res.body).toContain('openapi: 3.1.0')
    })
})
