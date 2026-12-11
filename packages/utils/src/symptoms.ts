import { CareService, Specialty } from '@findadoc/graphql'

/**
 * Symptoms the search box understands, and the kinds of doctor or clinic service that usually see them.
 * Search help only: it points someone to a department, the way a clinic's own list of departments does.
 * It is not diagnosis, triage, or advice. Our own rules, written from the departments' usual scope; do
 * not copy another site's mapping.
 *
 * An emergency entry shows the 119 / #7119 notice before any suggestion, and a crisis entry shows the 119 and
 * crisis-line notice. The list improves from feedback; a change keeps every emergency and crisis entry and adds
 * a test for it.
 *
 * `aliases` are English and Japanese and are searched on every page. Each locale adds its own words under
 * `symptomSearchWords.*` in its locale file.
 */

export type SymptomEntry = {
    /** The i18n key under `symptoms.*`, and a stable id. */
    readonly key: string
    /** Departments that usually see it, most usual first. */
    readonly specialties: readonly Specialty[]
    readonly services?: readonly CareService[]
    /** Show the 119 / #7119 notice first. */
    readonly emergency?: boolean
    /** Thoughts of suicide or self-harm: show the 119 and crisis-line notice first. */
    readonly crisis?: boolean
    /** Words people type, in English and Japanese, on top of the label and words in each locale. */
    readonly aliases: readonly string[]
}

export const SYMPTOMS: readonly SymptomEntry[] = [
    {
        key: 'chestPain',
        specialties: [Specialty.Cardiology, Specialty.EmergencyMedicine],
        emergency: true,
        aliases: ['chest pain', 'chest hurts', 'chest tightness', 'chest pressure', 'heart pain', 'heart attack', '胸の痛み',
            '胸が痛い', '胸痛', '胸が苦しい', '胸が締め付けられる']
    },
    {
        key: 'troubleBreathing',
        specialties: [Specialty.Pulmonology, Specialty.EmergencyMedicine],
        emergency: true,
        aliases: ['trouble breathing', 'cant breathe', 'can\'t breathe', 'cannot breathe', 'can not breathe',
            'short of breath', 'shortness of breath', 'hard to breathe', 'difficulty breathing', 'struggling to breathe',
            '息苦しい', '呼吸困難', '息ができない', '呼吸が苦しい', '息がしにくい']
    },
    {
        key: 'strokeSigns',
        specialties: [Specialty.Neurology, Specialty.Neurosurgery, Specialty.EmergencyMedicine],
        emergency: true,
        aliases: ['stroke', 'face drooping', 'slurred speech', 'numb on one side', 'weak on one side', 'face numb',
            '脳卒中', 'ろれつが回らない', '顔がゆがむ', '片側のしびれ']
    },
    {
        key: 'fever',
        specialties: [Specialty.InternalMedicine, Specialty.FamilyMedicine, Specialty.GeneralMedicine, Specialty.Pediatrics],
        aliases: ['fever', 'feverish', 'high temperature', 'temperature', 'chills', '発熱', '熱が', '熱っぽい', '高熱', '寒気']
    },
    {
        key: 'coldOrFlu',
        specialties: [Specialty.InternalMedicine, Specialty.FamilyMedicine, Specialty.Otolaryngology, Specialty.Pediatrics],
        aliases: ['cold', 'flu', 'influenza', 'covid', 'covid test', 'runny nose', 'stuffy nose', 'blocked nose',
            'sinus infection', '風邪', 'かぜ', 'インフルエンザ', '鼻水', '鼻づまり', 'コロナ', '副鼻腔炎']
    },
    {
        key: 'cough',
        specialties: [Specialty.InternalMedicine, Specialty.Pulmonology, Specialty.Pediatrics],
        aliases: ['cough', 'coughing', 'phlegm', 'wheezing', '咳', '咳が', 'せき', '痰']
    },
    {
        key: 'soreThroat',
        specialties: [Specialty.Otolaryngology, Specialty.InternalMedicine],
        aliases: ['sore throat', 'throat hurts', 'throat pain', 'strep throat', 'tonsillitis', '喉が痛い', 'のどが痛い',
            '喉の痛み', '扁桃炎']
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
        aliases: ['stomach ache', 'stomachache', 'stomach pain', 'stomach hurts', 'tummy ache', 'belly pain',
            'abdominal pain', 'heartburn', 'acid reflux', 'constipation', '腹痛', 'お腹が痛い', '胸やけ', '便秘',
            '胃が痛い', '胃痛']
    },
    {
        key: 'diarrheaOrVomiting',
        specialties: [Specialty.Gastroenterology, Specialty.InternalMedicine, Specialty.Pediatrics],
        aliases: ['diarrhea', 'diarrhoea', 'vomiting', 'throwing up', 'nausea', 'feel sick', 'food poisoning',
            'stomach bug', 'norovirus', '下痢', '嘔吐', '吐き気', '吐いた', '食中毒', 'ノロウイルス']
    },
    {
        key: 'skinRash',
        specialties: [Specialty.Dermatology],
        aliases: ['rash', 'itchy skin', 'itching', 'hives', 'eczema', 'acne', 'pimples', 'bug bite', 'insect bite',
            'sunburn', 'mole', 'wart', '発疹', 'かゆみ', '湿疹', '虫刺され', '日焼け', 'ほくろ', 'いぼ',
            'じんましん', 'にきび', 'ニキビ']
    },
    {
        key: 'toothache',
        specialties: [Specialty.Dentistry, Specialty.OralSurgery],
        aliases: ['toothache', 'tooth ache', 'tooth hurts', 'tooth pain', 'broken tooth', 'chipped tooth', 'cavity',
            'lost filling', 'wisdom tooth', 'bleeding gums', 'swollen gums', '歯が痛い', '親知らず', '詰め物が取れた',
            '歯痛', '虫歯', '歯ぐきの出血']
    },
    {
        key: 'earPain',
        specialties: [Specialty.Otolaryngology],
        aliases: ['ear pain', 'earache', 'ear hurts', 'ear infection', 'blocked ear', 'ringing in ears', 'tinnitus',
            'hearing loss', '耳が痛い', '耳の痛み', '中耳炎', '耳鳴り',
            '聞こえにくい']
    },
    {
        key: 'eyeProblem',
        specialties: [Specialty.Ophthalmology, Specialty.Optometry],
        aliases: ['eye pain', 'red eye', 'pink eye', 'conjunctivitis', 'stye', 'itchy eyes', 'dry eyes', 'blurry vision',
            'eye infection', 'contact lenses', 'glasses prescription', '目が痛い', '結膜炎', 'ドライアイ', 'コンタクト',
            '目の充血', 'ものもらい', '目のかゆみ', '視力']
    },
    {
        key: 'backOrJointPain',
        specialties: [Specialty.OrthopedicSurgery, Specialty.Physiotherapy],
        aliases: ['back pain', 'lower back pain', 'hurt my back', 'neck pain', 'stiff neck', 'joint pain', 'knee pain',
            'shoulder pain', 'sprain', 'sprained ankle', 'pulled muscle', 'sports injury', 'broken bone',
            'fracture', '腰痛', '腰が痛い', 'ぎっくり腰', '肩こり', '首が痛い', '膝が痛い', '関節痛', '捻挫', '骨折']
    },
    {
        key: 'allergy',
        specialties: [Specialty.AllergyAndImmunology, Specialty.Otolaryngology],
        aliases: ['allergy', 'allergies', 'allergic reaction', 'hay fever', 'pollen', 'sneezing', 'food allergy',
            'アレルギー', '花粉症', 'くしゃみ', '食物アレルギー']
    },
    {
        key: 'urinaryPain',
        specialties: [Specialty.Urology],
        aliases: ['painful urination', 'burning when peeing', 'it hurts to pee', 'peeing a lot', 'blood in urine', 'uti',
            'urinary tract infection', 'bladder infection', 'kidney stone', '排尿痛', '膀胱炎', '頻尿', '血尿', '尿路結石']
    },
    {
        key: 'periodProblem',
        specialties: [Specialty.ObstetricsAndGynecology],
        aliases: ['period pain', 'painful period', 'irregular period', 'missed period', 'late period', 'period is late',
            'heavy period', 'cramps', 'pms', 'menopause', '生理痛', '生理不順', '月経痛', '生理が来ない',
            '生理が遅れている', '更年期']
    },
    {
        key: 'pregnancy',
        specialties: [Specialty.ObstetricsAndGynecology],
        aliases: ['pregnant', 'pregnancy test', 'prenatal', 'morning sickness', 'expecting a baby',
            '妊娠', '妊娠検査', '妊娠検査薬', '妊婦健診', 'つわり']
    },
    {
        // The care that cannot wait comes first: emergency contraception and PEP work only within days.
        key: 'unprotectedSex',
        specialties: [Specialty.ObstetricsAndGynecology, Specialty.Urology, Specialty.InfectiousDiseases],
        services: [CareService.EmergencyContraception, CareService.Pep, CareService.StiTesting],
        aliases: ['unprotected sex', 'sex without a condom', 'sex without protection', 'no condom', 'without a condom',
            'didnt use a condom', 'didn\'t use a condom', 'risky sex', '避妊しなかった', '避妊せず', 'コンドームなし',
            'コンドームをつけずに', 'ゴムなし']
    },
    {
        key: 'stiWorry',
        specialties: [Specialty.Urology, Specialty.ObstetricsAndGynecology, Specialty.InfectiousDiseases],
        services: [CareService.StiTesting],
        aliases: ['discharge', 'sti symptoms', 'std symptoms', 'burning down there', 'genital sore', 'genital itch',
            'bumps down there', '性病が心配', '性病かも', 'おりもの', '陰部のかゆみ']
    },
    {
        key: 'emergencyContraceptionNeed',
        specialties: [Specialty.ObstetricsAndGynecology],
        services: [CareService.EmergencyContraception],
        aliases: ['condom broke', 'condom broken', 'condom slipped', 'condom came off', 'missed pill', 'forgot my pill',
            'コンドームが破れた', 'コンドームが外れた', 'ゴムが破れた', 'ゴムが外れた',
            '避妊に失敗', '避妊失敗', 'ピルを飲み忘れた']
    },
    {
        key: 'lowMood',
        specialties: [Specialty.Psychiatry, Specialty.PsychosomaticMedicine, Specialty.FamilyMedicine],
        aliases: ['depressed', 'depression', 'sad', 'sadness', 'unhappy', 'feeling down', 'feel down', 'low mood',
            'hopeless', 'lonely', 'cant stop crying', 'can\'t stop crying', 'anxious', 'anxiety',
            'worried all the time', 'panic attack', 'stress', 'stressed', 'burnout', 'burned out', 'burnt out',
            'cant sleep', 'can\'t sleep', 'insomnia', 'counseling', 'therapist', 'mental health',
            'うつ', '鬱', '憂うつ', '憂鬱', '落ち込', '気分が沈む', '悲しい', '寂しい', '涙が止まらない', '不安',
            'パニック', '眠れない', '不眠', 'ストレス', '燃え尽き', 'カウンセリング']
    },
    {
        // Tiredness that lasts has many causes; a general doctor looks first, and mood is one of them.
        key: 'fatigue',
        specialties: [Specialty.InternalMedicine, Specialty.FamilyMedicine, Specialty.GeneralMedicine,
            Specialty.PsychosomaticMedicine],
        aliases: ['tired', 'tiredness', 'always tired', 'exhausted', 'exhaustion', 'fatigue', 'fatigued', 'no energy',
            'low energy', 'sleepy all the time', 'worn out', 'run down',
            '疲れ', 'つかれ', '疲れやすい', 'だるい', 'だるさ', '倦怠感', '疲労', '元気が出ない', '体がだるい']
    },
    {
        key: 'suicidalThoughts',
        specialties: [Specialty.Psychiatry, Specialty.PsychosomaticMedicine],
        crisis: true,
        aliases: ['suicide', 'suicidal', 'want to die', 'wanna die', 'kill myself', 'end my life', 'end it all',
            'no reason to live', 'self harm', 'self-harm', 'want to hurt myself', 'hurting myself', 'cutting myself',
            'overdose',
            '死にたい', '自殺', '消えたい', '生きていたくない', '生きるのがつらい', '自傷', 'リストカット', 'リスカ',
            '自分を傷つけ', 'オーバードーズ']
    }
]
