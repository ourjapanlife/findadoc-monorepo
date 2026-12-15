declare module '#clinic-directory' {
    import type { FacilitySearchResult } from '@findadoc/web-base/utils/searchDirectory'

    const directory: Record<string, FacilitySearchResult>
    export default directory
}

declare module '#doctor-directory' {
    import type { ProfessionalSearchResult } from './utils/clinicPrerender'

    const directory: Record<string, ProfessionalSearchResult>
    export default directory
}

declare module '#prerender-cities' {
    import type { CityOption } from '@findadoc/web-base/utils/cityOptions'

    /** The official city list fetched for this generate. `baked` is false outside generate and in the browser. */
    const cities: { baked: boolean, cities: CityOption[] }
    export default cities
}

declare module '#generated-prefecture-hubs' {
    /** Prefecture hub paths for this generate, or `null` outside generate. */
    const hubs: string[] | null
    export default hubs
}

declare module '#generated-facet-paths' {
    /** Specialty/language facet paths for this generate, or `null` outside generate. */
    const paths: string[] | null
    export default paths
}

declare module '#directory-stats' {
    import type { DirectoryStats } from './utils/directoryStats'

    /** Counts and prefectures from this generate's directory, or `null` outside generate. */
    const stats: DirectoryStats | null
    export default stats
}

declare module '#generated-directory-paths' {
    /** Unlocalized clinic, doctor, hub, and facet paths this generate renders, or `null` outside generate. */
    const paths: string[] | null
    export default paths
}
