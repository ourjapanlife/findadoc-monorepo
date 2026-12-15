/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    FACILITY_ID_SEPARATOR,
    canonicalPathMatches,
    facilityDocumentTitle,
    facilityIdFromSlugParam,
    facilityPath,
    normaliseRoutePath,
    slugifySegment
} from '@findadoc/web-base/utils/clinicPath'
import { formatPageTitle, SITE_TITLE, titleDisplayWidth } from '@findadoc/web-base/utils/site'
import { isNuxtGenerateCommand, skipDirectoryPrerender } from '@/utils/clinicPrerender'
import type { Facility } from '@findadoc/graphql'

function facility(overrides: Partial<Facility> & Pick<Facility, 'id' | 'nameEn'>): Pick<Facility, 'id' | 'nameEn'> & {
    contact?: Facility['contact']
} {
    return {
        id: overrides.id,
        nameEn: overrides.nameEn,
        contact: overrides.contact
    }
}

describe('slugifySegment', () => {
    it('lowercases and hyphenates English names, including internal hyphens', () => {
        expect(slugifySegment('A-ONE Dental Clinic')).to.equal('a-one-dental-clinic')
        expect(slugifySegment('Tokyo')).to.equal('tokyo')
        expect(slugifySegment('Chuo Ward')).to.equal('chuo-ward')
    })

    it('does not emit the id separator, so slug and UUID stay unambiguous', () => {
        expect(slugifySegment('Wait--what')).to.equal('wait-what')
        expect(slugifySegment('A--B--C')).not.to.include(FACILITY_ID_SEPARATOR)
    })

    it('keeps letters outside ASCII so Japanese names are not emptied', () => {
        expect(slugifySegment('中央区')).to.equal('中央区')
    })

    it('returns empty for blank input so callers can apply a fallback', () => {
        expect(slugifySegment('')).to.equal('')
        expect(slugifySegment('   ')).to.equal('')
        expect(slugifySegment(undefined)).to.equal('')
    })
})

describe('facilityPath', () => {
    const sampleId = '48d89d58-b5bf-474c-a866-b64479e10cf2'

    it('builds /clinic/{prefecture}/{city}/{slug}--{id}', () => {
        expect(facilityPath(facility({
            id: sampleId,
            nameEn: 'A-ONE Dental Clinic',
            contact: {
                address: {
                    cityEn: 'Nakano',
                    prefectureEn: 'Tokyo'
                }
            } as Facility['contact']
        }))).to.equal(`/clinic/tokyo/nakano/a-one-dental-clinic${FACILITY_ID_SEPARATOR}${sampleId}`)
    })

    it('falls back when city or prefecture is missing', () => {
        expect(facilityPath(facility({
            id: 'f1',
            nameEn: 'Tokyo Family Clinic'
        }))).to.equal(`/clinic/japan/unknown/tokyo-family-clinic${FACILITY_ID_SEPARATOR}f1`)
    })

    it('uses /clinic/japan/online for an online facility so it stays SEO-visible', () => {
        expect(facilityPath({
            id: sampleId,
            nameEn: 'Multilingual online clinic',
            online: true
        })).to.equal(
            `/clinic/japan/online/multilingual-online-clinic${FACILITY_ID_SEPARATOR}${sampleId}`
        )
    })

    it('does not use unknown when online even if an address is still on the row', () => {
        expect(facilityPath({
            id: 'f2',
            nameEn: 'Online Care',
            online: true,
            contact: {
                address: {
                    cityEn: 'Minato',
                    prefectureEn: 'Tokyo'
                }
            } as Facility['contact']
        })).to.equal(`/clinic/japan/online/online-care${FACILITY_ID_SEPARATOR}f2`)
    })
})

describe('facilityIdFromSlugParam', () => {
    const sampleId = '48d89d58-b5bf-474c-a866-b64479e10cf2'

    it('reads the UUID after the last --, even though the UUID itself contains hyphens', () => {
        expect(facilityIdFromSlugParam(`a-one-dental-clinic${FACILITY_ID_SEPARATOR}${sampleId}`))
            .to.equal(sampleId)
    })

    it('accepts short test ids used by the search e2e mock', () => {
        expect(facilityIdFromSlugParam(`tokyo-family-clinic${FACILITY_ID_SEPARATOR}f1`)).to.equal('f1')
    })

    it('returns undefined when the separator is missing', () => {
        expect(facilityIdFromSlugParam('tokyo-family-clinic-f1')).to.equal(undefined)
        expect(facilityIdFromSlugParam('')).to.equal(undefined)
    })
})

describe('canonicalPathMatches', () => {
    const unicodePath = '/doctor/輝-山口--dba9e895-cb00-49af-bedb-1a993a16b704'

    it('treats percent-encoded Unicode slugs as the same path', () => {
        expect(canonicalPathMatches(encodeURI(unicodePath), unicodePath)).to.equal(true)
        expect(normaliseRoutePath(encodeURI(unicodePath))).to.equal(unicodePath)
    })

    it('ignores a trailing slash', () => {
        expect(canonicalPathMatches(`${unicodePath}/`, unicodePath)).to.equal(true)
    })

    it('treats a locale prefix as the same entity', () => {
        expect(canonicalPathMatches(`/ja-JP${unicodePath}`, unicodePath)).to.equal(true)
        expect(canonicalPathMatches(
            '/ja-JP/clinic/tokyo/shibuya/clinic--abc',
            '/clinic/tokyo/shibuya/clinic--abc'
        )).to.equal(true)
    })

    it('still redirects when the slug actually differs', () => {
        expect(canonicalPathMatches('/doctor/other--dba9e895-cb00-49af-bedb-1a993a16b704', unicodePath))
            .to.equal(false)
    })
})

describe('facilityDocumentTitle', () => {
    it('keeps short names intact so formatPageTitle stays under 60 characters', () => {
        const title = facilityDocumentTitle('A-ONE Dental Clinic')
        expect(formatPageTitle(title).length).to.be.at.most(60)
        expect(formatPageTitle(title)).to.equal(`A-ONE Dental Clinic · ${SITE_TITLE}`)
    })

    it('adds the city so two clinics with one name get different titles', () => {
        expect(formatPageTitle(facilityDocumentTitle('Kojima Dental Clinic', 'Shinjuku')))
            .to.equal(`Kojima Dental Clinic, Shinjuku · ${SITE_TITLE}`)
        expect(facilityDocumentTitle('小島歯科クリニック', '新宿区', 'ja-JP')).to.equal('小島歯科クリニック（新宿区）')
    })

    it('cuts the middle of a long name and keeps its end and the city', () => {
        const name = 'International University of Health and Welfare Narita Hospital'
        expect(name.length).to.be.above(60)
        const cut = facilityDocumentTitle(name, 'Narita')
        expect(cut.length).to.be.at.most(60)
        expect(cut).to.equal('International University … Welfare Narita Hospital, Narita')
    })

    it('gives branches of one long-named group different titles', () => {
        const titles = [
            ['Japan Association for Development of Community Medicine, Izuimaihama Hospital', 'Kawazu'],
            ['Japan Association for Development of Community Medicine Tokai Hospital', 'Tokai'],
            ['International University of Health and Welfare Hospital', 'Nasushiobara'],
            ['International University of Health and Welfare Narita Hospital', 'Narita'],
            ['International University of Health and Welfare, Mita Hospital', 'Minato']
        ].map(([name = '', city = '']) => formatPageTitle(facilityDocumentTitle(name, city)))

        expect(new Set(titles).size).to.equal(titles.length)
        for (const title of titles) {
            expect(title.length, title).to.be.at.most(60)
        }
        expect(titles[1]).to.include('Tokai Hospital, Tokai')
    })

    it('cuts the middle of a long Japanese name by width and keeps the city', () => {
        const title = facilityDocumentTitle('地方独立行政法人東京都立病院機構東京都立東部地域病院', '葛飾区', 'ja-JP')

        expect(titleDisplayWidth(title)).to.be.at.most(60)
        expect(title.endsWith('東部地域病院（葛飾区）')).to.equal(true)
        expect(title.startsWith('地方独立行政法人')).to.equal(true)
    })
})

describe('isNuxtGenerateCommand', () => {
    it('matches nuxi generate and ignores graphql-codegen', () => {
        expect(isNuxtGenerateCommand(['node', 'nuxi', 'generate'])).to.equal(true)
        expect(isNuxtGenerateCommand(['node', 'graphql-codegen', '--config', './typesgeneratorconfig.ts']))
            .to.equal(false)
        expect(isNuxtGenerateCommand(['vitest'])).to.equal(false)
    })

    it('skips directory prerender only when the CI flag is true', () => {
        expect(skipDirectoryPrerender('true')).to.equal(true)
        expect(skipDirectoryPrerender(undefined)).to.equal(false)
        expect(skipDirectoryPrerender('false')).to.equal(false)
    })
})
