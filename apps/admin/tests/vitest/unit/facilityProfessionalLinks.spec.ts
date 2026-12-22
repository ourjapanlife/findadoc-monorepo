/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { RelationshipAction, type Relationship } from '@findadoc/graphql'
import {
    PROFESSIONAL_LINK_STATE,
    addProfessionalLink,
    addedProfessionalIds,
    professionalLinkRows,
    removeProfessionalLink,
    undoProfessionalRemoval
} from '~/utils/facilityProfessionalLinks'

const create = (id: string): Relationship => ({ otherEntityId: id, action: RelationshipAction.Create })
const remove = (id: string): Relationship => ({ otherEntityId: id, action: RelationshipAction.Delete })

describe('professionalLinkRows', () => {
    it('lists saved links first, then new ones tagged as added', () => {
        expect(professionalLinkRows(['hp-1', 'hp-2'], [create('hp-3')])).to.deep.equal([
            { id: 'hp-1', state: PROFESSIONAL_LINK_STATE.linked },
            { id: 'hp-2', state: PROFESSIONAL_LINK_STATE.linked },
            { id: 'hp-3', state: PROFESSIONAL_LINK_STATE.added }
        ])
    })

    it('keeps a saved link marked for removal in the list, so it can be undone', () => {
        expect(professionalLinkRows(['hp-1'], [remove('hp-1')])).to.deep.equal([
            { id: 'hp-1', state: PROFESSIONAL_LINK_STATE.removing }
        ])
    })
})

describe('addProfessionalLink', () => {
    it('adds a professional once', () => {
        const once = addProfessionalLink([], [], 'hp-1')
        expect(once).to.deep.equal([create('hp-1')])
        expect(addProfessionalLink([], once, 'hp-1')).to.deep.equal([create('hp-1')])
    })

    it('undoes a pending removal instead of linking a saved professional twice', () => {
        expect(addProfessionalLink(['hp-1'], [remove('hp-1')], 'hp-1')).to.deep.equal([])
    })
})

describe('removeProfessionalLink', () => {
    it('marks a saved link for removal on Update', () => {
        expect(removeProfessionalLink(['hp-1'], [], 'hp-1')).to.deep.equal([remove('hp-1')])
    })

    it('drops a new link that was never saved', () => {
        expect(removeProfessionalLink(['hp-1'], [create('hp-2'), remove('hp-1')], 'hp-2'))
            .to.deep.equal([remove('hp-1')])
    })
})

describe('undoProfessionalRemoval', () => {
    it('keeps the saved link and leaves new links alone', () => {
        expect(undoProfessionalRemoval([remove('hp-1'), create('hp-2')], 'hp-1')).to.deep.equal([create('hp-2')])
    })
})

describe('addedProfessionalIds', () => {
    it('creates a facility with the professionals the moderator added', () => {
        expect(addedProfessionalIds([create('hp-1'), remove('hp-2'), create('hp-3')])).to.deep.equal(['hp-1', 'hp-3'])
    })
})
