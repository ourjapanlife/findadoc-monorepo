import { describe, expect, it } from 'vitest'
import { Locale } from '@findadoc/graphql'
import { splitPersonName } from './personName.js'

describe('splitPersonName', () => {
    it('reads a Latin name as romaji, given name first', () => {
        expect(splitPersonName('Hanako Tanaka')).toEqual({ locale: Locale.EnUs, firstName: 'Hanako', lastName: 'Tanaka' })
    })

    it('keeps a middle name when there are three Latin parts', () => {
        expect(splitPersonName('Hanako Rose Tanaka')).toEqual({
            locale: Locale.EnUs,
            firstName: 'Hanako',
            middleName: 'Rose',
            lastName: 'Tanaka'
        })
    })

    it('reads "Family, Given" family name first', () => {
        expect(splitPersonName('Tanaka, Hanako')).toEqual({ locale: Locale.EnUs, firstName: 'Hanako', lastName: 'Tanaka' })
    })

    it('drops a leading Dr. and extra spaces', () => {
        expect(splitPersonName('  Dr.  Hanako   Tanaka ')).toEqual({
            locale: Locale.EnUs,
            firstName: 'Hanako',
            lastName: 'Tanaka'
        })
    })

    it('reads a Japanese name family name first, with a full-width space and an honorific', () => {
        expect(splitPersonName('田中　花子先生')).toEqual({ locale: Locale.JaJp, lastName: '田中', firstName: '花子' })
    })

    it('leaves a Japanese name without a space for the moderator', () => {
        expect(splitPersonName('田中花子')).toBeNull()
    })

    it('leaves mixed scripts, one word, and long names for the moderator', () => {
        expect(splitPersonName('Hanako 田中')).toBeNull()
        expect(splitPersonName('Hanako')).toBeNull()
        expect(splitPersonName('A B C D')).toBeNull()
        expect(splitPersonName('')).toBeNull()
        expect(splitPersonName('Tanaka, Hanako, MD')).toBeNull()
    })

    it('leaves a name with a degree or a dot for the moderator instead of guessing', () => {
        expect(splitPersonName('Hanako Tanaka MD')).toBeNull()
        expect(splitPersonName('Hanako Tanaka PhD')).toBeNull()
        expect(splitPersonName('Tanaka, Hanako MD')).toBeNull()
        expect(splitPersonName('Dr.Hanako Tanaka')).toBeNull()
        expect(splitPersonName('Hanako Q. Tanaka')).toBeNull()
    })
})
