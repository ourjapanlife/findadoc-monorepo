import { BookingBankAccountType } from '@findadoc/graphql'

/**
 * Bank labels for a transfer. They stay Japanese in every language, as in the payment email,
 * because the patient's bank app and the clinic's passbook show them in Japanese.
 */
export const BANK_LABELS_JA = {
    bankName: '銀行名',
    bankBranch: '支店名',
    accountType: '口座種別',
    accountNumber: '口座番号',
    accountHolder: '口座名義'
} as const

export const ACCOUNT_TYPE_JA: Record<BookingBankAccountType, string> = {
    [BookingBankAccountType.Ordinary]: '普通',
    [BookingBankAccountType.Checking]: '当座'
}

/** The fee in yen in the reader's language, such as "¥5,000". */
export function formatFeeJpy(feeJpy: number, locale: string): string {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'JPY' }).format(feeJpy)
}
