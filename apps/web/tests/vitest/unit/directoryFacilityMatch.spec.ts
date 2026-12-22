import { describe, expect, it } from 'vitest'
import type { Facility } from '@findadoc/graphql'
import { matchDirectoryFacilities } from '~/utils/directoryFacilityMatch'

function facility(id: string, nameEn: string, nameJa: string): Facility {
    return { id, nameEn, nameJa } as Facility
}

const directory = [
    facility('1', 'Minato Sakura Clinic', '港さくらクリニック'),
    facility('2', 'Sakura Dental', 'さくら歯科'),
    facility('3', 'Hoshi Hospital', '星病院')
]

describe('matchDirectoryFacilities', () => {
    it('lists names that start with the text before names that only contain it', () => {
        expect(matchDirectoryFacilities(directory, 'sakura').map(match => match.id)).toEqual(['2', '1'])
    })

    it('matches the Japanese name, ignoring full-width letters and spaces', () => {
        expect(matchDirectoryFacilities(directory, '星\u3000病院').map(match => match.id)).toEqual(['3'])
        expect(matchDirectoryFacilities(directory, 'ＨＯＳＨＩ').map(match => match.id)).toEqual(['3'])
    })

    it('does not search for a single character', () => {
        expect(matchDirectoryFacilities(directory, 's')).toEqual([])
    })

    it('stops at the limit', () => {
        const many = Array.from({ length: 20 }, (_, index) => facility(`${index}`, `Clinic ${index}`, ''))

        expect(matchDirectoryFacilities(many, 'clinic', 8)).toHaveLength(8)
    })
})
