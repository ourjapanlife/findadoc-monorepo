import { CareService, SpecialtyCategory } from '@findadoc/graphql'
import { SPECIALTY_CATEGORY_DISPLAY_ORDER, specialtiesInGroup, type VocabularyLabels } from './specialties.js'

/**
 * Services a facility offers that are not medical departments: STI testing, PrEP, contraception, and
 * so on. They live on the facility (`facilities.care_services`), not on a professional. An empty list
 * is unknown. A moderator records a service only from the clinic's own site or a call.
 */

/** Every CareService in the order pickers and pills list them. A test checks each value appears once. */
export const CARE_SERVICES: readonly CareService[] = [
    CareService.StiTesting,
    CareService.HivCare,
    CareService.Prep,
    CareService.Pep,
    CareService.DoxyPep,
    CareService.Contraception,
    CareService.EmergencyContraception,
    CareService.Abortion,
    CareService.GenderAffirmingCare
]

const CARE_SERVICE_SET: ReadonlySet<string> = new Set(CARE_SERVICES)

export function isCareService(value: unknown): value is CareService {
    return typeof value === 'string' && CARE_SERVICE_SET.has(value)
}

/**
 * The care areas each service counts toward in search. A Record, so a new service fails typecheck until
 * it has one. A service can count toward several: contraception is both sexual & reproductive health and
 * women's health.
 */
export const CARE_SERVICE_AREAS: Readonly<Record<CareService, readonly SpecialtyCategory[]>> = {
    [CareService.StiTesting]: [SpecialtyCategory.SexualAndReproductiveHealth],
    [CareService.HivCare]: [SpecialtyCategory.SexualAndReproductiveHealth],
    [CareService.Prep]: [SpecialtyCategory.SexualAndReproductiveHealth, SpecialtyCategory.LgbtqCare],
    [CareService.Pep]: [SpecialtyCategory.SexualAndReproductiveHealth, SpecialtyCategory.LgbtqCare],
    [CareService.DoxyPep]: [SpecialtyCategory.SexualAndReproductiveHealth, SpecialtyCategory.LgbtqCare],
    [CareService.Contraception]: [SpecialtyCategory.SexualAndReproductiveHealth, SpecialtyCategory.WomensHealth],
    [CareService.EmergencyContraception]: [
        SpecialtyCategory.SexualAndReproductiveHealth,
        SpecialtyCategory.WomensHealth
    ],
    [CareService.Abortion]: [SpecialtyCategory.SexualAndReproductiveHealth, SpecialtyCategory.WomensHealth],
    [CareService.GenderAffirmingCare]: [SpecialtyCategory.LgbtqCare]
}

/** The services that count toward one care area, in display order. Empty for most areas. */
export function careServicesInArea(area: SpecialtyCategory): CareService[] {
    return CARE_SERVICES.filter(service => CARE_SERVICE_AREAS[service].includes(area))
}

/** English and Japanese labels, matching `careServices.*` in the web's en.json and ja.json. */
export const CARE_SERVICE_LABELS: Readonly<Record<CareService, VocabularyLabels>> = {
    [CareService.StiTesting]: { nameEn: 'STI testing', nameJa: '性感染症検査' },
    [CareService.HivCare]: { nameEn: 'HIV care', nameJa: 'HIV診療' },
    [CareService.Prep]: { nameEn: 'PrEP (HIV prevention)', nameJa: 'PrEP（HIV曝露前予防）' },
    [CareService.Pep]: { nameEn: 'PEP (after possible HIV exposure)', nameJa: 'PEP（HIV曝露後予防）' },
    [CareService.DoxyPep]: { nameEn: 'Doxy-PEP (STI prevention)', nameJa: 'ドキシペップ（性感染症予防）' },
    [CareService.Contraception]: { nameEn: 'Contraception', nameJa: '避妊（低用量ピルなど）' },
    [CareService.EmergencyContraception]: { nameEn: 'Emergency contraception', nameJa: '緊急避妊' },
    [CareService.Abortion]: { nameEn: 'Abortion', nameJa: '人工妊娠中絶' },
    [CareService.GenderAffirmingCare]: { nameEn: 'Gender-affirming care', nameJa: '性別違和・性別不合の医療' }
}

/**
 * Other words for each service, in English and Japanese, that people type into search. A Record, so a new
 * service fails typecheck until it has some. Search help only.
 */
export const CARE_SERVICE_SEARCH_ALIASES: Readonly<Record<CareService, readonly string[]>> = {
    [CareService.StiTesting]: ['std test', 'sti test', 'std check', 'std testing', 'sti testing', 'std', 'sti', 'hiv test',
        'chlamydia', 'gonorrhea', 'gonorrhoea', 'syphilis', 'herpes', 'genital warts', 'hpv', 'trichomoniasis',
        '性病検査', '性病', 'クラミジア', '淋病', '梅毒', 'ヘルペス', 'HIV検査'],
    [CareService.HivCare]: ['hiv test', 'hiv treatment', 'hiv positive', 'エイズ', 'HIV検査', 'HIV陽性'],
    [CareService.Prep]: ['pre-exposure prophylaxis', 'hiv prevention', 'hiv prevention pill', 'プレップ', 'HIV予防'],
    [CareService.Pep]: ['post-exposure prophylaxis', 'exposed to hiv', 'hiv exposure', 'hiv risk', 'needle stick',
        'ペップ', '曝露後予防', 'HIV暴露'],
    [CareService.DoxyPep]: ['doxypep', 'doxycycline'],
    [CareService.Contraception]: ['birth control', 'the pill', 'pill', 'iud', 'ピル', '低用量ピル', '避妊'],
    [CareService.EmergencyContraception]: ['morning-after pill', 'morning after pill', 'morning after', 'plan b',
        'emergency pill', 'pill after sex', 'ellaone', 'アフターピル', '緊急避妊薬', '緊急避妊', 'モーニングアフターピル'],
    [CareService.Abortion]: ['termination', 'pregnancy termination', 'end a pregnancy', 'end my pregnancy',
        'unwanted pregnancy', 'abortion pill', '中絶', '人工妊娠中絶', '中絶したい'],
    [CareService.GenderAffirmingCare]: ['hrt', 'hormone therapy', 'trans care', 'transition', 'gender identity', 'ホルモン療法']
}

/** The most services one facility may list: every value once. */
export const CARE_SERVICES_MAX = CARE_SERVICES.length

/** Why a service list is refused, or null when it is valid. */
export type CareServicesProblem = 'unknown_service' | 'duplicate' | 'too_many'

export function careServicesProblem(services: readonly unknown[]): CareServicesProblem | null {
    if (services.length > CARE_SERVICES_MAX) {
        return 'too_many'
    }
    if (!services.every(isCareService)) {
        return 'unknown_service'
    }
    return new Set(services).size === services.length ? null : 'duplicate'
}

/**
 * Known services, each once, in display order. A stored list may come back as a JSON string or hold a
 * value this build does not know; both are cleaned here instead of reaching a reader.
 */
export function normalizeCareServices(value: unknown): CareService[] {
    let list = value
    if (typeof list === 'string') {
        try {
            list = JSON.parse(list)
        } catch {
            return []
        }
    }
    if (!Array.isArray(list)) {
        return []
    }
    const present = new Set(list.filter(isCareService))
    return CARE_SERVICES.filter(service => present.has(service))
}

/**
 * The care areas a search picker offers, in display order: each holds a specialty a picker shows or a
 * service. The moderation specialty picker keeps `SPECIALTY_PICKER_GROUPS`, which has no service-only area.
 */
export function careAreasWithChoices(): SpecialtyCategory[] {
    return SPECIALTY_CATEGORY_DISPLAY_ORDER.filter(area => specialtiesInGroup(area).length > 0
        || careServicesInArea(area).length > 0)
}
