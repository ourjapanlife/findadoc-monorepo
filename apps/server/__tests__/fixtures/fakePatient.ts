import { faker } from '@faker-js/faker'

export type FakePatient = { email: string, phone: string, fullName: string, reason: string }

/**
 * A random patient for the default booking form. The phone is a Japanese mobile number in domestic form,
 * in an assigned range: 070-0, 080-0, and 090-0 are not, so SMS refuses them.
 */
export function fakePatient(): FakePatient {
    return {
        email: faker.internet.exampleEmail(),
        phone: faker.helpers.fromRegExp(/0[789]0-[1-9][0-9]{3}-[0-9]{4}/),
        fullName: faker.person.fullName(),
        reason: faker.lorem.sentence()
    }
}

/** The default booking form's answers for a patient. */
export function patientAnswers(patient: FakePatient): Array<{ fieldId: string, value: string }> {
    return [
        { fieldId: 'email', value: patient.email },
        { fieldId: 'phone', value: patient.phone },
        { fieldId: 'fullName', value: patient.fullName },
        { fieldId: 'reason', value: patient.reason }
    ]
}
