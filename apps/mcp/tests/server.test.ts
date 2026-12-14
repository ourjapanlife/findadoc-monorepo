import { describe, it, expect, beforeEach, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { readFileSync } from 'node:fs'
import { createServer } from '../src/server.js'

vi.mock('../src/graphql.js', () => ({
    gqlClient: {
        request: vi.fn()
    }
}))

describe('findadoc-mcp server', () => {
    let client: Client

    beforeEach(async () => {
        vi.clearAllMocks()

        const server = createServer()
        const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()

        await server.connect(serverTransport)

        client = new Client({ name: 'test-client', version: '1.0.0' })
        await client.connect(clientTransport)
    })

    it('names itself with the official logo from findadoc.jp', () => {
        const info = client.getServerVersion()

        expect(info?.title).toBe('Find a Doc, Japan')
        expect(info?.websiteUrl).toBe('https://www.findadoc.jp')
        expect(info?.icons?.map(icon => icon.src)).toEqual([
            'https://www.findadoc.jp/findadoc-logo.png',
            'https://www.findadoc.jp/favicon.svg'
        ])
    })

    it('matches the server card that www.findadoc.jp publishes', () => {
        const cardUrl = new URL('../../web/public/.well-known/mcp/server-card.json', import.meta.url)
        const card = JSON.parse(readFileSync(cardUrl, 'utf8')) as {
            serverInfo: Record<string, unknown>
            capabilities: Record<string, unknown>
        }
        const info = client.getServerVersion()

        expect(card.serverInfo.name).toBe(info?.name)
        expect(card.serverInfo.version).toBe(info?.version)
        expect(card.serverInfo.title).toBe(info?.title)
        expect(card.capabilities).toEqual(client.getServerCapabilities())
    })

    it('should list available tools', async () => {
        const result = await client.listTools()

        expect(result.tools).toHaveLength(7)

        const toolNames = result.tools.map((t: { name: string }) => t.name)

        expect(toolNames).toContain('healthcheck')
        expect(toolNames).toContain('search_healthcare_professionals')
        expect(toolNames).toContain('search_facilities')
        expect(toolNames).toContain('get_facility')
        expect(toolNames).toContain('get_healthcare_professional')
        expect(toolNames).toContain('list_specialties')
        expect(toolNames).toContain('list_languages')
    })
})
