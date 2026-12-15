import { describe, expect, it } from 'vitest'
import {
    Degree,
    Gender,
    JapaneseInsurance,
    Locale,
    PaymentType,
    Specialty,
    type Facility,
    type HealthcareProfessional
} from '@findadoc/graphql'
import {
    buildSearchQuery,
    countMoreFilters,
    filterDirectory,
    hasActiveFilters,
    hasProfessionalFilters,
    parseSearchQuery,
    sameSearchQueryState
} from '@findadoc/web-base/utils/searchDirectory'
import { professionalTypeOf } from '@findadoc/web-base/utils/searchMoreFilters'

function professional(
    id: string,
    fields: Partial<Pick<HealthcareProfessional, 'gender' | 'primaryLicense' | 'degrees' | 'specialties'>>
): HealthcareProfessional {
    return {
        id,
        gender: Gender.Unknown,
        degrees: [],
        specialties: [Specialty.InternalMedicine],
        spokenLanguages: [Locale.EnUs],
        ...fields
    } as unknown as HealthcareProfessional
}

function facility(
    id: string,
    professionalIds: string[],
    fields: Partial<Pick<Facility, 'japaneseInsurance' | 'paymentOptions' | 'supportedLanguages'>> = {}
): Facility {
    return {
        id,
        nameEn: id,
        healthcareProfessionalIds: professionalIds,
        contact: { address: { prefectureEn: 'Tokyo', cityEn: 'Minato' } },
        japaneseInsurance: null,
        paymentOptions: [],
        supportedLanguages: [],
        ...fields
    } as unknown as Facility
}

const femaleDoctor = professional('f-md', { gender: Gender.Female, primaryLicense: Degree.Md })
const maleDoctor = professional('m-md', { gender: Gender.Male, primaryLicense: Degree.Md })
const unknownDoctor = professional('u-md', { gender: Gender.Unknown, primaryLicense: Degree.Md })
const unspecifiedDoctor = professional('x-md', { gender: Gender.Unspecified, primaryLicense: Degree.Md })
const femaleDentist = professional('f-dds', { gender: Gender.Female, primaryLicense: Degree.Dds })
const professionals = [femaleDoctor, maleDoctor, unknownDoctor, unspecifiedDoctor, femaleDentist]

const ids = (results: { id: string }[]) => results.map(result => result.id)

describe('professionalTypeOf', () => {
    it('reads the primary license', () => {
        expect(professionalTypeOf({ primaryLicense: Degree.Do, degrees: [] })).to.equal('doctor')
        expect(professionalTypeOf({ primaryLicense: Degree.Dmd, degrees: [] })).to.equal('dentist')
    })

    it('falls back to the degrees while a moderator has not picked a primary license', () => {
        expect(professionalTypeOf({ primaryLicense: null, degrees: [Degree.Md, Degree.Do, Degree.PhD] })).to.equal('doctor')
        expect(professionalTypeOf({ primaryLicense: null, degrees: [Degree.Dds, Degree.Dmd] })).to.equal('dentist')
    })

    it('has no type for a mixed list, or for a license that is neither', () => {
        expect(professionalTypeOf({ primaryLicense: null, degrees: [Degree.Md, Degree.Dds] })).to.equal(undefined)
        expect(professionalTypeOf({ primaryLicense: Degree.Np, degrees: [] })).to.equal(undefined)
        expect(professionalTypeOf({ primaryLicense: null, degrees: [] })).to.equal(undefined)
    })
})

describe('filterDirectory with the more filters (#336)', () => {
    const clinic = facility('clinic', professionals.map(entry => entry.id))

    it('matches every doctor when every filter is Any', () => {
        const [result] = filterDirectory([clinic], professionals, {})
        expect(result?.healthcareProfessionals).to.have.lengthOf(5)
        expect(result?.listedProfessionalCount).to.equal(5)
    })

    it('matches only a gender on record, never UNKNOWN or UNSPECIFIED', () => {
        const [female] = filterDirectory([clinic], professionals, { gender: 'female' })
        expect(ids(female?.healthcareProfessionals ?? [])).to.deep.equal(['f-md', 'f-dds'])

        const [male] = filterDirectory([clinic], professionals, { gender: 'male' })
        expect(ids(male?.healthcareProfessionals ?? [])).to.deep.equal(['m-md'])
    })

    it('needs one professional to match type and gender together', () => {
        const [result] = filterDirectory([clinic], professionals, { gender: 'female', professionalType: 'dentist' })
        expect(ids(result?.healthcareProfessionals ?? [])).to.deep.equal(['f-dds'])
        expect(result?.listedProfessionalCount).to.equal(5)
    })

    it('drops a clinic with no matching doctor, even one that speaks the language', () => {
        const speaksEnglish = facility('speaks-english', [maleDoctor.id], { supportedLanguages: [Locale.EnUs] })
        const results = filterDirectory([speaksEnglish], professionals, { gender: 'female', languages: [Locale.EnUs] })
        expect(results).to.deep.equal([])
    })

    it('matches insurance only on a checked answer', () => {
        const takes = facility('takes', [], { japaneseInsurance: JapaneseInsurance.Accepted })
        const selfPay = facility('self-pay', [], { japaneseInsurance: JapaneseInsurance.NotAccepted })
        const unknown = facility('unknown', [])

        expect(ids(filterDirectory([takes, selfPay, unknown], [], { insurance: 'accepted' }))).to.deep.equal(['takes'])
        expect(ids(filterDirectory([takes, selfPay, unknown], [], { insurance: 'self-pay' }))).to.deep.equal(['self-pay'])
        expect(ids(filterDirectory([takes, selfPay, unknown], [], {}))).to.have.lengthOf(3)
    })

    it('matches a clinic that takes any picked payment, and never an empty list', () => {
        const cash = facility('cash', [], { paymentOptions: [{ paymentType: PaymentType.Cash, paymentBrands: [] }] })
        const card = facility('card', [], { paymentOptions: [{ paymentType: PaymentType.CreditCard, paymentBrands: [] }] })
        const unknown = facility('unknown', [])

        const results = filterDirectory([cash, card, unknown], [], {
            payments: [PaymentType.Cash, PaymentType.QrCode]
        })
        expect(ids(results)).to.deep.equal(['cash'])
    })

    it('narrows clinics by insurance and keeps all their doctors', () => {
        const takes = facility('takes', [femaleDoctor.id, maleDoctor.id], { japaneseInsurance: JapaneseInsurance.Accepted })
        const [result] = filterDirectory([takes], professionals, { insurance: 'accepted' })
        expect(result?.healthcareProfessionals).to.have.lengthOf(2)
    })
})

describe('more filters in the URL (#336)', () => {
    it('reads fixed words and drops anything else', () => {
        const state = parseSearchQuery({
            type: 'Dentist',
            gender: 'female',
            insurance: 'self-pay',
            payment: 'qr-code,cash,bitcoin,cash'
        })
        expect(state.professionalType).to.equal('dentist')
        expect(state.gender).to.equal('female')
        expect(state.insurance).to.equal('self-pay')
        expect(state.payments).to.deep.equal([PaymentType.Cash, PaymentType.QrCode])

        const junk = parseSearchQuery({ type: 'nurse', gender: 'unknown', insurance: 'travel', payment: 'gold' })
        expect([junk.professionalType, junk.gender, junk.insurance, junk.payments]).to.deep.equal([
            undefined,
            undefined,
            undefined,
            undefined
        ])
    })

    it('writes the shared link from fixed values only', () => {
        expect(buildSearchQuery({
            prefecture: 'tokyo',
            specialties: [Specialty.InternalMedicine],
            languages: [Locale.EnUs],
            professionalType: 'doctor',
            gender: 'female',
            insurance: 'accepted',
            payments: [PaymentType.CreditCard, PaymentType.Cash]
        })).to.deep.equal({
            specialty: 'internal-medicine',
            language: 'en',
            prefecture: 'tokyo',
            type: 'doctor',
            gender: 'female',
            insurance: 'accepted',
            payment: 'cash,credit-card'
        })
    })

    it('treats a payment list in another order as the same search', () => {
        expect(sameSearchQueryState({ payment: 'cash,credit-card' }, { payment: 'credit-card,cash' })).to.equal(true)
        expect(sameSearchQueryState({ gender: 'female' }, { gender: 'male' })).to.equal(false)
    })
})

describe('counting the more filters', () => {
    it('counts one per type, gender, and insurance, and one per payment type', () => {
        const filters = {
            professionalType: 'doctor',
            gender: 'female',
            payments: [PaymentType.Cash, PaymentType.QrCode]
        } as const
        expect(countMoreFilters({ ...filters, payments: [...filters.payments] })).to.equal(4)
        expect(hasActiveFilters({ insurance: 'accepted' })).to.equal(true)
    })

    it('treats only doctor facts as doctor filters', () => {
        expect(hasProfessionalFilters({ gender: 'male' })).to.equal(true)
        expect(hasProfessionalFilters({ professionalType: 'dentist' })).to.equal(true)
        expect(hasProfessionalFilters({ insurance: 'accepted', payments: [PaymentType.Cash] })).to.equal(false)
    })
})
