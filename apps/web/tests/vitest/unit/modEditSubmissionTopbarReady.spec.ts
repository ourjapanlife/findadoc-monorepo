import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import { SubmissionKind, type Submission } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'

vi.mock('@findadoc/web-base/utils/graphql', () => ({
    gqlClient: { request: vi.fn() },
    graphQLClientRequestWithRetry: vi.fn(() => Promise.resolve({ data: {} }))
}))

const { default: ModEditSubmissionTopbar } = await import('~/components/moderation-panel/ModEditSubmissionTopbar.vue')
const { useModerationSubmissionsStore } = await import('~/stores/moderationSubmissionsStore')
const { useModerationSubmissionUnsavedStore } = await import('~/stores/moderationSubmissionUnsavedStore')

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

// Fake row only.
const LISTING = {
    id: 'submission-in-url',
    kind: SubmissionKind.Listing,
    createdDate: '2026-11-01T00:00:00.000Z',
    updatedDate: '2026-11-01T00:00:00.000Z',
    googleMapsUrl: 'https://maps.google.com/?cid=1',
    healthcareProfessionalName: 'Example Doctor',
    isApproved: false,
    isRejected: false,
    isUnderReview: true,
    spokenLanguages: []
} satisfies Submission

const ACTION_TEST_IDS = [
    'mod-edit-submission-approve-button',
    'mod-edit-submission-approve-next-button',
    'mod-edit-submission-reject-button',
    'mod-edit-submission-reject-next-button'
]

function disabledActions(wrapper: ReturnType<typeof mount>) {
    return ACTION_TEST_IDS.filter(testId =>
        wrapper.get(`[data-testid="${testId}"]`).attributes('disabled') !== undefined)
}

describe('submission topbar before the listing form is ready', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        const submissions = useModerationSubmissionsStore()
        submissions.selectedSubmissionId = LISTING.id
        submissions.selectedSubmissionData = LISTING
    })

    it('keeps every approve and reject button disabled, the "and next" ones included', async () => {
        const unsaved = useModerationSubmissionUnsavedStore()
        unsaved.setEditSubmissionFormReady(false)
        const wrapper = mount(ModEditSubmissionTopbar, { global: { plugins: [i18n] } })

        expect(disabledActions(wrapper)).toEqual(ACTION_TEST_IDS)

        unsaved.setEditSubmissionFormReady(true)
        await wrapper.vm.$nextTick()

        expect(disabledActions(wrapper)).toEqual([])
    })
})
