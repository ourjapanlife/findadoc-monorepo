import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { getFacility } from '../core/facilities.js'
import { idSchema } from '../core/inputSchemas.js'
import { errorResult, failureResult, jsonResult } from './toolResult.js'

export function registerGetFacility(server: McpServer): void {
    server.registerTool(
        'get_facility',
        {
            description: 'Get full details for a single healthcare facility (clinic or hospital) in Japan by its ID. Typically called after search_facilities. Returns name, address, contact details, location, payment options (an empty list means unknown, not cash only), whether the clinic takes Japanese public health insurance (ACCEPTED, NOT_ACCEPTED, or null when unknown), languages the clinic itself supports (a clinic-level claim, not a promise that every doctor speaks them), opening hours in Japan time (an empty list means unknown; once known, a day with no block is closed), a short visitor note in English and Japanese, the IDs of healthcare professionals at the facility, and verificationStatus. CONFIRMED means a moderator or the clinic confirmed the listing. UNVERIFIED (often a clinic imported from a public list) and UNVERIFIED_LOCATION mean it has not been confirmed: tell the user to check the details with the clinic.',
            inputSchema: {
                facilityId: idSchema.describe('The unique ID of the facility (UUID)')
            }
        },
        async ({ facilityId }) => {
            try {
                const facility = await getFacility(facilityId)

                if (!facility) {
                    return errorResult(`No facility found with ID "${facilityId}".`)
                }

                return jsonResult(facility)
            } catch (error) {
                return failureResult('get facility', error)
            }
        }
    )
}
