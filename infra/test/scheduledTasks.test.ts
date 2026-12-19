import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { PATIENT_NOTICES_TASK } from '../lib/scheduledTasks.js'

describe('scheduled tasks', () => {
    it('sends the API the patient notice task name the API listens for', () => {
        const server = readFileSync(new URL('../../apps/server/src/scheduledTask.ts', import.meta.url), 'utf8')
        assert.ok(server.includes(`export const PATIENT_NOTICES_TASK = '${PATIENT_NOTICES_TASK}'`))
    })
})
