import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isTestingModeValue } from '../utils/testingMode'

const DEPLOY_WORKFLOW = fileURLToPath(new URL('../../../.github/workflows/clinics.yml', import.meta.url))

describe('clinics testing mode', () => {
    it('turns on only for the value true', () => {
        expect(isTestingModeValue('true')).toBe(true)
        expect(isTestingModeValue(true)).toBe(true)
        for (const value of [undefined, null, '', 'false', '1', 'TRUE', false]) {
            expect(isTestingModeValue(value)).toBe(false)
        }
    })

    it('is never set by the workflow that builds and deploys the clinics app', () => {
        expect(readFileSync(DEPLOY_WORKFLOW, 'utf8')).not.toMatch(/IS_TESTING_MODE/)
    })
})
