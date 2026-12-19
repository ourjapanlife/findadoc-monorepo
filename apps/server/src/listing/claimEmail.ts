import { renderEmail, type BookingEmail, type EmailSection } from '../booking/emailCopy.js'

/**
 * The contact code email for a listing claim. It goes to the email already on the listing, so
 * whoever reads the clinic's mail passes the code on. Japanese first, then English.
 */

type ClaimEmailCopy = {
    subject: string
    intro: string
    claimant: string
    title: string
    code: string
    howTo: string
    notYou: string
    why: string
}

const COPY: Record<'ja-JP' | 'en-US', ClaimEmailCopy> = {
    'ja-JP': {
        subject: '掲載情報の管理申請の確認コード',
        intro: 'Find a Doc に掲載中の貴院の情報を管理したいという申請がありました。',
        claimant: '申請者',
        title: '役職',
        code: '確認コード',
        howTo: '申請者ご本人か、申請者をご存じの場合は、このコードを申請ページに入力してください（申請者にお伝えください）。コードは次の確認コードを送るまで有効です。',
        notYou: '心当たりがない場合は、このメールを破棄し、コードを誰にも伝えないでください。',
        why: 'このメールは、Find a Doc の掲載情報にあるメールアドレスにお送りしています。'
    },
    'en-US': {
        subject: 'Code to manage your listing',
        intro: 'Someone asked to manage your clinic\'s listing on Find a Doc.',
        claimant: 'Asked by',
        title: 'Role',
        code: 'Code',
        howTo: 'If this is you, or someone you work with, type this code on the claim page or pass it to them. It works until a new code is sent.',
        notYou: 'If you don\'t know about this, delete this email and do not share the code.',
        why: 'We sent this to the email on your Find a Doc listing.'
    }
}

const LOCALES = ['ja-JP', 'en-US'] as const

/** The email that carries a claim's contact code to the listing's email. */
export function claimContactCodeEmail(input: {
    clinicNameJa: string
    clinicNameEn: string
    claimantName: string
    claimantTitle: string
    code: string
}): BookingEmail {
    const subject = `${COPY['ja-JP'].subject} / ${COPY['en-US'].subject} · ${input.clinicNameJa}`
    const sections: EmailSection[] = LOCALES.map(locale => {
        const copy = COPY[locale]
        return {
            lang: locale,
            blocks: [
                { kind: 'paragraph', text: copy.intro },
                {
                    kind: 'details',
                    rows: [
                        { label: copy.claimant, value: input.claimantName, fixed: true },
                        { label: copy.title, value: input.claimantTitle, fixed: true },
                        { label: copy.code, value: input.code, fixed: true }
                    ]
                },
                { kind: 'paragraph', text: copy.howTo },
                { kind: 'paragraph', text: copy.notYou },
                { kind: 'paragraph', text: copy.why }
            ]
        }
    })
    return renderEmail(subject, sections, { name: `${input.clinicNameJa} / ${input.clinicNameEn}`, color: null })
}
