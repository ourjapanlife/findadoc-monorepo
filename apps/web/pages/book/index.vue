<script setup lang="ts">
import { createError, definePageMeta, navigateTo, useRoute } from '#imports'
import { useI18n } from 'vue-i18n'
import { useClinicLandingMode, useRequestHost } from '~/composables/useClinicLanding'
import { bookPageUrl } from '@findadoc/web-base/utils/booking/bookUrl'
import { parseBookingQuery } from '@findadoc/web-base/utils/booking/query'
import { fetchClinicHostTarget } from '~/utils/clinicHostTargets'
import { clinicLandingHostSlug, clinicLandingPreviewFlag } from '~/utils/clinicLanding'

/**
 * Clinic hostname bounce: `{slug}.findadoc.jp/book` sends the visitor to the book app,
 * `book.findadoc.jp/{facilityId}`, with the same query params. On the main site it is a 404:
 * the site's old `/book/*` addresses redirect to the book app at the hosting layer.
 */
definePageMeta({
    layout: 'clinic-landing',
    ssr: false,
    middleware: ['online-clinic-preview']
})

const route = useRoute()
const { locale } = useI18n()
const mode = useClinicLandingMode()
const { host, hostname } = useRequestHost()
const slug = clinicLandingHostSlug(hostname)

if (mode === 'off' || slug === undefined) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const loaded = await fetchClinicHostTarget(slug)
if (loaded === null) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const clinicId = loaded.facilityId ?? loaded.clinicSiteId
if (clinicId === null || clinicId === undefined || clinicId === '') {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const target = bookPageUrl(clinicId, {
    localeCode: String(locale.value),
    requestHost: host,
    query: parseBookingQuery(route.query as Record<string, unknown>),
    // The middleware let this visitor through on the clinic host. The cookie does not
    // cross hosts, so in preview mode the book app gets `?preview=1`.
    preview: mode === 'preview' ? '1' : clinicLandingPreviewFlag(route.query.preview)
})
await navigateTo(target, { redirectCode: 302, external: true })
</script>
