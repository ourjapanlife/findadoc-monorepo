import { describe, expect, it } from 'vitest'
import { buildFacilityUpdatePatch } from '../src/services/facilityService.js'

describe('buildFacilityUpdatePatch names', () => {
    it('stores a clinic name without the spaces around it', () => {
        const patch = buildFacilityUpdatePatch({ nameEn: ' IS Dental ', nameJa: '　ISデンタル ' })
        expect(patch.name_en).toBe('IS Dental')
        expect(patch.name_ja).toBe('ISデンタル')
    })

    it('leaves a name the edit does not send alone', () => {
        const patch = buildFacilityUpdatePatch({ nameEn: 'Fake Clinic' })
        expect(patch.name_en).toBe('Fake Clinic')
        expect('name_ja' in patch).toBe(false)
    })
})
