import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { describe, expect, it } from 'vitest'
import ModerationDataTable from '~/components/moderation-panel/ModerationDataTable.vue'
import type { ModerationTableRow } from '~/utils/moderationTable'

const i18n = createI18n({
    legacy: false,
    locale: 'en-US',
    missingWarn: false,
    fallbackWarn: false,
    messages: {
        'en-US': {
            common: { loading: 'Loading' },
            moderationTable: { noResults: "No results for '{q}'" }
        }
    }
})

const ROW: ModerationTableRow = {
    id: 'facility-1',
    href: '/my-page/edit-facility/facility-1',
    testId: 'mod-facility-list-item-1',
    linkColumn: 'name',
    badges: [],
    cells: { name: 'Fake Clinic' }
}

function mountTable(loading: boolean, rows: ModerationTableRow[], overrides: { error?: string, search?: string } = {}) {
    return mount(ModerationDataTable, {
        props: {
            columnStorageKey: 'test',
            columns: [{ id: 'name', label: 'Name' }],
            rows,
            emptyLabel: 'No results',
            loading,
            error: overrides.error ?? '',
            search: overrides.search ?? '',
            offset: 0,
            totalItems: rows.length,
            pageSize: 25,
            sort: null,
            selectable: false,
            selectedIds: [],
            selectedNames: [],
            pageSelection: 'none',
            pending: false,
            results: []
        },
        global: {
            plugins: [i18n],
            stubs: { ModListContainerItem: true, Pagination: true, SVGLookingGlass: true }
        }
    })
}

describe('ModerationDataTable loading', () => {
    it('shows skeleton rows instead of "no results" while the first page is in flight', () => {
        const wrapper = mountTable(true, [])

        expect(wrapper.find('[data-testid="mod-table-loading"]').exists()).toBe(true)
        expect(wrapper.find('[aria-busy="true"]').exists()).toBe(true)
        expect(wrapper.find('[data-testid="mod-table-empty"]').exists()).toBe(false)
        expect(wrapper.text()).not.toContain('No results')
    })

    it('shows "no results" once the request finished with no rows', () => {
        const wrapper = mountTable(false, [])

        expect(wrapper.find('[data-testid="mod-table-loading"]').exists()).toBe(false)
        expect(wrapper.find('[data-testid="mod-table-empty"]').text()).toContain('No results')
    })

    it('keeps the current rows under Chiko while the next page loads', () => {
        const wrapper = mountTable(true, [ROW])

        expect(wrapper.find('[data-testid="mod-table-loading-overlay"]').exists()).toBe(true)
        expect(wrapper.find('[data-testid="mod-table-empty"]').exists()).toBe(false)
    })

    it('shows the error with Retry instead of an empty list when the load failed', async () => {
        const wrapper = mountTable(false, [], { error: 'Submissions could not be loaded.' })

        expect(wrapper.find('[data-testid="mod-table-empty"]').exists()).toBe(false)
        expect(wrapper.find('[role="alert"]').text()).toBe('Submissions could not be loaded.')
        await wrapper.find('[data-testid="mod-table-retry"]').trigger('click')
        expect(wrapper.emitted('retry')).toHaveLength(1)
    })

    it('names the search that found nothing and offers to clear it', async () => {
        const wrapper = mountTable(false, [], { search: '  Zephyr ' })

        expect(wrapper.find('[data-testid="mod-table-no-results"]').text()).toBe("No results for 'Zephyr'")
        await wrapper.find('[data-testid="mod-table-clear-search"]').trigger('click')
        expect(wrapper.emitted('clear-search')).toHaveLength(1)
    })
})
