import { describe, expect, it } from 'vitest'
import { CareService, Specialty, SpecialtyCategory, type Facility } from '@findadoc/graphql'
import {
    CARE_SEARCH_LIMIT,
    careFilterForSuggestion,
    careSearch,
    isCareSearchText,
    splitSearchWords,
    type CareSearchChoices,
    type CareSuggestion
} from '~/utils/careSearch'

function facility(id: string, nameEn: string, nameJa = nameEn): Facility {
    return { id, nameEn, nameJa } as unknown as Facility
}

const CHOICES: CareSearchChoices = {
    areas: [
        { code: SpecialtyCategory.Dental, label: 'Dental' },
        { code: SpecialtyCategory.SexualAndReproductiveHealth, label: 'Sexual and Reproductive Health' },
        { code: SpecialtyCategory.WomensHealth, label: 'Women\'s Health' }
    ],
    specialties: [
        { code: Specialty.Dentistry, label: 'Dentist' },
        { code: Specialty.ObstetricsAndGynecology, label: 'Gynecologist (Ob-Gyn)' },
        { code: Specialty.Otolaryngology, label: 'ENT Specialist (Otolaryngology)' },
        { code: Specialty.EntSpecialist, label: 'ENT Specialist' },
        { code: Specialty.Dermatology, label: 'Dermatologist' },
        { code: Specialty.InternalMedicine, label: 'Internal Medicine' },
        { code: Specialty.Pediatrics, label: 'Pediatrician' },
        { code: Specialty.Cardiology, label: 'Cardiologist' }
    ],
    services: [
        { code: CareService.Prep, label: 'PrEP (HIV prevention)' },
        { code: CareService.EmergencyContraception, label: 'Emergency contraception' }
    ],
    symptomLabel: key => ({ fever: 'Fever', chestPain: 'Chest pain' } as Record<string, string>)[key] ?? key
}

const label = (value: Facility) => value.nameEn

function careSearchSuggestions(text: string, choices: CareSearchChoices, facilities: Facility[], clinic: typeof label) {
    return careSearch(text, choices, facilities, clinic).suggestions
}

function codes(suggestions: CareSuggestion[]): string[] {
    return suggestions.map(suggestion => (suggestion.kind === 'clinic' ? `clinic:${suggestion.facility.id}` : suggestion.code))
}

describe('careSearchSuggestions', () => {
    it('finds a specialty by an everyday English name', () => {
        expect(codes(careSearchSuggestions('skin doctor', CHOICES, [], label))).to.deep.equal([Specialty.Dermatology])
        expect(codes(careSearchSuggestions('ob/gyn', CHOICES, [], label))).to.deep.equal([Specialty.ObstetricsAndGynecology])
    })

    it('finds a specialty by its Japanese department name, in any width', () => {
        expect(codes(careSearchSuggestions('耳鼻いんこう科', CHOICES, [], label))).to.deep.equal([Specialty.Otolaryngology])
        expect(codes(careSearchSuggestions('ＥＮＴ', CHOICES, [], label))).to.deep.equal([Specialty.Otolaryngology])
    })

    it('searches one kanji, which can already name a department', () => {
        expect(isCareSearchText('歯')).to.equal(true)
        expect(isCareSearchText('d')).to.equal(false)
        expect(codes(careSearchSuggestions('歯', CHOICES, [], label))).to.include(Specialty.Dentistry)
    })

    it('finds a service by another word for it, and files it under its first area', () => {
        const [first] = careSearchSuggestions('morning after pill', CHOICES, [], label)
        expect(first).to.deep.include({
            kind: 'service',
            code: CareService.EmergencyContraception,
            area: SpecialtyCategory.SexualAndReproductiveHealth
        })
    })

    it('puts names that start with the text before names that contain it', () => {
        // "Dent" starts Dental and Dentist; nothing else contains it.
        expect(codes(careSearchSuggestions('dent', CHOICES, [], label)))
            .to.deep.equal([SpecialtyCategory.Dental, Specialty.Dentistry])
    })

    it('never suggests a hidden specialty', () => {
        expect(codes(careSearchSuggestions('ent specialist', CHOICES, [], label))).to.not.include(Specialty.EntSpecialist)
    })

    it('suggests only care the current results offer', () => {
        // Contraception is a real service, but no clinic in these choices lists it.
        expect(codes(careSearchSuggestions('birth control', CHOICES, [], label))).to.deep.equal([])
    })

    it('lists clinics by name after care', () => {
        const clinics = [facility('f1', 'Dental Office Ebisu'), facility('f2', 'Sakura Clinic', 'さくらクリニック')]
        expect(codes(careSearchSuggestions('dental', CHOICES, clinics, label)))
            .to.deep.equal([SpecialtyCategory.Dental, Specialty.Dentistry, 'clinic:f1'])
        expect(codes(careSearchSuggestions('さくら', CHOICES, clinics, label))).to.deep.equal(['clinic:f2'])
    })

    it('keeps the list short and leaves room for clinics', () => {
        const clinics = Array.from({ length: 10 }, (_, index) => facility(`f${index}`, `Clinic ${index}`))
        const suggestions = careSearchSuggestions('clinic', CHOICES, clinics, label)
        expect(suggestions).to.have.length(CARE_SEARCH_LIMIT)
        expect(suggestions.every(suggestion => suggestion.kind === 'clinic')).to.equal(true)
    })

    it('suggests the doctors who see a symptom, said in a sentence', () => {
        const suggestions = careSearchSuggestions('I have a fever', CHOICES, [], label)
        expect(codes(suggestions)).to.deep.equal([Specialty.InternalMedicine, Specialty.Pediatrics])
        expect(suggestions[0]).to.deep.include({ symptom: { key: 'fever', label: 'Fever' } })
    })

    it('finds a symptom by its Japanese name inside a sentence', () => {
        expect(codes(careSearchSuggestions('熱があります、発熱です', CHOICES, [], label))).to.include(Specialty.InternalMedicine)
        expect(codes(careSearchSuggestions('咳が出る', CHOICES, [], label))).to.include(Specialty.InternalMedicine)
    })

    it('forgives a typo in a specialty or a symptom', () => {
        expect(codes(careSearchSuggestions('dermatolgist', CHOICES, [], label))).to.deep.equal([Specialty.Dermatology])
        expect(codes(careSearchSuggestions('i have a fevr', CHOICES, [], label))).to.include(Specialty.InternalMedicine)
    })

    it('flags an emergency symptom, even with a typo', () => {
        expect(careSearch('chest pain', CHOICES, [], label).emergency).to.equal(true)
        expect(careSearch('my chest pian', CHOICES, [], label).emergency).to.equal(true)
        expect(careSearch('fever', CHOICES, [], label).emergency).to.equal(false)
        expect(careSearch('I can\'t breathe', CHOICES, [], label).emergency).to.equal(true)
        expect(careSearch('I cannot breathe', CHOICES, [], label).emergency).to.equal(true)
        expect(careSearch('I cant breathe', CHOICES, [], label).emergency).to.equal(true)
    })

    it('suggests nothing for text too short to search', () => {
        expect(careSearchSuggestions(' d ', CHOICES, [facility('f1', 'Dental')], label)).to.deep.equal([])
    })
})

describe('careFilterForSuggestion', () => {
    it('sets an area on its own', () => {
        expect(careFilterForSuggestion({ kind: 'area', code: SpecialtyCategory.Dental, label: 'Dental' }, undefined))
            .to.deep.equal({ specialtyGroup: SpecialtyCategory.Dental, specialties: undefined, careServices: undefined })
    })

    it('keeps the picked area when it holds the service', () => {
        const suggestion = {
            kind: 'service',
            code: CareService.EmergencyContraception,
            label: 'Emergency contraception',
            area: SpecialtyCategory.SexualAndReproductiveHealth
        } as const
        expect(careFilterForSuggestion(suggestion, SpecialtyCategory.WomensHealth)).to.deep.equal({
            specialtyGroup: SpecialtyCategory.WomensHealth,
            specialties: undefined,
            careServices: [CareService.EmergencyContraception]
        })
        expect(careFilterForSuggestion(suggestion, SpecialtyCategory.Dental).specialtyGroup)
            .to.equal(SpecialtyCategory.SexualAndReproductiveHealth)
    })

    it('moves a specialty to its own area when the picked one does not hold it', () => {
        const suggestion = {
            kind: 'specialty',
            code: Specialty.Dentistry,
            label: 'Dentist',
            area: SpecialtyCategory.Dental
        } as const
        expect(careFilterForSuggestion(suggestion, SpecialtyCategory.WomensHealth)).to.deep.equal({
            specialtyGroup: SpecialtyCategory.Dental,
            specialties: [Specialty.Dentistry],
            careServices: undefined
        })
    })
})

describe('everyday sexual-health and pregnancy phrases', () => {
    const SEXUAL_HEALTH: CareSearchChoices = {
        areas: [],
        specialties: [Specialty.ObstetricsAndGynecology, Specialty.Urology, Specialty.InfectiousDiseases]
            .map(code => ({ code, label: code })),
        services: [CareService.EmergencyContraception, CareService.Pep, CareService.StiTesting, CareService.Abortion]
            .map(code => ({ code, label: code })),
        symptomLabel: key => key
    }
    const first = (text: string) => careSearchSuggestions(text, SEXUAL_HEALTH, [], label)

    it('puts the care that cannot wait first after unprotected sex', () => {
        for (const text of ['I had unprotected sex', 'had sex without a condom', 'we didn\'t use a condom', '避妊しなかった']) {
            expect(codes(first(text)).slice(0, 3), text).to.deep.equal([
                CareService.EmergencyContraception, CareService.Pep, CareService.StiTesting
            ])
        }
    })

    it('finds emergency contraception when a condom fails or a pill is missed', () => {
        for (const text of ['the condom slipped off', 'condom came off', 'ゴムが破れた', 'forgot my pill', 'plan b']) {
            expect(codes(first(text))[0], text).to.equal(CareService.EmergencyContraception)
        }
    })

    it('finds a gynecologist for a possible pregnancy', () => {
        for (const text of ['I think I am pregnant', 'positive pregnancy test', '妊娠したかも', 'つわり']) {
            expect(codes(first(text)), text).to.include(Specialty.ObstetricsAndGynecology)
        }
    })

    it('finds testing and PEP by the words people use', () => {
        expect(codes(first('hiv test'))).to.include(CareService.StiTesting)
        expect(codes(first('I think I was exposed to hiv'))).to.include(CareService.Pep)
        expect(codes(first('chlamydia'))).to.include(CareService.StiTesting)
        expect(codes(first('unwanted pregnancy'))).to.include(CareService.Abortion)
    })
})

describe('everyday mood and tiredness phrases', () => {
    const GENERAL: CareSearchChoices = {
        areas: [],
        specialties: [Specialty.Psychiatry, Specialty.PsychosomaticMedicine, Specialty.InternalMedicine, Specialty.FamilyMedicine]
            .map(code => ({ code, label: code })),
        services: [],
        symptomLabel: key => key
    }
    const symptomKeys = (text: string) => careSearchSuggestions(text, GENERAL, [], label)
        .flatMap(suggestion => (suggestion.kind === 'specialty' && suggestion.symptom ? [suggestion.symptom.key] : []))

    it('finds mood care for sad, said on its own or in a sentence', () => {
        for (const text of ['sad', 'I\'m sad', 'I feel so sad', 'feeling down', '悲しい', '気分が落ち込んでいる']) {
            expect(symptomKeys(text), text).to.include('lowMood')
        }
    })

    it('finds a general doctor for tiredness', () => {
        for (const text of ['tired', 'I am always tired', 'exhausted', 'no energy', 'だるい', '疲れやすい']) {
            expect(symptomKeys(text), text).to.include('fatigue')
            expect(codes(careSearchSuggestions(text, GENERAL, [], label)), text).to.include(Specialty.InternalMedicine)
        }
    })

    it('still finds a family doctor for low mood when no psychiatrist is listed', () => {
        const familyOnly = { ...GENERAL, specialties: [{ code: Specialty.FamilyMedicine, label: 'Family' }] }
        expect(codes(careSearchSuggestions('I feel sad', familyOnly, [], label))).to.deep.equal([Specialty.FamilyMedicine])
    })

    it('does not raise the emergency notice for mood or tiredness', () => {
        expect(careSearch('sad and tired', GENERAL, [], label).emergency).to.equal(false)
    })
})

describe('thoughts of suicide or self-harm', () => {
    const MENTAL: CareSearchChoices = {
        areas: [],
        specialties: [Specialty.Psychiatry, Specialty.InternalMedicine].map(code => ({ code, label: code })),
        services: [],
        symptomLabel: key => key
    }

    it('shows the crisis notice, not the 119 / #7119 notice, and still lists a psychiatrist', () => {
        for (const text of ['I want to die', 'suicidal', 'I keep hurting myself', '死にたい', '消えたい']) {
            const result = careSearch(text, MENTAL, [], label)
            expect(result.crisis, text).to.equal(true)
            expect(result.emergency, text).to.equal(false)
            expect(codes(result.suggestions), text).to.include(Specialty.Psychiatry)
        }
    })

    it('shows the crisis notice even when no psychiatrist is listed', () => {
        const none = { ...MENTAL, specialties: [] }
        expect(careSearch('kill myself', none, [], label).crisis).to.equal(true)
    })

    it('does not show the crisis notice for sadness or tiredness alone', () => {
        expect(careSearch('I feel sad and tired', MENTAL, [], label).crisis).to.equal(false)
    })
})

describe('words in the reader\'s language', () => {
    // Korean words as a locale file gives them; English and Japanese aliases are not Korean.
    const KOREAN: Record<string, string> = { lowMood: '슬퍼요; 우울해요', suicidalThoughts: '죽고 싶어요; 자해' }
    const korean: CareSearchChoices = {
        areas: [],
        specialties: [Specialty.Psychiatry].map(code => ({ code, label: code })),
        services: [],
        symptomLabel: key => key,
        symptomWords: key => splitSearchWords(KOREAN[key] ?? '')
    }

    it('finds a symptom by the words of the page\'s language', () => {
        expect(codes(careSearchSuggestions('너무 슬퍼요', korean, [], label))).to.deep.equal([Specialty.Psychiatry])
        expect(careSearch('죽고 싶어요', korean, [], label).crisis).to.equal(true)
    })

    it('finds nothing in that language without its words', () => {
        const withoutWords = { ...korean, symptomWords: undefined }
        expect(careSearchSuggestions('슬퍼요', withoutWords, [], label)).to.deep.equal([])
    })

    it('splits a message on semicolons, either width', () => {
        expect(splitSearchWords('发烧；发热; 高烧 ;')).to.deep.equal(['发烧', '发热', '高烧'])
    })
})
