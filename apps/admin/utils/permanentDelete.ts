/** The word an admin types to delete a record permanently. It is the same in every language. */
export const DELETE_CONFIRMATION_WORD = 'DELETE'

/** True when the typed text is the confirmation word, ignoring case and surrounding spaces. */
export function deleteIsConfirmed(typed: string): boolean {
    return typed.trim().toUpperCase() === DELETE_CONFIRMATION_WORD
}
