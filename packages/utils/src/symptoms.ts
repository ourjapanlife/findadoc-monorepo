import { CareService, Specialty } from '@findadoc/graphql'

/**
 * Symptoms the search box understands, and the kinds of doctor or clinic service that usually see them.
 * Search help only: it points someone to a department, the way a clinic's own list of departments does.
 * It is not diagnosis, triage, or advice. Our own rules, written from the departments' usual scope; do
 * not copy another site's mapping.
 *
 * An emergency entry shows the 119 / #7119 notice before any suggestion.
 *
 * A named doctor reviews this list before it ships, and again when it changes (`SYMPTOM_REVIEW`).
 */

export type SymptomEntry = {
    /** The i18n key under `symptoms.*`, and a stable id. */
    readonly key: string
    /** Departments that usually see it, most usual first. */
    readonly specialties: readonly Specialty[]
    readonly services?: readonly CareService[]
    /** Show the 119 / #7119 notice first. */
    readonly emergency?: boolean
    /** Words people type, in English and Japanese, on top of the label in each locale. */
    readonly aliases: readonly string[]
}

/** Who reviewed `SYMPTOMS`, and when. Both stay null until a named doctor has reviewed the list. */
export const SYMPTOM_REVIEW: { readonly reviewedBy: string | null, readonly lastReviewed: string | null } = {
    reviewedBy: null,
    lastReviewed: null
}

export const SYMPTOMS: readonly SymptomEntry[] = [
    {
        key: 'chestPain',
        specialties: [Specialty.Cardiology, Specialty.EmergencyMedicine],
        emergency: true,
        aliases: ['chest pain', 'chest hurts', 'chest tightness', 'heart attack', '胸の痛み', '胸が痛い', '胸痛']
    },
    {
        key: 'troubleBreathing',
        specialties: [Specialty.Pulmonology, Specialty.EmergencyMedicine],
        emergency: true,
        aliases: ['trouble breathing', 'cant breathe', 'can\'t breathe', 'cannot breathe', 'can not breathe',
            'short of breath', 'shortness of breath', '息苦しい', '呼吸困難', '息ができない']
    },
    {
        key: 'strokeSigns',
        specialties: [Specialty.Neurology, Specialty.Neurosurgery, Specialty.EmergencyMedicine],
        emergency: true,
        aliases: ['stroke', 'face drooping', 'slurred speech', 'numb on one side', 'weak on one side',
            '脳卒中', 'ろれつが回らない', '顔がゆがむ', '片側のしびれ']
    },
    {
        key: 'fever',
        specialties: [Specialty.InternalMedicine, Specialty.FamilyMedicine, Specialty.GeneralMedicine, Specialty.Pediatrics],
        aliases: ['fever', 'high temperature', 'temperature', '発熱', '熱が', '熱っぽい', '高熱']
    },
    {
        key: 'coldOrFlu',
        specialties: [Specialty.InternalMedicine, Specialty.FamilyMedicine, Specialty.Otolaryngology, Specialty.Pediatrics],
        aliases: ['cold', 'flu', 'influenza', 'covid', 'runny nose', '風邪', 'かぜ', 'インフルエンザ', '鼻水', 'コロナ']
    },
    {
        key: 'cough',
        specialties: [Specialty.InternalMedicine, Specialty.Pulmonology, Specialty.Pediatrics],
        aliases: ['cough', 'coughing', '咳', '咳が', 'せき']
    },
    {
        key: 'soreThroat',
        specialties: [Specialty.Otolaryngology, Specialty.InternalMedicine],
        aliases: ['sore throat', 'throat hurts', 'throat pain', '喉が痛い', 'のどが痛い', '喉の痛み']
    },
    {
        key: 'headache',
        specialties: [Specialty.InternalMedicine, Specialty.Neurology],
        aliases: ['headache', 'migraine', 'head hurts', '頭痛', '頭が痛い', '偏頭痛', '片頭痛']
    },
    {
        key: 'dizziness',
        specialties: [Specialty.Otolaryngology, Specialty.Neurology, Specialty.InternalMedicine],
        aliases: ['dizzy', 'dizziness', 'vertigo', 'めまい', '目眩']
    },
    {
        key: 'stomachPain',
        specialties: [Specialty.Gastroenterology, Specialty.InternalMedicine],
        aliases: ['stomach ache', 'stomachache', 'stomach pain', 'tummy ache', 'abdominal pain', '腹痛', 'お腹が痛い',
            '胃が痛い', '胃痛']
    },
    {
        key: 'diarrheaOrVomiting',
        specialties: [Specialty.Gastroenterology, Specialty.InternalMedicine, Specialty.Pediatrics],
        aliases: ['diarrhea', 'diarrhoea', 'vomiting', 'throwing up', 'nausea', 'food poisoning', '下痢', '嘔吐',
            '吐き気', '食中毒']
    },
    {
        key: 'skinRash',
        specialties: [Specialty.Dermatology],
        aliases: ['rash', 'itchy skin', 'itching', 'hives', 'eczema', 'acne', 'pimples', '発疹', 'かゆみ', '湿疹',
            'じんましん', 'にきび', 'ニキビ']
    },
    {
        key: 'toothache',
        specialties: [Specialty.Dentistry, Specialty.OralSurgery],
        aliases: ['toothache', 'tooth ache', 'tooth hurts', 'tooth pain', 'broken tooth', 'bleeding gums', '歯が痛い',
            '歯痛', '虫歯', '歯ぐきの出血']
    },
    {
        key: 'earPain',
        specialties: [Specialty.Otolaryngology],
        aliases: ['ear pain', 'earache', 'ear hurts', 'blocked ear', 'hearing loss', '耳が痛い', '耳の痛み', '耳鳴り',
            '聞こえにくい']
    },
    {
        key: 'eyeProblem',
        specialties: [Specialty.Ophthalmology, Specialty.Optometry],
        aliases: ['eye pain', 'red eye', 'pink eye', 'itchy eyes', 'blurry vision', 'eye infection', '目が痛い',
            '目の充血', 'ものもらい', '目のかゆみ', '視力']
    },
    {
        key: 'backOrJointPain',
        specialties: [Specialty.OrthopedicSurgery, Specialty.Physiotherapy],
        aliases: ['back pain', 'neck pain', 'joint pain', 'knee pain', 'shoulder pain', 'sprain', 'broken bone',
            'fracture', '腰痛', '腰が痛い', '肩こり', '膝が痛い', '関節痛', '捻挫', '骨折']
    },
    {
        key: 'allergy',
        specialties: [Specialty.AllergyAndImmunology, Specialty.Otolaryngology],
        aliases: ['allergy', 'allergies', 'hay fever', 'pollen', 'sneezing', 'アレルギー', '花粉症', 'くしゃみ']
    },
    {
        key: 'urinaryPain',
        specialties: [Specialty.Urology],
        aliases: ['painful urination', 'burning when peeing', 'uti', 'urinary tract infection', 'bladder infection',
            '排尿痛', '膀胱炎', '頻尿']
    },
    {
        key: 'periodProblem',
        specialties: [Specialty.ObstetricsAndGynecology],
        aliases: ['period pain', 'irregular period', 'missed period', 'heavy period', 'cramps', '生理痛', '生理不順',
            '月経痛', '生理が来ない']
    },
    {
        key: 'pregnancy',
        specialties: [Specialty.ObstetricsAndGynecology],
        aliases: ['pregnant', 'pregnancy test', 'prenatal', '妊娠', '妊婦健診']
    },
    {
        key: 'stiWorry',
        specialties: [Specialty.Urology, Specialty.ObstetricsAndGynecology, Specialty.InfectiousDiseases],
        services: [CareService.StiTesting],
        aliases: ['unprotected sex', 'discharge', 'sti symptoms', 'std symptoms', '性病が心配', 'おりもの']
    },
    {
        key: 'emergencyContraceptionNeed',
        specialties: [Specialty.ObstetricsAndGynecology],
        services: [CareService.EmergencyContraception],
        aliases: ['condom broke', 'missed pill', 'forgot my pill', 'コンドームが破れた', '避妊に失敗']
    },
    {
        key: 'lowMood',
        specialties: [Specialty.Psychiatry, Specialty.PsychosomaticMedicine],
        aliases: ['depressed', 'depression', 'anxious', 'anxiety', 'panic attack', 'stress', 'cant sleep', 'insomnia',
            'うつ', '不安', 'パニック', '眠れない', '不眠']
    }
]
