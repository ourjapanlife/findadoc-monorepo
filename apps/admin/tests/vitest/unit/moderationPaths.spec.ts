import { describe, expect, it } from 'vitest'
import { moderationFacilityPath, moderationHealthcareProfessionalPath } from '~/utils/moderationUtils'

describe('moderation edit paths', () => {
    it('opens a facility on its own admin route', () => {
        expect(moderationFacilityPath('f1')).toBe('/facilities/f1')
    })

    it('opens a healthcare professional on its own admin route', () => {
        expect(moderationHealthcareProfessionalPath('p1')).toBe('/healthcare-professionals/p1')
    })
})
