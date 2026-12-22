import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { getHealthcareProfessional } from '../core/professionals.js'
import { idSchema } from '../core/inputSchemas.js'
import { errorResult, failureResult, jsonResult } from './toolResult.js'

export function registerGetHealthcareProfessional(server: McpServer): void {
    server.registerTool(
        'get_healthcare_professional',
        {
            description: 'Get full details for a single healthcare professional in Japan by their ID. Typically called after search_healthcare_professionals. Returns names, specialties, spoken languages, degrees, associated facility IDs, and any additional info for patients.',
            inputSchema: {
                professionalId: idSchema.describe('The unique ID of the healthcare professional (UUID)')
            }
        },
        async ({ professionalId }) => {
            try {
                const professional = await getHealthcareProfessional(professionalId)

                if (!professional) {
                    return errorResult(`No healthcare professional found with ID "${professionalId}".`)
                }

                return jsonResult(professional)
            } catch (error) {
                return failureResult('get healthcare professional', error)
            }
        }
    )
}
