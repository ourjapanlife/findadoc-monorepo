import { describe, it, expect, beforeEach, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createServer } from '../../src/server.js'

vi.mock('../../src/graphql.js', () => ({
    gqlClient: {
        request: vi.fn()
    }
}))

import { gqlClient } from '../../src/graphql.js'
import { FACILITY_ID, MISSING_ID, UPSTREAM_SECRET, invalidInputError, notFoundError } from '../apiErrors.js'

const mockRequest = vi.mocked(gqlClient.request)

describe('get_facility', () => {
    let client: Client

    beforeEach(async () => {
        vi.clearAllMocks()

        const server = createServer()
        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()

        await server.connect(serverTransport)

        client = new Client({ name: 'test-client', version: '1.0.0' })
        await client.connect(clientTransport)
    })

    it('should return facility details for a valid ID', async () => {
        mockRequest.mockResolvedValueOnce({
            facility: {
                id: FACILITY_ID,
                nameEn: 'A-ONE Dental Clinic',
                nameJa: 'A-ONE 歯科',
                contact: { phone: '03-0000-0000', email: null, website: null, googleMapsUrl: 'https://maps', address: {} },
                mapLatitude: 35,
                mapLongitude: 139,
                healthcareProfessionalIds: ['hp-1'],
                paymentOptions: [],
                verificationStatus: 'UNVERIFIED'
            }
        })

        const result = await client.callTool({ name: 'get_facility', arguments: { facilityId: FACILITY_ID } })
        const parsed = JSON.parse((result.content as Array<{ text: string }>)[0].text)

        expect(parsed.nameEn).toBe('A-ONE Dental Clinic')
        expect(parsed.verificationStatus).toBe('UNVERIFIED')
        expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { id: FACILITY_ID })
        expect(String(mockRequest.mock.calls[0][0])).toContain('verificationStatus')
    })

    it('should return an error when the facility is not found', async () => {
        mockRequest.mockResolvedValueOnce({ facility: null })

        const result = await client.callTool({ name: 'get_facility', arguments: { facilityId: MISSING_ID } })

        expect(result.isError).toBe(true)
        expect((result.content as Array<{ text: string }>)[0].text).toContain('No facility found')
    })

    it('says not found when the API answers NOT_FOUND', async () => {
        mockRequest.mockRejectedValueOnce(notFoundError())

        const result = await client.callTool({ name: 'get_facility', arguments: { facilityId: MISSING_ID } })
        const text = (result.content as Array<{ text: string }>)[0].text

        expect(result.isError).toBe(true)
        expect(text).toBe(`No facility found with ID "${MISSING_ID}".`)
    })

    it('refuses an id that is not a UUID without calling the API', async () => {
        const result = await client.callTool({ name: 'get_facility', arguments: { facilityId: 'not-a-uuid' } })

        expect(result.isError).toBe(true)
        expect(mockRequest).not.toHaveBeenCalled()
    })

    it('says which field the API refused', async () => {
        mockRequest.mockRejectedValueOnce(invalidInputError('id'))

        const result = await client.callTool({ name: 'get_facility', arguments: { facilityId: FACILITY_ID } })

        expect((result.content as Array<{ text: string }>)[0].text).toBe('Failed to get facility: Invalid input: id.')
    })

    it('tells agents what UNVERIFIED means', async () => {
        const { tools } = await client.listTools()
        const description = tools.find(tool => tool.name === 'get_facility')?.description ?? ''

        expect(description).toContain('verificationStatus')
        expect(description).toContain('UNVERIFIED')
    })

    it('should return an error when the GraphQL request fails', async () => {
        mockRequest.mockRejectedValueOnce(new Error(`Connection refused ${UPSTREAM_SECRET}`))

        const result = await client.callTool({ name: 'get_facility', arguments: { facilityId: FACILITY_ID } })
        const text = (result.content as Array<{ text: string }>)[0].text

        expect(result.isError).toBe(true)
        expect(text).toContain('Failed to get facility')
        expect(text).not.toContain(UPSTREAM_SECRET)
    })
})
