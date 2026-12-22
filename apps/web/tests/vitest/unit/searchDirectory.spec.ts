import { describe, expect, it } from 'vitest'
import { Locale, Specialty, SpecialtyCategory, type Facility, type HealthcareProfessional } from '@findadoc/graphql'
import { buildSearchQuery,
    facilityEmail,
    facilityMapsUrl,
    facilityPhone,
    facilityPhoneHref,
    facilityWebsiteLabel,
    facilityWebsiteUrl,
    filterDirectory,
    hasActiveFilters,
    parseSearchQuery,
    sameSearchQueryState } from '@findadoc/web-base/utils/searchDirectory'
import { normalizePhoneInput, validatePhoneNumber } from '@findadoc/web-base/utils/formValidations'

function facility(
    id: string,
    professionalIds: string[],
    address: Partial<Facility['contact']['address']> = {},
    supportedLanguages: Locale[] = []
): Facility {
    return {
        id,
        nameEn: id,
        nameJa: id,
        healthcareProfessionalIds: professionalIds,
        supportedLanguages,
        contact: {
            address: { cityEn: 'Shibuya', cityJa: '渋谷', prefectureEn: 'Tokyo', prefectureJa: '東京都', ...address }
        }
    } as unknown as Facility
}

function professional(id: string, specialties: Specialty[], spokenLanguages: Locale[]): HealthcareProfessional {
    return { id, specialties, spokenLanguages, names: [], degrees: [], facilityIds: [] } as unknown as HealthcareProfessional
}

const dentistEn = professional('p1', [Specialty.Dentistry], [Locale.EnUs, Locale.JaJp])
const gpJa = professional('p2', [Specialty.InternalMedicine], [Locale.JaJp])
const derm = professional('p3', [Specialty.Dermatology, Specialty.Dentistry], [Locale.FrFr])

const facilities = [
    facility('tokyo-clinic', ['p1', 'p2']),
    facility('osaka-clinic', ['p3'], { cityEn: 'Kita', cityJa: '北', prefectureEn: 'Osaka', prefectureJa: '大阪府' }),
    facility('empty-clinic', [])
]
const professionals = [dentistEn, gpJa, derm]

describe('filterDirectory', () => {
    it('returns every facility when nothing is selected, a clinic with no listed doctor included (#21)', () => {
        const results = filterDirectory(facilities, professionals, {})

        expect(results.map(result => result.id)).toEqual(['tokyo-clinic', 'osaka-clinic', 'empty-clinic'])
        expect(results[0]?.healthcareProfessionals.map(hp => hp.id)).toEqual(['p1', 'p2'])
        expect(results[2]?.healthcareProfessionals).toEqual([])
    })

    it('lists clinics with a doctor before clinics with none', () => {
        const results = filterDirectory([facility('no-doctor', []), facility('with-doctor', ['p1'])], professionals, {})

        expect(results.map(result => result.id)).toEqual(['with-doctor', 'no-doctor'])
    })

    it('matches a language on the clinic itself when no doctor is listed', () => {
        const english = facility('english-clinic', [], {}, [Locale.EnUs, Locale.JaJp])
        const japanese = facility('japanese-clinic', [], {}, [Locale.JaJp])

        expect(filterDirectory([english, japanese], professionals, { languages: [Locale.EnUs] }).map(r => r.id))
            .toEqual(['english-clinic'])
        expect(filterDirectory([english, japanese], professionals, { languages: [Locale.EnUs, Locale.FrFr] }))
            .toEqual([])
    })

    it('needs a matching doctor for a specialty, so clinic languages do not count there', () => {
        const english = facility('english-clinic', [], {}, [Locale.EnUs])

        expect(filterDirectory([english], professionals, { specialties: [Specialty.Dentistry] })).toEqual([])
        expect(filterDirectory([english], professionals, {
            specialties: [Specialty.Dentistry],
            languages: [Locale.EnUs]
        })).toEqual([])
    })

    it('keeps only professionals matching the specialty, and drops facilities left with none', () => {
        const results = filterDirectory(facilities, professionals, { specialties: [Specialty.Dentistry] })

        expect(results.map(result => result.id)).toEqual(['tokyo-clinic', 'osaka-clinic'])
        expect(results[0]?.healthcareProfessionals.map(hp => hp.id)).toEqual(['p1'])
    })

    it('combines specialty and language', () => {
        const results = filterDirectory(facilities, professionals, {
            specialties: [Specialty.Dentistry],
            languages: [Locale.EnUs]
        })

        expect(results.map(result => result.id)).toEqual(['tokyo-clinic'])
    })

    it('filters by prefecture in either language', () => {
        expect(filterDirectory(facilities, professionals, { prefecture: 'Osaka' }).map(r => r.id)).toEqual(['osaka-clinic'])
        expect(filterDirectory(facilities, professionals, { prefecture: '大阪府' }).map(r => r.id)).toEqual(['osaka-clinic'])
    })

    it('filters by city in either language', () => {
        expect(filterDirectory(facilities, professionals, { city: 'Kita' }).map(r => r.id)).toEqual(['osaka-clinic'])
        expect(filterDirectory(facilities, professionals, { city: '渋谷' }).map(r => r.id))
            .toEqual(['tokyo-clinic', 'empty-clinic'])
    })

    it('filters location by slug so URL params match display names', () => {
        expect(filterDirectory(facilities, professionals, { city: 'shibuya' }).map(r => r.id))
            .toEqual(['tokyo-clinic', 'empty-clinic'])
        expect(filterDirectory(facilities, professionals, { prefecture: 'osaka' }).map(r => r.id)).toEqual(['osaka-clinic'])
    })

    it('ignores professional IDs the directory does not contain', () => {
        const results = filterDirectory([facility('ghost', ['missing'])], professionals, {})

        expect(results.map(result => result.id)).toEqual(['ghost'])
        expect(results[0]?.healthcareProfessionals).toEqual([])
    })
})

describe('parseSearchQuery / buildSearchQuery', () => {
    it('reads human-readable params and drops unknown specialties', () => {
        const state = parseSearchQuery({
            specialty: 'dentistry',
            language: 'en',
            prefecture: 'tokyo',
            city: 'setagaya',
            facility: 'abc'
        })

        expect(state).toEqual({
            city: 'setagaya',
            prefecture: 'tokyo',
            specialties: [Specialty.Dentistry],
            languages: [Locale.EnUs],
            facilityId: 'abc',
            page: undefined
        })
    })

    it('still accepts GraphQL enum values from older links', () => {
        const state = parseSearchQuery({
            specialty: 'DENTISTRY',
            language: 'NOT_A_LOCALE',
            prefecture: 'Tokyo',
            facility: 'abc'
        })

        expect(state).toEqual({
            city: undefined,
            prefecture: 'tokyo',
            specialties: [Specialty.Dentistry],
            languages: undefined,
            facilityId: 'abc',
            page: undefined
        })
    })

    it('takes the first value of a repeated parameter', () => {
        const state = parseSearchQuery({ specialty: ['dentistry', 'dermatology'] })

        expect(state.specialties).toEqual([Specialty.Dentistry])
    })

    it('round-trips through the URL and omits empty keys', () => {
        const state = parseSearchQuery({ specialty: 'dentistry', language: 'en', prefecture: 'tokyo', page: '2' })

        expect(buildSearchQuery(state)).toEqual({
            specialty: 'dentistry',
            language: 'en',
            prefecture: 'tokyo',
            page: '2'
        })
        expect(buildSearchQuery({})).toEqual({})
        expect(buildSearchQuery({ page: 1 })).toEqual({})
        expect(parseSearchQuery({ page: '2abc' }).page).toBeUndefined()
        expect(parseSearchQuery({ page: '2.5' }).page).toBeUndefined()
        expect(parseSearchQuery({ page: '2' }).page).toBe(2)
    })

    it('canonicalises enum-style query strings to the human-readable form', () => {
        const state = parseSearchQuery({ specialty: 'DENTISTRY', language: 'en_US', prefecture: 'Tokyo' })

        expect(buildSearchQuery(state)).toEqual({
            specialty: 'dentistry',
            language: 'en',
            prefecture: 'tokyo'
        })
    })

    it('accepts language tags and disambiguates Chinese locales', () => {
        expect(parseSearchQuery({ language: 'en' }).languages).toEqual([Locale.EnUs])
        expect(parseSearchQuery({ language: 'zh-cn' }).languages).toEqual([Locale.ZhCn])
        expect(parseSearchQuery({ language: 'zh-tw' }).languages).toEqual([Locale.ZhTw])
        expect(buildSearchQuery({ languages: [Locale.ZhCn] })).toEqual({ language: 'zh-cn' })
    })
})

describe('hasActiveFilters', () => {
    it('is false for empty selections', () => {
        expect(hasActiveFilters({ specialties: [], languages: [] })).toBe(false)
        expect(hasActiveFilters({ prefecture: 'Tokyo' })).toBe(true)
    })
})

describe('contact normalisation', () => {
    const withContact = (contact: Record<string, unknown>) =>
        ({ nameEn: 'Clinic', nameJa: 'クリニック', mapLatitude: 35.6, mapLongitude: 139.7, contact } as unknown as Facility)

    describe('facilityWebsiteUrl', () => {
        /*
         * 5 of 465 production rows store a bare host. Without a scheme the browser treats the
         * href as a relative path, so the button navigated inside our own site.
         */
        it('adds the missing scheme to a bare host', () => {
            // http, not https: one of the five production domains has no working certificate,
            // and hosts that can do TLS redirect themselves.
            expect(facilityWebsiteUrl(withContact({ website: 'www.megurokhome.com' })))
                .toBe('http://www.megurokhome.com/')
            expect(facilityWebsiteUrl(withContact({ website: 'miharadentalclinic.com' })))
                .toBe('http://miharadentalclinic.com/')
        })

        it('leaves a well-formed URL alone', () => {
            expect(facilityWebsiteUrl(withContact({ website: 'https://example.com/clinic' })))
                .toBe('https://example.com/clinic')
            expect(facilityWebsiteUrl(withContact({ website: 'http://example.com/' })))
                .toBe('http://example.com/')
        })

        it('yields nothing for empty, placeholder or unusable values', () => {
            for (const website of ['', '   ', 'none', 'N/A', '-', 'tbd', 'localhost', 'not a url']) {
                expect(facilityWebsiteUrl(withContact({ website }))).toBe('')
            }
        })

        it('renders a label without the scheme or a trailing slash', () => {
            expect(facilityWebsiteLabel(withContact({ website: 'www.megurokhome.com' })))
                .toBe('www.megurokhome.com')
            expect(facilityWebsiteLabel(withContact({ website: 'https://example.com/clinic/' })))
                .toBe('example.com/clinic')
            expect(facilityWebsiteLabel(withContact({ website: 'none' }))).toBe('')
        })
    })

    describe('facilityPhone and facilityEmail', () => {
        it('shows the national form with hyphens on Japanese pages', () => {
            expect(facilityPhone(withContact({ phone: '+81357225500' }), true)).toBe('03-5722-5500')
            expect(facilityPhone(withContact({ phone: '+81456416961' }), true)).toBe('045-641-6961')
            expect(facilityPhone(withContact({ phone: '+81476221234' }), true)).toBe('0476-22-1234')
            expect(facilityPhone(withContact({ phone: '+81120123456' }), true)).toBe('0120-123-456')
        })

        it('shows +81 with Japanese hyphens on every other locale', () => {
            expect(facilityPhone(withContact({ phone: '+81357225500' }), false)).toBe('+81 3-5722-5500')
            expect(facilityPhone(withContact({ phone: '+819012345678' }))).toBe('+81 90-1234-5678')
        })

        it('formats a legacy row that has not been backfilled yet', () => {
            expect(facilityPhone(withContact({ phone: '03 5722 5500' }), true)).toBe('03-5722-5500')
            expect(facilityPhone(withContact({ phone: '+81 045-641-6961' }))).toBe('+81 45-641-6961')
        })

        it('drops placeholders and shows an unparseable number as stored', () => {
            expect(facilityPhone(withContact({ phone: 'none' }))).toBe('')
            expect(facilityPhone(withContact({ phone: '123' }))).toBe('')
            expect(facilityPhone(withContact({ phone: '03-5722-5500 (reception)' }))).toBe('03-5722-5500 (reception)')
        })

        it('always links to E.164 so the number dials from an overseas SIM', () => {
            expect(facilityPhoneHref(withContact({ phone: '+81357225500' }))).toBe('+81357225500')
            expect(facilityPhoneHref(withContact({ phone: '03-5722-5500' }))).toBe('+81357225500')
            // Stored verbatim in production before the backfill; "+81045..." never connects.
            expect(facilityPhoneHref(withContact({ phone: '+81 045-641-6961' }))).toBe('+81456416961')
        })

        it('gives no link for a placeholder or a number that does not parse', () => {
            expect(facilityPhoneHref(withContact({ phone: 'none' }))).toBe('')
            expect(facilityPhoneHref(withContact({ phone: '03-5722-5500 (reception)' }))).toBe('')
            expect(facilityPhoneHref(withContact({ phone: '+1 212 555 0100' }))).toBe('')
        })

        it('accepts any spacing in a form and shows the stored E.164 value', () => {
            expect(validatePhoneNumber('03 5722 5500')).toBe(true)
            expect(validatePhoneNumber('０３－５７２２－５５００')).toBe(true)
            expect(validatePhoneNumber('+1 212 555 0100')).toBe(false)
            expect(validatePhoneNumber('')).toBe(false)
            expect(normalizePhoneInput(' 03-5722 5500 ')).toBe('+81357225500')
            expect(normalizePhoneInput('03-5722')).toBe('03-5722')
        })

        it('keeps real addresses and drops placeholders', () => {
            expect(facilityEmail(withContact({ email: 'clinic@example.com' }))).toBe('clinic@example.com')
            for (const email of ['', 'none', 'None', 'email@email.com', 'n/a', 'not-an-email']) {
                expect(facilityEmail(withContact({ email }))).toBe('')
            }
        })
    })

    describe('facilityMapsUrl', () => {
        it('prefers a stored place URL', () => {
            const stored = 'https://www.google.com/maps/place/Clinic/@35.6,139.7,17z'
            expect(facilityMapsUrl(withContact({ googleMapsUrl: stored }))).toBe(stored)
        })

        /* Some rows store a bare maps URL with tracking parameters and no place at all. */
        it('falls back to a name search anchored at the facility coordinates', () => {
            const url = facilityMapsUrl(withContact({ googleMapsUrl: 'https://www.google.com/maps?sca_esv=abc&rlz=1C5' }))
            expect(url).toBe('https://www.google.com/maps/search/Clinic/@35.6,139.7,17z')
        })

        it('drops the spaces around a stored name from the search', () => {
            const spaced = { ...withContact({}), nameEn: ' IS Dental ' } as Facility
            expect(facilityMapsUrl(spaced)).toBe('https://www.google.com/maps/search/IS%20Dental/@35.6,139.7,17z')
        })

        it('trusts a Google short link, which resolves to a place', () => {
            const short = 'https://maps.app.goo.gl/3eKxTkC4WJ3Vezob9'
            expect(facilityMapsUrl(withContact({ googleMapsUrl: short }))).toBe(short)
        })

        it('never emits a stored value that is not a URL', () => {
            // One row stores the literal string "google.maps", which as an href is a relative path.
            expect(facilityMapsUrl(withContact({ googleMapsUrl: 'google.maps' })))
                .toBe('https://www.google.com/maps/search/Clinic/@35.6,139.7,17z')
        })

        it('opens the one stored place, not a name search that lists other clinics (#228)', () => {
            const url = facilityMapsUrl({ ...withContact({ googleMapsUrl: '' }), googlePlaceId: 'ChIJN1t_tDeuEmsRUsoyG83frY4' })
            expect(url).toBe('https://www.google.com/maps/search/?api=1&query=Clinic&query_place_id=ChIJN1t_tDeuEmsRUsoyG83frY4')
        })

        it('reads the place id from a stored Maps URL when the row has none', () => {
            const stored = 'https://www.google.com/maps/search/?api=1&query=Clinic&query_place_id=ChIJN1t_tDeuEmsRUsoyG83frY4'
            const url = facilityMapsUrl(withContact({ googleMapsUrl: stored }))
            expect(url).toContain('&query_place_id=ChIJN1t_tDeuEmsRUsoyG83frY4')
        })

        it('prefers the place id to a stored place page', () => {
            const url = facilityMapsUrl({
                ...withContact({ googleMapsUrl: 'https://www.google.com/maps/place/Clinic/@35.6,139.7,17z' }),
                googlePlaceId: 'ChIJN1t_tDeuEmsRUsoyG83frY4'
            })
            expect(url).toContain('query_place_id=ChIJN1t_tDeuEmsRUsoyG83frY4')
        })

        it('ignores a place id that is not a Places token', () => {
            const url = facilityMapsUrl({ ...withContact({ googleMapsUrl: '' }), googlePlaceId: 'bad id"><' })
            expect(url).toBe('https://www.google.com/maps/search/Clinic/@35.6,139.7,17z')
        })

        it('uses the Japanese name when the reader is Japanese', () => {
            const url = facilityMapsUrl(withContact({ googleMapsUrl: 'https://www.google.com/maps?q=1' }), true)
            expect(url).toContain(encodeURIComponent('クリニック'))
        })
    })
})

describe('specialty group (#277)', () => {
    it('matches every specialty in a group when only the group is picked, like a prefecture', () => {
        const results = filterDirectory(facilities, professionals, { specialtyGroup: SpecialtyCategory.Dental })

        expect(results.map(result => result.id)).toEqual(['tokyo-clinic', 'osaka-clinic'])
        expect(results[0]?.healthcareProfessionals.map(hp => hp.id)).toEqual(['p1'])
    })

    it('narrows to the picked specialty inside the group', () => {
        const results = filterDirectory(facilities, professionals, {
            specialtyGroup: SpecialtyCategory.Dermatology,
            specialties: [Specialty.Dermatology]
        })

        expect(results.map(result => result.id)).toEqual(['osaka-clinic'])
    })

    it('round-trips the group through the URL and counts it as a filter', () => {
        const query = buildSearchQuery({ specialtyGroup: SpecialtyCategory.DigestiveHealth })

        expect(query).toEqual({ group: 'digestive-health' })
        expect(parseSearchQuery(query).specialtyGroup).toBe(SpecialtyCategory.DigestiveHealth)
        expect(parseSearchQuery({ group: 'not-a-group' }).specialtyGroup).toBeUndefined()
        expect(hasActiveFilters({ specialtyGroup: SpecialtyCategory.Dental })).toBe(true)
    })
})

describe('region', () => {
    it('matches every prefecture in the region when only the region is picked', () => {
        const kansai = filterDirectory(facilities, professionals, { region: 'KANSAI' })
        const kanto = filterDirectory(facilities, professionals, { region: 'KANTO' })

        expect(kansai.map(result => result.id)).toEqual(['osaka-clinic'])
        expect(kanto.map(result => result.id)).toEqual(['tokyo-clinic', 'empty-clinic'])
    })

    it('narrows to the picked prefecture inside the region', () => {
        const results = filterDirectory(facilities, professionals, { region: 'KANTO', prefecture: 'tokyo' })

        expect(results.map(result => result.id)).toEqual(['tokyo-clinic', 'empty-clinic'])
    })

    it('agrees with the prefecture filter on an accented English name with no Japanese name', () => {
        const accented = [facility('macron-clinic', [], { prefectureEn: 'Tōkyō', prefectureJa: undefined })]

        expect(filterDirectory(accented, [], { prefecture: 'tokyo' }).map(result => result.id))
            .toEqual(['macron-clinic'])
        expect(filterDirectory(accented, [], { region: 'KANTO' }).map(result => result.id))
            .toEqual(['macron-clinic'])
    })

    it('agrees with the prefecture filter on an English name with trailing punctuation', () => {
        const punctuated = [facility('dotted-clinic', [], { prefectureEn: 'Tokyo.', prefectureJa: undefined })]

        expect(filterDirectory(punctuated, [], { prefecture: 'tokyo' }).map(result => result.id))
            .toEqual(['dotted-clinic'])
        expect(filterDirectory(punctuated, [], { region: 'KANTO' }).map(result => result.id))
            .toEqual(['dotted-clinic'])
    })

    it('round-trips the region through the URL and counts it as a filter', () => {
        const query = buildSearchQuery({ region: 'KYUSHU' })

        expect(query).toEqual({ region: 'kyushu' })
        expect(parseSearchQuery(query).region).toBe('KYUSHU')
        expect(hasActiveFilters({ region: 'KYUSHU' })).toBe(true)
    })

    it('reads a region slug in the prefecture param as that region, as the homepage submits it', () => {
        expect(parseSearchQuery({ prefecture: 'kanto' })).toMatchObject({ region: 'KANTO', prefecture: undefined })
        expect(sameSearchQueryState({ prefecture: 'kanto' }, { region: 'kanto' })).toBe(true)
        expect(parseSearchQuery({ prefecture: 'hokkaido' })).toMatchObject({ region: undefined, prefecture: 'hokkaido' })
        expect(parseSearchQuery({ region: 'kansai', prefecture: 'kanto' }).region).toBe('KANSAI')
    })

    it('drops a region that contradicts the prefecture in the same link', () => {
        expect(parseSearchQuery({ region: 'kansai', prefecture: 'tokyo' }).region).toBeUndefined()
        expect(parseSearchQuery({ region: 'kanto', prefecture: 'tokyo' }).region).toBe('KANTO')
        expect(parseSearchQuery({ region: 'nowhere' }).region).toBeUndefined()
    })
})
