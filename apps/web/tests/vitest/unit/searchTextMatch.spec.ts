import { describe, expect, it } from 'vitest'
import { MATCH_RANK, editDistance, matchRank, prepareText } from '~/utils/searchTextMatch'

function rank(names: string[], text: string) {
    return matchRank(names, prepareText(text))
}

describe('editDistance', () => {
    it('counts a swap of neighbours as one edit', () => {
        expect(editDistance('fever', 'fevre')).to.equal(1)
        expect(editDistance('dentist', 'dentst')).to.equal(1)
        expect(editDistance('cold', 'heat')).to.equal(4)
    })
})

describe('matchRank', () => {
    it('ranks a start above a later word, a phrase, and a typo', () => {
        expect(rank(['Dermatologist'], 'derm')).to.equal(MATCH_RANK.START)
        expect(rank(['ENT Specialist'], 'spec')).to.equal(MATCH_RANK.WORD)
        expect(rank(['fever'], 'I have a fever')).to.equal(MATCH_RANK.PHRASE)
        expect(rank(['Dermatologist'], 'dermatolgist')).to.equal(MATCH_RANK.TYPO)
    })

    it('does not match a short word inside another word', () => {
        expect(rank(['Dental'], 'ent')).to.equal(undefined)
    })

    it('forgives no typo in a word under four letters', () => {
        expect(rank(['flu'], 'flo')).to.equal(undefined)
    })

    it('forgives no typo when the typed word is under four letters', () => {
        expect(rank(['rash'], 'ash')).to.equal(undefined)
        expect(rank(['flu'], 'i have flu')).to.equal(MATCH_RANK.PHRASE)
    })

    it('allows one word between the words of a name', () => {
        expect(rank(['chest hurts'], 'my chest really hurts')).to.equal(MATCH_RANK.PHRASE)
        expect(rank(['chest hurts'], 'chest is fine but my leg hurts')).to.equal(undefined)
        expect(rank(['सास फेर्न गाह्रो'], 'सास फेर्न धेरै गाह्रो छ')).to.equal(MATCH_RANK.PHRASE)
    })

    it('keeps Devanagari vowel signs, which tell words apart', () => {
        expect(rank(['छाती'], 'छाता')).to.equal(undefined)
        expect(rank(['छाती'], 'छाती')).to.equal(MATCH_RANK.START)
    })

    it('reads an apostrophe as a word break, the same in the name and the text', () => {
        expect(rank(['can\'t breathe'], 'I can\'t breathe')).to.equal(MATCH_RANK.PHRASE)
    })

    it('needs every word of a longer name in the text', () => {
        expect(rank(['chest pain'], 'my chest hurts')).to.equal(undefined)
        expect(rank(['chest pain'], 'bad chest pian today')).to.equal(MATCH_RANK.TYPO)
    })

    it('folds width, case, and accents', () => {
        expect(rank(['Pédiatre'], 'PEDIATRE')).to.equal(MATCH_RANK.START)
        expect(rank(['皮膚科'], 'ひふ')).to.equal(undefined)
        expect(rank(['皮膚科'], '皮膚')).to.equal(MATCH_RANK.START)
    })
})
