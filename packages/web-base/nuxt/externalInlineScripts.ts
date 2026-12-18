import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { defineNuxtModule } from '@nuxt/kit'
import { externalizeInlineScripts, hasBlockedInlineScript, inlineScriptFileName } from '../utils/inlineScripts'

/**
 * For an app whose CSP allows scripts from its own origin only (the admin and clinics stacks in
 * `infra/lib/`), so no page may carry an inline script. Inline `app.head` scripts, such as the layer's theme bootstrap, become
 * files here, because the browser adds them again after load. After `nuxi generate` renders each
 * HTML shell, any inline script left, such as Nuxt's runtime config, becomes a file too.
 */
export default defineNuxtModule({
    meta: { name: 'external-inline-scripts' },
    setup(_options, nuxt) {
        const assetsDir = nuxt.options.app.buildAssetsDir.replace(/^\/|\/$/g, '')
        const assetsPath = `${nuxt.options.app.baseURL.replace(/\/$/, '')}/${assetsDir}/`
        // The dev server serves no generated files; the policy only applies to the deployed build.
        if (nuxt.options.dev) {
            return
        }

        const headScripts: Array<{ fileName: string, contents: string }> = []
        nuxt.options.app.head.script = (nuxt.options.app.head.script ?? []).map(script => {
            if (!('innerHTML' in script) || typeof script.innerHTML !== 'string') {
                return script
            }
            const fileName = inlineScriptFileName(script.innerHTML)
            headScripts.push({ fileName, contents: script.innerHTML })
            // Same entry and attributes, with a file in place of its body.
            const external = Object.assign({}, script, { src: `${assetsPath}${fileName}` })
            Reflect.deleteProperty(external, 'innerHTML')
            return external
        })

        nuxt.hook('nitro:build:public-assets', async nitro => {
            const dir = join(nitro.options.output.publicDir, assetsDir)
            await mkdir(dir, { recursive: true })
            await Promise.all(headScripts.map(script => writeFile(join(dir, script.fileName), script.contents)))
        })

        nuxt.hook('nitro:init', nitro => {
            nitro.hooks.hook('prerender:generate', async route => {
                if (typeof route.contents !== 'string' || route.fileName?.endsWith('.html') !== true) {
                    return
                }
                const { html, scripts: external } = externalizeInlineScripts(route.contents, assetsPath)
                if (hasBlockedInlineScript(html)) {
                    throw new Error(`${route.route} has an inline script the admin CSP would block`)
                }
                for (const script of external) {
                    const file = join(nitro.options.output.publicDir, script.path)
                    await mkdir(dirname(file), { recursive: true })
                    await writeFile(file, script.contents)
                }
                route.contents = html
            })
        })
    }
})
