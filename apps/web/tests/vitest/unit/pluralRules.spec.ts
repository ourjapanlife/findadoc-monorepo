/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { createI18n } from 'vue-i18n'
import ruRU from '~/i18n/locales/ru.json'
import { PLURAL_RULES, russianPluralIndex } from '@findadoc/web-base/utils/pluralRules'

describe('russianPluralIndex', () => {
    it('picks zero, one, few, or many for a four-choice message', () => {
        const expected: Array<[number, number]> = [
            [0, 0], [1, 1], [2, 2], [4, 2], [5, 3], [11, 3], [12, 3], [14, 3],
            [21, 1], [22, 2], [25, 3], [101, 1], [111, 3], [1627, 3]
        ]
        for (const [count, index] of expected) {
            expect(russianPluralIndex(count, 4), String(count)).to.equal(index)
        }
    })

    it('keeps the default choice for messages with fewer choices', () => {
        expect(russianPluralIndex(21, 3)).to.equal(2)
        expect(russianPluralIndex(1, 3)).to.equal(1)
        expect(russianPluralIndex(1, 2)).to.equal(0)
        expect(russianPluralIndex(3, 2)).to.equal(1)
    })
})

describe('Russian counts in vue-i18n', () => {
    // The app's message typing names en-US as the base locale, so the Russian messages sit under that code here.
    const i18n = createI18n({
        legacy: false,
        locale: 'en-US',
        messages: { 'en-US': ruRU },
        missingWarn: false,
        pluralRules: { 'en-US': PLURAL_RULES['ru-RU'] ?? russianPluralIndex }
    })
    const { t } = i18n.global

    it('is the rule the app config uses for ru-RU', () => {
        expect(PLURAL_RULES['ru-RU']).to.equal(russianPluralIndex)
    })

    it('agrees the noun with the number', () => {
        expect(t('hubPage.facilityCount', 1)).to.equal('1 клиника')
        expect(t('hubPage.facilityCount', 2)).to.equal('2 клиники')
        expect(t('hubPage.facilityCount', 5)).to.equal('5 клиник')
        expect(t('hubPage.facilityCount', 11)).to.equal('11 клиник')
        expect(t('hubPage.facilityCount', 21)).to.equal('21 клиника')
        expect(t('hubPage.facilityCount', 22)).to.equal('22 клиники')
        expect(t('searchBar.resultsFound', 3)).to.equal('Найдено 3 результата')
        expect(t('searchBar.resultsFound', 0)).to.equal('Ничего не найдено')
    })

    it('still reads a three-choice label message the default way', () => {
        expect(t('hubPage.introWeekend', 21)).to.equal('Клиник, открытых в субботу или воскресенье: 21.')
    })
})
