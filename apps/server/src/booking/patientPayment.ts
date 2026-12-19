import { BookingBankAccountType, type PatientPaymentInstructions } from '@findadoc/graphql'
import { paymentMethodFromAnswer } from '../services/staffBookingService.js'
import { isPaymentMethod } from './formDefinitions.js'
import { clinicPaymentDetails, payPayQrImage } from './paymentEmail.js'

/**
 * The payment instructions on the patient's manage page, for a visit that waits for payment.
 * They match the pending-payment email, so a patient who booked with SMS and no email can
 * still pay. Like the email, they carry the chosen method only and no other patient answer.
 */
export async function patientPaymentInstructions(input: {
    facilityId: string | null
    paymentAnswer: unknown
}): Promise<PatientPaymentInstructions> {
    const method = isPaymentMethod(input.paymentAnswer) ? input.paymentAnswer : null
    const details = await clinicPaymentDetails(input.facilityId)
    const card = method === 'creditCard' ? details.card : null
    const bank = method === 'bankTransfer' ? details.bank : null
    const qr = method === 'payPay' ? await payPayQrImage(details.payPayQrObjectKey) : null
    return {
        method: paymentMethodFromAnswer(method),
        feeJpy: details.feeJpy,
        cardUrl: card?.mode === 'fixed_link' ? card.url : null,
        cardSentByStaff: card?.mode === 'sent_by_staff',
        bank: bank === null
            ? null
            : {
                bankName: bank.bankName,
                bankBranch: bank.bankBranch,
                accountType: bank.accountType === 'checking'
                    ? BookingBankAccountType.Checking
                    : BookingBankAccountType.Ordinary,
                accountNumber: bank.accountNumber,
                accountHolder: bank.accountHolder
            },
        payPayQrDataUrl: qr === null ? null : `data:${qr.contentType};base64,${qr.content.toString('base64')}`
    }
}
