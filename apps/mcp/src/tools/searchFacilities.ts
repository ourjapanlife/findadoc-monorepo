import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { searchFacilities } from '../core/facilities.js'
import {
    languageCodesSchema,
    limitSchema,
    nameSchema,
    offsetSchema,
    prefectureSchema,
    specialtyCodesSchema
} from '../core/inputSchemas.js'
import { failureResult, jsonResult } from './toolResult.js'

export function registerSearchFacilities(server: McpServer): void {
    server.registerTool(
        'search_facilities',
        {
            description: 'Search for healthcare facilities (clinics and hospitals) in Japan. '
                + 'Filter by prefecture, spoken language, and specialty in one call, '
                + 'e.g. English-speaking internal medicine in Okinawa. '
                + 'Returns name, address (with city), phone, website, clinic-level languages, '
                + 'the IDs of healthcare professionals at each facility, and verificationStatus. '
                + 'Only CONFIRMED listings were confirmed by a moderator or the clinic; for UNVERIFIED '
                + 'or UNVERIFIED_LOCATION, tell the user to check the details with the clinic. '
                + 'There is no city filter: filter by prefecture and narrow by address.cityEn. '
                + 'Use list_languages and list_specialties for valid filter values.',
            inputSchema: {
                limit: limitSchema.default(10).describe('Number of results to return (1-50)'),
                offset: offsetSchema.default(0).describe('Number of results to skip for pagination'),
                nameEn: nameSchema.optional().describe('Filter by the English facility name (partial match)'),
                nameJa: nameSchema.optional().describe('Filter by the Japanese facility name (partial match)'),
                healthcareProfessionalName: nameSchema.optional()
                    .describe('Filter to facilities that have a healthcare professional matching this name'),
                prefecture: prefectureSchema.optional()
                    .describe('Filter by prefecture: English key (e.g. "Okinawa") or Japanese name (e.g. "沖縄県")'),
                spokenLanguages: languageCodesSchema.optional()
                    .describe('Only facilities where these languages are supported (e.g. "en_US"). Use list_languages'),
                specialties: specialtyCodesSchema.optional()
                    .describe('Only facilities with a professional in all of these specialties (e.g. "INTERNAL_MEDICINE")')
            }
        },
        async params => {
            try {
                return jsonResult(await searchFacilities(params))
            } catch (error) {
                return failureResult('search facilities', error)
            }
        }
    )
}
