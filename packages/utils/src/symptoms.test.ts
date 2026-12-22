import { describe, expect, it } from 'vitest'
import { HIDDEN_SPECIALTIES } from './specialties.js'
import { SYMPTOMS } from './symptoms.js'

describe('SYMPTOMS', () => {
    it('gives each symptom one key', () => {
        const keys = SYMPTOMS.map(entry => entry.key)
        expect(new Set(keys).size).toBe(keys.length)
    })

    it('points every symptom at a department a picker offers', () => {
        for (const entry of SYMPTOMS) {
            expect(entry.specialties.length).toBeGreaterThan(0)
            expect(entry.specialties.some(code => HIDDEN_SPECIALTIES.has(code))).toBe(false)
        }
    })

    it('sends chest pain, trouble breathing, and stroke signs to the emergency notice', () => {
        const emergencies = SYMPTOMS.filter(entry => entry.emergency).map(entry => entry.key)
        expect(emergencies).toEqual(['chestPain', 'troubleBreathing', 'strokeSigns'])
    })

    it('sends thoughts of suicide or self-harm to the crisis notice, apart from the 119 / #7119 notice', () => {
        const crisis = SYMPTOMS.filter(entry => entry.crisis)
        expect(crisis.map(entry => entry.key)).toEqual(['suicidalThoughts'])
        expect(crisis.some(entry => entry.emergency)).toBe(false)
    })
})
