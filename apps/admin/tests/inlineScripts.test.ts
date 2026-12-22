import { describe, expect, it } from 'vitest'
import { externalizeInlineScripts, hasBlockedInlineScript } from '@findadoc/web-base/utils/inlineScripts'

describe('inline scripts', () => {
    it('moves each inline script into a file and keeps its place and attributes', () => {
        const html = '<head><script>window.a=1</script><script type="module" src="/_nuxt/entry.js"></script></head>'
          + '<body><script data-x="1">b()</script></body>'

        const result = externalizeInlineScripts(html, '/_nuxt/')

        expect(result.scripts.map(script => script.contents)).toEqual(['window.a=1', 'b()'])
        expect(result.html).toContain(`<script src="${result.scripts[0]?.path}"></script>`)
        expect(result.html).toContain(`<script data-x="1" src="${result.scripts[1]?.path}"></script>`)
        expect(result.html.indexOf(result.scripts[0]?.path ?? '')).toBeLessThan(result.html.indexOf('/_nuxt/entry.js'))
        expect(hasBlockedInlineScript(result.html)).toBe(false)
    })

    it('leaves JSON data blocks alone, since the browser does not run them', () => {
        const html = '<script type="application/json" id="__NUXT_DATA__">[1]</script>'

        expect(externalizeInlineScripts(html, '/_nuxt/')).toEqual({ html, scripts: [] })
        expect(hasBlockedInlineScript(html)).toBe(false)
    })

    it('names a file by its contents, so a rebuild with the same script keeps the same name', () => {
        const first = externalizeInlineScripts('<script>x()</script>', '/_nuxt/')
        const second = externalizeInlineScripts('<script>x()</script>', '/_nuxt/')

        expect(first.scripts[0]?.path).toBe(second.scripts[0]?.path)
        expect(first.scripts[0]?.path).toMatch(/^\/_nuxt\/inline-[0-9a-f]{16}\.js$/)
    })

    it('flags an import map, which the policy blocks and no file can replace', () => {
        const html = '<script type="importmap">{"imports":{}}</script>'

        expect(externalizeInlineScripts(html, '/_nuxt/').scripts).toEqual([])
        expect(hasBlockedInlineScript(html)).toBe(true)
    })
})
