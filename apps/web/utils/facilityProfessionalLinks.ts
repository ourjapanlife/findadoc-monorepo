import { RelationshipAction, type Relationship } from '@findadoc/graphql'

/** How one professional shows in a facility's list: saved, new and unsaved, or saved and waiting to be removed. */
export const PROFESSIONAL_LINK_STATE = {
    linked: 'linked',
    added: 'added',
    removing: 'removing'
} as const

export type ProfessionalLinkState = typeof PROFESSIONAL_LINK_STATE[keyof typeof PROFESSIONAL_LINK_STATE]

export type ProfessionalLinkRow = {
    id: string
    state: ProfessionalLinkState
}

function hasRelation(relations: readonly Relationship[], id: string, action: RelationshipAction): boolean {
    return relations.some(relation => relation.otherEntityId === id && relation.action === action)
}

/**
 * One list for the facility's professionals: saved links in their saved order, then the new ones.
 * A saved link with a pending delete is `removing`, so the moderator can still undo it.
 */
export function professionalLinkRows(
    linkedIds: readonly string[],
    relations: readonly Relationship[]
): ProfessionalLinkRow[] {
    const saved = linkedIds.map(id => ({
        id,
        state: hasRelation(relations, id, RelationshipAction.Delete)
            ? PROFESSIONAL_LINK_STATE.removing
            : PROFESSIONAL_LINK_STATE.linked
    }))
    const added = relations
        .filter(relation => relation.action === RelationshipAction.Create && !linkedIds.includes(relation.otherEntityId))
        .map(relation => ({ id: relation.otherEntityId, state: PROFESSIONAL_LINK_STATE.added }))
    return [...saved, ...added]
}

/** Links a professional. Picking a saved one that is waiting to be removed undoes the removal instead. */
export function addProfessionalLink(
    linkedIds: readonly string[],
    relations: readonly Relationship[],
    id: string
): Relationship[] {
    if (linkedIds.includes(id)) {
        return undoProfessionalRemoval(relations, id)
    }
    if (hasRelation(relations, id, RelationshipAction.Create)) {
        return [...relations]
    }
    return [...relations, { otherEntityId: id, action: RelationshipAction.Create }]
}

/** Marks a saved link for removal on Update, or drops a new link that was never saved. */
export function removeProfessionalLink(
    linkedIds: readonly string[],
    relations: readonly Relationship[],
    id: string
): Relationship[] {
    if (!linkedIds.includes(id)) {
        return relations.filter(relation => relation.otherEntityId !== id)
    }
    if (hasRelation(relations, id, RelationshipAction.Delete)) {
        return [...relations]
    }
    return [...relations, { otherEntityId: id, action: RelationshipAction.Delete }]
}

/** Keeps a saved link that was marked for removal. */
export function undoProfessionalRemoval(relations: readonly Relationship[], id: string): Relationship[] {
    return relations.filter(relation => !(relation.otherEntityId === id && relation.action === RelationshipAction.Delete))
}

/** The ids a new facility is created with: every link the moderator added. */
export function addedProfessionalIds(relations: readonly Relationship[]): string[] {
    return relations
        .filter(relation => relation.action === RelationshipAction.Create)
        .map(relation => relation.otherEntityId)
}
