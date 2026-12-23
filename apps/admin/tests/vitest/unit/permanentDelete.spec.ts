import { describe, expect, it } from 'vitest'
import { DELETE_CONFIRMATION_WORD, deleteIsConfirmed } from '~/utils/permanentDelete'

describe('deleteIsConfirmed', () => {
    it('accepts the confirmation word, ignoring case and spaces', () => {
        expect(deleteIsConfirmed(DELETE_CONFIRMATION_WORD)).toBe(true)
        expect(deleteIsConfirmed('  delete ')).toBe(true)
    })

    it('refuses anything else', () => {
        expect(deleteIsConfirmed('')).toBe(false)
        expect(deleteIsConfirmed('DELET')).toBe(false)
        expect(deleteIsConfirmed('削除')).toBe(false)
        expect(deleteIsConfirmed('DELETE NOW')).toBe(false)
    })
})
