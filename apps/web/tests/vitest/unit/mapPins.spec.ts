/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { clusterMarkerContent, mapPins, pinPosition, unmappedCounts } from '@/utils/mapPins'

describe('clusterMarkerContent', () => {
    it('gives the cluster image an empty alt, because the marker title names the cluster', () => {
        const image = clusterMarkerContent('data:image/svg+xml;base64,PHN2Zy8+').querySelector('img')

        expect(image?.getAttribute('alt')).to.equal('')
        expect(image?.getAttribute('src')).to.equal('data:image/svg+xml;base64,PHN2Zy8+')
    })
})

describe('mapPins', () => {
    it('leaves a facility with no coordinates off the map instead of placing it in Tokyo', () => {
        const pins = mapPins([
            { id: 'hiroshima', nameEn: 'Hiroshima Clinic', mapLatitude: 34.39, mapLongitude: 132.46 },
            { id: 'imported', nameEn: 'Imported Clinic', mapLatitude: null, mapLongitude: null },
            { id: 'zero', nameEn: 'Zero Pin', mapLatitude: 0, mapLongitude: 0 }
        ])

        expect(pins).to.deep.equal([
            { id: 'hiroshima', position: { lat: 34.39, lng: 132.46 }, title: 'Hiroshima Clinic' }
        ])
    })

    it('titles a pin with the Japanese name when there is no English one', () => {
        expect(mapPins([{ id: 'a', nameEn: '', nameJa: '広島クリニック', mapLatitude: 34.39, mapLongitude: 132.46 }])[0]?.title)
            .to.equal('広島クリニック')
    })
})

describe('pinPosition', () => {
    it('has no position for a facility without coordinates', () => {
        expect(pinPosition({ id: 'a', mapLatitude: null, mapLongitude: 132.46 })).to.equal(undefined)
    })
})

describe('unmappedCounts', () => {
    it('counts an online facility apart from an in-person facility with no pin', () => {
        expect(unmappedCounts([
            { id: 'mapped', mapLatitude: 34.39, mapLongitude: 132.46 },
            { id: 'telehealth', online: true, mapLatitude: null, mapLongitude: null },
            { id: 'gap', online: false, mapLatitude: null, mapLongitude: null }
        ])).to.deep.equal({ online: 1, missingPin: 1 })
    })

    it('does not count a mapped facility', () => {
        expect(unmappedCounts([{ id: 'a', mapLatitude: 34.39, mapLongitude: 132.46 }]))
            .to.deep.equal({ online: 0, missingPin: 0 })
    })
})
