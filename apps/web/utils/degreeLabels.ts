import { Degree } from '@findadoc/graphql'

/** i18n keys for each Degree. A Record, so a new Degree fails typecheck until it has a name. */
export const DEGREE_NAME_KEYS: Readonly<Record<Degree, string>> = {
    [Degree.Cnm]: 'degreeNames.CNM',
    [Degree.Dc]: 'degreeNames.DC',
    [Degree.Dds]: 'degreeNames.DDS',
    [Degree.Dmd]: 'degreeNames.DMD',
    [Degree.Dnp]: 'degreeNames.DNP',
    [Degree.Do]: 'degreeNames.DO',
    [Degree.Dpm]: 'degreeNames.DPM',
    [Degree.Dpt]: 'degreeNames.DPT',
    [Degree.Dsw]: 'degreeNames.DSW',
    [Degree.DSc]: 'degreeNames.DSc',
    [Degree.Dvm]: 'degreeNames.DVM',
    [Degree.EdD]: 'degreeNames.EdD',
    [Degree.Md]: 'degreeNames.MD',
    [Degree.Mph]: 'degreeNames.MPH',
    [Degree.Np]: 'degreeNames.NP',
    [Degree.Od]: 'degreeNames.OD',
    [Degree.Pa]: 'degreeNames.PA',
    [Degree.PhD]: 'degreeNames.PhD',
    [Degree.PharmD]: 'degreeNames.PharmD',
    [Degree.PsyD]: 'degreeNames.PsyD'
}

/** "Doctor of Medicine (MD)": the reader's name for the degree, then the code clinics and moderators use. */
export function degreeLabel(degree: Degree, name: string): string {
    return `${name} (${degree})`
}

/** True when the query is part of the degree's code or its translated name, ignoring case. */
export function degreeMatchesQuery(degree: Degree, name: string, query: string): boolean {
    const target = query.trim().toLowerCase()
    if (!target) {
        return true
    }
    return degree.toLowerCase().includes(target) || name.toLowerCase().includes(target)
}
