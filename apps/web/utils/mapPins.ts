import { hasUsableMapPin } from '@findadoc/utils'

export type MapPin = { id: string, position: { lat: number, lng: number }, title: string }

type PinSource = {
    id: string
    nameEn?: string | null
    nameJa?: string | null
    mapLatitude?: number | null
    mapLongitude?: number | null
    online?: boolean | null
}

/** The position of a facility's pin, or undefined when it has no usable coordinates. */
export function pinPosition(facility: PinSource): MapPin['position'] | undefined {
    const { mapLatitude: lat, mapLongitude: lng } = facility
    return hasUsableMapPin(lat, lng) ? { lat: lat as number, lng: lng as number } : undefined
}

/**
 * The pins the search map draws. A facility with no coordinates is left out, not drawn at a
 * default spot: that put every clinic from the #21 import, which stored only a Place ID, in
 * central Tokyo.
 */
export function mapPins(facilities: readonly PinSource[]): MapPin[] {
    return facilities.flatMap(facility => {
        const position = pinPosition(facility)
        return position
            ? [{ id: facility.id, position, title: facility.nameEn || facility.nameJa || 'Facility' }]
            : []
    })
}

/**
 * Why results are missing from the map. An online facility has no street address, so it never
 * has a pin and the note says it is online. A missing pin on an in-person facility is a data gap.
 */
export function unmappedCounts(facilities: readonly PinSource[]): { online: number, missingPin: number } {
    let online = 0
    let missingPin = 0
    for (const facility of facilities) {
        if (pinPosition(facility)) {
            continue
        }
        if (facility.online === true) {
            online++
        } else {
            missingPin++
        }
    }
    return { online, missingPin }
}

/**
 * The content of a cluster marker: the numbered pin image. The marker's title names the cluster for
 * screen readers, so the image is decorative and has an empty alt.
 */
export function clusterMarkerContent(iconSrc: string): HTMLDivElement {
    const content = document.createElement('div')
    const image = document.createElement('img')
    image.src = iconSrc
    image.alt = ''
    image.className = 'block h-18 w-20'
    content.append(image)
    return content
}
