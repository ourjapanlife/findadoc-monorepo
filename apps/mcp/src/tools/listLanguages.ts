import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { listLanguages } from '../core/taxonomy.js'
import { failureResult, jsonResult } from './toolResult.js'

export function registerListLanguages(server: McpServer): void {
    server.registerTool(
        'list_languages',
        {
            description: 'List the spoken languages you can search by in Find a Doc. Each entry has a `code` (e.g. "en_US") to pass to the `spokenLanguages` filter on search_healthcare_professionals, and its name in English, Japanese, and its own language. Codes with `published: true` are the search filters the site offers. Another code is not offered as a filter, but it still matches the few professionals who list it. By default only published codes are listed.',
            inputSchema: {
                includeUnpublished: z.boolean().default(false)
                    .describe('Also list language codes that are not offered as search filters.')
            }
        },
        async ({ includeUnpublished }) => {
            try {
                return jsonResult(await listLanguages(includeUnpublished))
            } catch (error) {
                return failureResult('list languages', error)
            }
        }
    )
}
