/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { focusMainContent, shouldFocusMainAfterNavigation } from '@/utils/routeFocus'

function route(fullPath: string, matched: readonly unknown[] = [{}]) {
    const path = fullPath.split(/[?#]/)[0] ?? fullPath
    return { path, fullPath, matched }
}

describe('shouldFocusMainAfterNavigation', () => {
    it('moves focus when the visitor opens another page', () => {
        expect(shouldFocusMainAfterNavigation(route('/about'), route('/'))).to.equal(true)
        expect(shouldFocusMainAfterNavigation(route('/ja-JP/about'), route('/ja-JP'))).to.equal(true)
    })

    it('leaves focus alone on the first load', () => {
        expect(shouldFocusMainAfterNavigation(route('/about'), route('/', []))).to.equal(false)
    })

    it('leaves focus alone when only the query or hash changes', () => {
        expect(shouldFocusMainAfterNavigation(route('/search?type=doctor'), route('/search'))).to.equal(false)
        expect(shouldFocusMainAfterNavigation(route('/privacypolicy#cookies'), route('/privacypolicy'))).to.equal(false)
    })

    it('leaves focus on the language select after a language switch', () => {
        expect(shouldFocusMainAfterNavigation(route('/ja-JP/about'), route('/about'))).to.equal(false)
    })
})

describe('focusMainContent', () => {
    afterEach(() => {
        document.body.innerHTML = ''
    })

    it('focuses <main> without making it a tab stop', () => {
        document.body.innerHTML = '<a href="/about">About</a><main><h1>About</h1></main>'

        expect(focusMainContent(document)).to.equal(true)
        const main = document.querySelector('main')
        expect(document.activeElement).to.equal(main)
        expect(main?.getAttribute('tabindex')).to.equal('-1')
    })

    it('does nothing on a page without <main>', () => {
        document.body.innerHTML = '<div>No main</div>'

        expect(focusMainContent(document)).to.equal(false)
    })
})
