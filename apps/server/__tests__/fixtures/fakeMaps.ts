import { faker } from '@faker-js/faker'

/** A Maps feature id, `0x…:0x…` in hex, which the place id is built from. */
export function fakeMapsFeatureId(): string {
    return `0x${faker.string.hexadecimal({ length: 14, casing: 'lower', prefix: '' })}:0x1`
}

/** A clinic name no other row has, so a name match in a test can only find this row. */
export function uniqueClinicName(): string {
    return `${faker.company.name()} ${faker.string.alphanumeric(10)}`
}

/** A Maps place link for a name and pin, with the feature id when one is given. */
export function mapsPlaceUrl(name: string, pin: { latitude: number, longitude: number }, featureId?: string): string {
    const path = `https://www.google.com/maps/place/${encodeURIComponent(name).replaceAll('%20', '+')}`
    const data = featureId === undefined ? '' : `/data=!3m1!4b1!4m6!3m5!1s${featureId}`
    return `${path}/@${pin.latitude},${pin.longitude},17z${data}`
}
