import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from 'chai'
import { OpeningDay, Specialty, type Facility } from '@findadoc/graphql'
import { facilityPhone, facilityWebsiteUrl } from '@findadoc/web-base/utils/searchDirectory'
import {
    CONTACT_EMAIL,
    NPO_LEGAL_NAME,
    NPO_REGISTRATION_NUMBER,
    SITE_ORIGIN,
    SITE_TITLE
} from '@findadoc/web-base/utils/site'
import {
    breadcrumbListJsonLd,
    displayedLanguageCodes,
    facilityItemListEntries,
    facilityLanguageCodes,
    itemListJsonLd,
    medicalClinicJsonLd,
    medicalSpecialtyValues,
    openingHoursSpecification,
    organizationJsonLd,
    websiteJsonLd,
    physicianJsonLd,
    serializeJsonLd
} from '@/utils/structuredData'

const knownLanguages = ['en_US', 'ja_JP', 'fr_FR']

describe('displayedLanguageCodes', () => {
    it('keeps languages the page can name, as BCP 47, once each', () => {
        expect(displayedLanguageCodes(
            ['en_US', 'xx_YY', 'ja_JP', 'en_US', ''],
            knownLanguages
        )).to.deep.equal(['en-US', 'ja-JP'])
    })
})

describe('facilityLanguageCodes', () => {
    it('names the clinic\'s own languages when no doctor is listed', () => {
        expect(facilityLanguageCodes(
            { supportedLanguages: ['fr_FR'], healthcareProfessionals: [] },
            knownLanguages
        )).to.deep.equal(['fr-FR'])
    })

    it('adds the doctors\' languages after the clinic\'s, once each', () => {
        expect(facilityLanguageCodes(
            {
                supportedLanguages: ['ja_JP'],
                healthcareProfessionals: [{ spokenLanguages: ['en_US', 'ja_JP'] }, { spokenLanguages: null }]
            },
            knownLanguages
        )).to.deep.equal(['ja-JP', 'en-US'])
    })
})

describe('medicalSpecialtyValues', () => {
    it('uses the same schema.org value in every page language', () => {
        const english = medicalSpecialtyValues([{ code: Specialty.Gastroenterology, label: 'Gastroenterologist' }])
        const japanese = medicalSpecialtyValues([{ code: Specialty.Gastroenterology, label: '消化器内科' }])

        expect(english).to.deep.equal(['https://schema.org/Gastroenterologic'])
        expect(japanese).to.deep.equal(english)
    })

    it('leaves out a specialty with no schema.org member instead of writing its label', () => {
        expect(medicalSpecialtyValues([
            { code: Specialty.InternalMedicine, label: '内科' },
            { code: Specialty.Cardiology, label: '循環器内科' }
        ])).to.deep.equal(['https://schema.org/Cardiovascular'])
    })

    it('uses a schema.org MedicalSpecialty when one corresponds', () => {
        expect(medicalSpecialtyValues([
            { code: Specialty.Dentistry, label: 'Dentist' }
        ])).to.deep.equal(['https://schema.org/Dentistry'])
    })

    it('maps obstetrics and gynecology to both schema.org specialties', () => {
        expect(medicalSpecialtyValues([
            { code: Specialty.ObstetricsAndGynecology, label: 'Gynecologist (Ob-Gyn)' }
        ])).to.deep.equal([
            'https://schema.org/Gynecologic',
            'https://schema.org/Obstetric'
        ])
    })

    it('writes no free text for a specialty schema.org does not list', () => {
        expect(medicalSpecialtyValues([
            { code: Specialty.AllergyAndImmunology, label: 'Allergist' }
        ])).to.deep.equal([])
    })

    it('skips a specialty the page does not render', () => {
        expect(medicalSpecialtyValues([
            { code: Specialty.Dentistry, label: '  ' }
        ])).to.deep.equal([])
    })
})

describe('medicalClinicJsonLd', () => {
    const address = {
        addressLine1En: '1-2-3 Example',
        addressLine2En: '4F',
        addressLine1Ja: '例1-2-3',
        addressLine2Ja: '4階',
        cityEn: 'Shibuya',
        cityJa: '渋谷区',
        prefectureEn: 'Tokyo',
        prefectureJa: '東京都',
        postalCode: '150-0002'
    }

    it('publishes the clinic page, contact, geo, and languages', () => {
        const node = medicalClinicJsonLd({
            name: 'Example Dental',
            alternateName: '例デンタル',
            pagePath: '/clinic/tokyo/shibuya/example-dental--abc',
            telephone: '03-1234-5678',
            email: 'desk@example.com',
            websiteUrl: 'http://example.com/',
            mapsUrl: 'https://www.google.com/maps/place/example',
            address,
            latitude: 35.66,
            longitude: 139.7,
            availableLanguage: ['en-US', 'ja-JP']
        })

        expect(node).to.deep.equal({
            '@context': 'https://schema.org',
            '@type': 'MedicalClinic',
            '@id': `${SITE_ORIGIN}/clinic/tokyo/shibuya/example-dental--abc`,
            name: 'Example Dental',
            url: `${SITE_ORIGIN}/clinic/tokyo/shibuya/example-dental--abc`,
            alternateName: '例デンタル',
            telephone: '03-1234-5678',
            email: 'desk@example.com',
            sameAs: 'http://example.com/',
            hasMap: 'https://www.google.com/maps/place/example',
            address: {
                '@type': 'PostalAddress',
                streetAddress: '1-2-3 Example 4F',
                addressLocality: 'Shibuya',
                addressRegion: 'Tokyo',
                postalCode: '150-0002',
                addressCountry: 'JP'
            },
            geo: {
                '@type': 'GeoCoordinates',
                latitude: 35.66,
                longitude: 139.7
            },
            knowsLanguage: ['en-US', 'ja-JP']
        })
    })

    it('uses the Japanese address fields when the page is Japanese', () => {
        const node = medicalClinicJsonLd({
            name: '例デンタル',
            pagePath: '/clinic/tokyo/shibuya/example--abc',
            address,
            japanese: true
        })
        const postal = node.address as { streetAddress: string, addressLocality: string, addressRegion: string }

        expect(postal.streetAddress).to.equal('例1-2-3 4階')
        expect(postal.addressLocality).to.equal('渋谷区')
        expect(postal.addressRegion).to.equal('東京都')
    })

    it('omits contact, geo, and languages the page does not show', () => {
        const hiddenPhone = facilityPhone({ contact: { phone: 'none' } } as Facility)
        const hiddenSite = facilityWebsiteUrl({ contact: { website: 'n/a' } } as Facility)
        const node = medicalClinicJsonLd({
            name: 'Example Dental',
            alternateName: 'Example Dental',
            pagePath: '/clinic/tokyo/shibuya/example--abc',
            telephone: hiddenPhone,
            websiteUrl: hiddenSite,
            latitude: 0,
            longitude: 139.7,
            availableLanguage: []
        })

        expect(node).to.not.have.property('telephone')
        expect(node).to.not.have.property('sameAs')
        expect(node).to.not.have.property('geo')
        expect(node).to.not.have.property('address')
        expect(node).to.not.have.property('knowsLanguage')
        expect(node).to.not.have.property('availableLanguage')
        expect(node).to.not.have.property('alternateName')
        expect(node.url).to.equal(`${SITE_ORIGIN}/clinic/tokyo/shibuya/example--abc`)
    })
})

describe('openingHoursSpecification', () => {
    it('writes one specification per block, with public holidays and midnight closing', () => {
        const specs = openingHoursSpecification([
            { day: OpeningDay.Monday, opens: '09:00', closes: '12:30' },
            { day: OpeningDay.Monday, opens: '14:00', closes: '18:00' },
            { day: OpeningDay.PublicHoliday, opens: '10:00', closes: '24:00' }
        ])

        expect(specs).to.deep.equal([
            { '@type': 'OpeningHoursSpecification', dayOfWeek: 'https://schema.org/Monday', opens: '09:00', closes: '12:30' },
            { '@type': 'OpeningHoursSpecification', dayOfWeek: 'https://schema.org/Monday', opens: '14:00', closes: '18:00' },
            {
                '@type': 'OpeningHoursSpecification',
                dayOfWeek: 'https://schema.org/PublicHolidays',
                opens: '10:00',
                closes: '23:59'
            }
        ])
    })

    it('leaves out a 23:59 to 24:00 block, which would close as it opens', () => {
        expect(openingHoursSpecification([
            { day: OpeningDay.Friday, opens: '23:59', closes: '24:00' }
        ])).to.deep.equal([])
    })

    it('returns nothing when the hours are unknown', () => {
        expect(openingHoursSpecification([])).to.deep.equal([])
        expect(openingHoursSpecification(null)).to.deep.equal([])
    })
})

describe('medicalClinicJsonLd hours and specialties', () => {
    it('adds the clinic specialties and published hours', () => {
        const node = medicalClinicJsonLd({
            name: 'Example Dental',
            pagePath: '/clinic/tokyo/shibuya/example--abc',
            openingHours: [{ day: OpeningDay.Saturday, opens: '09:00', closes: '13:00' }],
            specialties: [
                { code: Specialty.Dentistry, label: 'Dentistry' },
                { code: Specialty.KampoMedicine, label: 'Kampo medicine' }
            ]
        })

        expect(node.medicalSpecialty).to.deep.equal(['https://schema.org/Dentistry'])
        expect(node.openingHoursSpecification).to.deep.equal([{
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: 'https://schema.org/Saturday',
            opens: '09:00',
            closes: '13:00'
        }])
    })

    it('leaves hours and specialties off when the page has none', () => {
        const node = medicalClinicJsonLd({
            name: 'Example Dental',
            pagePath: '/clinic/tokyo/shibuya/example--abc',
            openingHours: [],
            specialties: []
        })

        expect(node).to.not.have.property('openingHoursSpecification')
        expect(node).to.not.have.property('medicalSpecialty')
    })
})

describe('physicianJsonLd', () => {
    it('names the doctor, their specialty, languages, and clinics', () => {
        const node = physicianJsonLd({
            name: 'Ada Lovelace',
            alternateName: 'ラブレス',
            pagePath: '/doctor/ada-lovelace--hp1',
            specialties: [
                { code: Specialty.Psychiatry, label: 'Psychiatrist' },
                { code: Specialty.InternalMedicine, label: 'Internal Medicine' }
            ],
            knowsLanguage: ['en-US'],
            worksFor: [{
                name: 'Example Dental',
                pagePath: '/clinic/tokyo/shibuya/example--abc',
                city: 'Shibuya',
                prefecture: 'Tokyo'
            }]
        })

        // One type: IndividualPhysician is an Organization, so Person beside it would be two kinds of thing.
        expect(node['@type']).to.equal('IndividualPhysician')
        expect(node).to.not.have.property('worksFor')
        expect(node.name).to.equal('Ada Lovelace')
        expect(node.url).to.equal(`${SITE_ORIGIN}/doctor/ada-lovelace--hp1`)
        // Internal Medicine has no schema.org MedicalSpecialty member, so it is left out, not written as text.
        expect(node.medicalSpecialty).to.deep.equal(['https://schema.org/Psychiatric'])
        expect(node.knowsLanguage).to.deep.equal(['en-US'])
        expect(node.practicesAt).to.deep.equal([{
            '@type': 'MedicalClinic',
            '@id': `${SITE_ORIGIN}/clinic/tokyo/shibuya/example--abc`,
            name: 'Example Dental',
            url: `${SITE_ORIGIN}/clinic/tokyo/shibuya/example--abc`,
            address: {
                '@type': 'PostalAddress',
                addressLocality: 'Shibuya',
                addressRegion: 'Tokyo',
                addressCountry: 'JP'
            }
        }])
    })

    it('omits practicesAt when the clinic name is blank', () => {
        const node = physicianJsonLd({
            name: 'Ada Lovelace',
            pagePath: '/doctor/ada-lovelace--hp1',
            worksFor: [{ name: '  ', pagePath: '/clinic/tokyo/shibuya/example--abc' }]
        })

        expect(node).to.not.have.property('practicesAt')
        expect(node).to.not.have.property('medicalSpecialty')
        expect(node).to.not.have.property('knowsLanguage')
    })
})

describe('breadcrumbListJsonLd', () => {
    it('numbers the visible trail and points the current page at its own URL', () => {
        const node = breadcrumbListJsonLd([
            { label: 'Home', to: '/' },
            { label: '  ' },
            { label: 'Tokyo', to: '/tokyo' },
            { label: 'Dentistry' }
        ], '/tokyo/dentistry')

        expect(node).to.deep.equal({
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
                {
                    '@type': 'ListItem',
                    position: 1,
                    name: 'Home',
                    item: `${SITE_ORIGIN}/`
                },
                {
                    '@type': 'ListItem',
                    position: 2,
                    name: 'Tokyo',
                    item: `${SITE_ORIGIN}/tokyo`
                },
                {
                    '@type': 'ListItem',
                    position: 3,
                    name: 'Dentistry',
                    item: `${SITE_ORIGIN}/tokyo/dentistry`
                }
            ]
        })
    })
})

describe('itemListJsonLd', () => {
    it('lists clinic pages in page order, localized for English and Japanese', () => {
        const node = itemListJsonLd([
            { name: 'First Clinic', path: '/clinic/tokyo/minato/first--a' },
            { name: ' ', path: '/clinic/tokyo/minato/blank--b' },
            { name: 'Second Clinic', path: '/clinic/tokyo/minato/second--c' }
        ], 'ja-JP')

        expect(node).to.deep.equal({
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            numberOfItems: 2,
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'First Clinic', url: `${SITE_ORIGIN}/ja-JP/clinic/tokyo/minato/first--a` },
                { '@type': 'ListItem', position: 2, name: 'Second Clinic', url: `${SITE_ORIGIN}/ja-JP/clinic/tokyo/minato/second--c` }
            ]
        })
    })

    it('points a hub in another locale at the English clinic page', () => {
        const node = itemListJsonLd([{ name: 'First Clinic', path: '/clinic/tokyo/minato/first--a' }], 'zh-CN')
        const [item] = node.itemListElement as { url: string }[]

        expect(item?.url).to.equal(`${SITE_ORIGIN}/clinic/tokyo/minato/first--a`)
    })
})

describe('facilityItemListEntries', () => {
    const facility = {
        id: 'abc',
        nameEn: 'Example Clinic',
        nameJa: '例クリニック',
        contact: { address: { cityEn: 'Minato', prefectureEn: 'Tokyo' } },
        healthcareProfessionals: []
    }

    it('names each clinic in the page language and points at its clinic page', () => {
        const [english] = facilityItemListEntries([facility] as never, 'en-US')
        const [japanese] = facilityItemListEntries([facility] as never, 'ja-JP')

        expect(english?.name).to.equal('Example Clinic')
        expect(japanese?.name).to.equal('例クリニック')
        expect(english?.path).to.match(/^\/clinic\/tokyo\/minato\//)
    })
})

/** The raw English about story: the i18n module compiles an imported locale into message functions. */
function aboutStory(): string {
    const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../../..')
    const en = JSON.parse(readFileSync(join(rootDir, 'i18n/locales/en.json'), 'utf8')) as {
        about: { storyParagraph1: string }
    }

    return en.about.storyParagraph1
}

describe('organizationJsonLd', () => {
    it('identifies the NPO with the details published on the site', () => {
        const node = organizationJsonLd()

        expect(node['@type']).to.equal('NGO')
        expect(node['@id']).to.equal(`${SITE_ORIGIN}/#organization`)
        expect(node.name).to.equal(SITE_TITLE)
        expect(node.legalName).to.equal(NPO_LEGAL_NAME)
        expect(node.email).to.equal(CONTACT_EMAIL)
        // The founding the about page states, not the later NPO certification date.
        expect(node.foundingDate).to.equal('2020')
        expect(aboutStory()).to.include(`Founded in ${String(node.foundingDate)}`)
        expect(node.identifier).to.deep.equal({
            '@type': 'PropertyValue',
            name: 'Corporate number (法人番号)',
            value: NPO_REGISTRATION_NUMBER
        })
        expect(node.sameAs).to.deep.equal([
            'https://github.com/ourjapanlife',
            'https://www.linkedin.com/company/find-a-doc-japan/'
        ])
        expect(node.address).to.deep.equal({
            '@type': 'PostalAddress',
            addressCountry: 'JP'
        })
        expect(node.contactPoint).to.deep.include({
            '@type': 'ContactPoint',
            email: CONTACT_EMAIL,
            url: `${SITE_ORIGIN}/contact`
        })
    })

    it('names the official logo on our own domain, not a social card', () => {
        const logo = organizationJsonLd().logo as { url: string, width: number, height: number }

        expect(logo.url).to.equal(`${SITE_ORIGIN}/findadoc-logo.png`)
        expect(logo.width).to.be.at.least(112)
        expect(logo.width).to.equal(logo.height)
    })
})

describe('serializeJsonLd', () => {
    it('escapes < so a name cannot break out of the script tag', () => {
        const serialized = serializeJsonLd({ name: '</script><script>alert(1)' })

        expect(serialized).to.not.include('<')
        expect(JSON.parse(serialized)).to.deep.equal({ name: '</script><script>alert(1)' })
    })
})

describe('websiteJsonLd', () => {
    it('names the site in the page language and links the organization as publisher', () => {
        expect(websiteJsonLd('ja-JP')).to.deep.equal({
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            '@id': `${SITE_ORIGIN}/#website`,
            name: 'Find a Doc, Japan',
            url: `${SITE_ORIGIN}/`,
            inLanguage: 'ja-JP',
            publisher: { '@id': `${SITE_ORIGIN}/#organization` }
        })
    })
})
