/**
 * The crisis lines the search box names when someone types thoughts of suicide or self-harm. Check the numbers
 * once a year on each line's own site, and keep their hours off our page, because the lines change them.
 */

/** TELL Lifeline listens in English across Japan. Number and page from telljp.com. */
export const TELL_LIFELINE = {
    phone: '0800-300-8355',
    tel: 'tel:0800-300-8355',
    url: 'https://telljp.com/lifeline/'
} as const

/**
 * Inochi no Denwa's national number, every day, in Japanese, from inochinodenwa.org. Its terms ask a site to
 * contact the federation before linking, so we give the number and no link to its site.
 */
export const INOCHI_NO_DENWA = {
    phone: '0570-783-556',
    tel: 'tel:0570-783-556'
} as const
