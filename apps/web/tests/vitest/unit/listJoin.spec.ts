import { expect } from 'chai'
import { joinListForLocale, listSeparator } from '@/utils/listJoin'

describe('joinListForLocale', () => {
    it('joins Japanese and Chinese lists with the ideographic comma', () => {
        expect(joinListForLocale(['内科', '小児科'], 'ja-JP')).to.equal('内科、小児科')
        expect(listSeparator('zh-CN')).to.equal('、')
    })

    it('joins every other language with a comma and a space', () => {
        expect(joinListForLocale(['Internal Medicine', 'Pediatrics'], 'en-US')).to.equal('Internal Medicine, Pediatrics')
        expect(listSeparator('ko-KR')).to.equal(', ')
    })
})
