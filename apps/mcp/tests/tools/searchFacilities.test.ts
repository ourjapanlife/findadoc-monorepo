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
import { UPSTREAM_ERROR_MESSAGE } from '../../src/core/upstreamError.js'

const mockRequest = vi.mocked(gqlClient.request)

describe('search_facilities', () => {
    let client: Client

    beforeEach(async () => {
        vi.clearAllMocks()

        const server = createServer()
        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()

        await server.connect(serverTransport)

        client = new Client({ name: 'test-client', version: '1.0.0' })
        await client.connect(clientTransport)
    })

    it('should return results with default filters', async () => {
        mockRequest.mockResolvedValueOnce({
            facilities: [
                {
                    id: 'f-1',
                    nameEn: 'A-ONE Dental Clinic',
                    nameJa: 'A-ONE 歯科',
                    contact: { phone: '03-0000-0000', website: null, address: {} },
                    healthcareProfessionalIds: ['hp-1']
                }
            ],
            facilitiesTotalCount: 1
        })

        const result = await client.callTool({ name: 'search_facilities', arguments: {} })
        const parsed = JSON.parse((result.content as Array<{ text: string }>)[0].text)

        expect(parsed.totalCount).toBe(1)
        expect(parsed.results).toHaveLength(1)
        expect(mockRequest).toHaveBeenCalledWith(expect.anything(), { filters: { limit: 10, offset: 0 } })
    })

    it('should pass optional filters to the query', async () => {
        mockRequest.mockResolvedValueOnce({ facilities: [], facilitiesTotalCount: 0 })

        await client.callTool({
            name: 'search_facilities',
            arguments: { limit: 5, offset: 10, nameEn: 'Dental', healthcareProfessionalName: 'Yamada' }
        })

        expect(mockRequest).toHaveBeenCalledWith(expect.anything(), {
            filters: { limit: 5, offset: 10, nameEn: 'Dental', healthcareProfessionalName: 'Yamada' }
        })
    })

    it('passes prefecture, language, and specialty filters to the query', async () => {
        mockRequest.mockResolvedValueOnce({ facilities: [], facilitiesTotalCount: 0 })

        await client.callTool({
            name: 'search_facilities',
            arguments: { prefecture: 'Okinawa', spokenLanguages: ['en_US'], specialties: ['INTERNAL_MEDICINE'] }
        })

        expect(mockRequest).toHaveBeenCalledWith(expect.anything(), {
            filters: {
                limit: 10,
                offset: 0,
                prefecture: 'Okinawa',
                spokenLanguages: ['en_US'],
                specialties: ['INTERNAL_MEDICINE']
            }
        })
    })

    it('omits empty language and specialty lists', async () => {
        mockRequest.mockResolvedValueOnce({ facilities: [], facilitiesTotalCount: 0 })

        await client.callTool({
            name: 'search_facilities',
            arguments: { prefecture: '沖縄県', spokenLanguages: [], specialties: [] }
        })

        expect(mockRequest).toHaveBeenCalledWith(expect.anything(), {
            filters: { limit: 10, offset: 0, prefecture: '沖縄県' }
        })
    })

    it('rejects more than five languages', async () => {
        const result = await client.callTool({
            name: 'search_facilities',
            arguments: { spokenLanguages: ['en_US', 'ja_JP', 'zh_CN', 'ko_KR', 'vi_VN', 'fr_FR'] }
        })

        expect(result.isError).toBe(true)
        expect(mockRequest).not.toHaveBeenCalled()
    })

    it.each([
        ['an over-long English name', { nameEn: 'a'.repeat(129) }],
        ['an over-long Japanese name', { nameJa: 'あ'.repeat(129) }],
        ['an over-long professional name', { healthcareProfessionalName: 'a'.repeat(129) }],
        ['a fractional limit', { limit: 2.5 }],
        ['a fractional offset', { offset: 1.5 }]
    ])('rejects %s', async (label, args) => {
        const result = await client.callTool({ name: 'search_facilities', arguments: args })

        expect(result.isError, label).toBe(true)
        expect(mockRequest).not.toHaveBeenCalled()
    })

    it('asks for verificationStatus and says what it means', async () => {
        mockRequest.mockResolvedValueOnce({ facilities: [], facilitiesTotalCount: 0 })

        await client.callTool({ name: 'search_facilities', arguments: {} })
        const { tools } = await client.listTools()

        expect(String(mockRequest.mock.calls[0][0])).toContain('verificationStatus')
        expect(tools.find(tool => tool.name === 'search_facilities')?.description).toContain('UNVERIFIED')
    })

    it('should return an error when the GraphQL request fails', async () => {
        mockRequest.mockRejectedValueOnce(new Error('Connection refused'))

        const result = await client.callTool({ name: 'search_facilities', arguments: {} })

        expect(result.isError).toBe(true)
        expect((result.content as Array<{ text: string }>)[0].text)
            .toBe(`Failed to search facilities: ${UPSTREAM_ERROR_MESSAGE}`)
    })
})
