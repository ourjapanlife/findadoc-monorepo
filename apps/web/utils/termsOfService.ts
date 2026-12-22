/**
 * Terms sections in the order they are numbered in `termsPage.sections.*`. Each section
 * has a `heading`, then `p1`…`pN`, then its lettered subsections, each with a `heading`
 * and its own paragraphs. Paragraphs may hold `{privacyLink}` or `{email}`; the page fills them.
 */
export type TermsSubsection = { id: string, paragraphs: number }
export type TermsSection = { id: string, paragraphs: number, subsections: readonly TermsSubsection[] }

export const TERMS_SECTIONS: readonly TermsSection[] = [
    { id: 'acceptance', paragraphs: 1, subsections: [] },
    {
        id: 'use',
        paragraphs: 1,
        subsections: [
            { id: 'eligibility', paragraphs: 1 },
            { id: 'accounts', paragraphs: 1 },
            { id: 'accuracy', paragraphs: 1 }
        ]
    },
    {
        id: 'content',
        paragraphs: 0,
        subsections: [
            { id: 'directoryInformation', paragraphs: 1 },
            { id: 'license', paragraphs: 1 }
        ]
    },
    { id: 'privacy', paragraphs: 0, subsections: [{ id: 'privacyPolicy', paragraphs: 1 }] },
    {
        id: 'liability',
        paragraphs: 0,
        subsections: [
            { id: 'disclaimer', paragraphs: 1 },
            { id: 'noMedicalAdvice', paragraphs: 1 }
        ]
    },
    { id: 'termination', paragraphs: 1, subsections: [] },
    { id: 'changes', paragraphs: 1, subsections: [] },
    { id: 'law', paragraphs: 2, subsections: [] }
]

/** The message keys a section holds, in order: what each locale file must have. */
export function termsSectionKeys(section: TermsSection): string[] {
    return [
        'heading',
        ...paragraphKeys(section.paragraphs),
        ...section.subsections.map(subsection => subsection.id)
    ]
}

function paragraphKeys(count: number): string[] {
    return Array.from({ length: count }, (_, index) => `p${index + 1}`)
}

export type TermsBlock = { kind: 'h2' | 'h3' | 'p', keypath: string }

/** The page's headings and paragraphs in reading order, as message keys. */
export function termsBlocks(sections: readonly TermsSection[] = TERMS_SECTIONS): TermsBlock[] {
    return sections.flatMap(section => {
        const base = `termsPage.sections.${section.id}`
        return [
            { kind: 'h2', keypath: `${base}.heading` } as const,
            ...paragraphKeys(section.paragraphs).map(key => ({ kind: 'p', keypath: `${base}.${key}` }) as const),
            ...section.subsections.flatMap(subsection => [
                { kind: 'h3', keypath: `${base}.${subsection.id}.heading` } as const,
                ...paragraphKeys(subsection.paragraphs)
                    .map(key => ({ kind: 'p', keypath: `${base}.${subsection.id}.${key}` }) as const)
            ])
        ]
    })
}
