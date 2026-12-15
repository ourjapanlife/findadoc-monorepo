import { CareService } from '@findadoc/graphql'
import { normalizeCareServices } from '@findadoc/utils'

/** i18n keys for each CareService. A Record, so a new service fails typecheck until it has a label. */
export const CARE_SERVICE_LABEL_KEYS: Readonly<Record<CareService, string>> = {
    [CareService.StiTesting]: 'careServices.stiTesting',
    [CareService.HivCare]: 'careServices.hivCare',
    [CareService.Prep]: 'careServices.prep',
    [CareService.Pep]: 'careServices.pep',
    [CareService.DoxyPep]: 'careServices.doxyPep',
    [CareService.Contraception]: 'careServices.contraception',
    [CareService.EmergencyContraception]: 'careServices.emergencyContraception',
    [CareService.Abortion]: 'careServices.abortion',
    [CareService.GenderAffirmingCare]: 'careServices.genderAffirmingCare'
}

/** The list with one service checked or unchecked, in display order. */
export function toggleCareService(
    services: readonly CareService[],
    service: CareService,
    checked: boolean
): CareService[] {
    const others = services.filter(value => value !== service)
    return normalizeCareServices(checked ? [...others, service] : others)
}

/** The replacement list when the moderator changed it, or null when it is the same set. */
export function changedCareServices(
    current: readonly CareService[],
    original: readonly CareService[] | null | undefined
): CareService[] | null {
    const next = normalizeCareServices([...current])
    const previous = normalizeCareServices([...(original ?? [])])
    return next.join() === previous.join() ? null : next
}
