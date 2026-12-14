import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { searchHealthcareProfessionals } from '../core/professionals.js'
import {
    degreeCodesSchema,
    languageCodesSchema,
    limitSchema,
    offsetSchema,
    specialtyCodesSchema
} from '../core/inputSchemas.js'
import { failureResult, jsonResult } from './toolResult.js'

export function registerSearchHealthcareProfessionals(server: McpServer): void {
    server.registerTool(
        'search_healthcare_professionals',
        {
            description: 'Search for healthcare professionals in Japan. Returns names, specialties, spoken languages, degrees, and associated facility IDs. Japanese public insurance is on the facility.',
            inputSchema: {
                limit: limitSchema.default(10).describe('Number of results to return (1-50)'),
                offset: offsetSchema.default(0).describe('Number of results to skip for pagination'),
                spokenLanguages: languageCodesSchema.optional()
                    .describe('Filter by spoken languages (e.g. "en_US", "ja_JP"). Use list_languages for valid values'),
                specialties: specialtyCodesSchema.optional()
                    .describe('Filter by medical specialties (e.g. "GENERAL_MEDICINE", "PEDIATRICS", "INTERNAL_MEDICINE"). Use list_specialties for valid values'),
                degrees: degreeCodesSchema.optional().describe('Filter by degrees (e.g. "MD", "DO", "PhD")')
            }
        },
        async params => {
            try {
                return jsonResult(await searchHealthcareProfessionals(params))
            } catch (error) {
                return failureResult('search healthcare professionals', error)
            }
        }
    )
}
