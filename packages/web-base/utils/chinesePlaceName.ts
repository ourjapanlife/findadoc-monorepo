/**
 * Japanese place-name characters and their Simplified Chinese forms, in matching order.
 * It covers every character in the prefecture and municipality names whose Simplified form
 * differs (県 → 县, 東 → 东, 島 → 岛). Kana, 々, and characters with no Simplified form
 * (栃, 埼, 潟) stay as written, the way Chinese writes those places.
 */
const JAPANESE_FORMS = [
    '亀倉値倶備児剣務勝勢呉員唄喬塚塩増売姫対岡島嶋嵐巣巻帯帰広張徳恵愛戸掛摂時曇曽東',
    '栄桜條検楽様標樹橋檜檮歳気沢浜淵渋満滝濃瀬灘焼熱爾発県稲穂積竈竜築籠糸紀紋納紗結',
    '綱網綾総練縄績羅習聖脇舘芸荘華葉蓮蔵薩藍蘂蘇蘭覇見観訓訪設読調諏論諫諸謝護豊貝賀',
    '軽輪農辺遠郷釧鈴銚鋸錦鍋鎌鏡長門開間関陸陽隠階雲霧韮頃須頓頭風飛飯飾養館馬駒魚鮫',
    '鮭鯖鰐鰺鳥鳩鳴鴨鴻鶴鷲鷹黒龍別呂場孫宮後極湯烏産種義興舎進達沖壱騨庫'
].join('')

const SIMPLIFIED_FORMS = [
    '龟仓值俱备儿剑务胜势吴员呗乔冢盐增卖姬对冈岛岛岚巢卷带归广张德惠爱户挂摄时昙曾东',
    '荣樱条检乐样标树桥桧梼岁气泽滨渊涩满泷浓濑滩烧热尔发县稻穗积灶龙筑笼丝纪纹纳纱结',
    '纲网绫总练绳绩罗习圣胁馆艺庄华叶莲藏萨蓝蕊苏兰霸见观训访设读调诹论谏诸谢护丰贝贺',
    '轻轮农边远乡钏铃铫锯锦锅镰镜长门开间关陆阳隐阶云雾韭顷须顿头风飞饭饰养馆马驹鱼鲛',
    '鲑鲭鳄鲹鸟鸠鸣鸭鸿鹤鹫鹰黑龙别吕场孙宫后极汤乌产种义兴舍进达冲壹驒库'
].join('')

const JAPANESE_CHARACTERS = [...JAPANESE_FORMS]
const SIMPLIFIED_CHARACTERS = [...SIMPLIFIED_FORMS]

const SIMPLIFIED_BY_JAPANESE: ReadonlyMap<string, string> = new Map(
    JAPANESE_CHARACTERS.map((character, index) => [character, SIMPLIFIED_CHARACTERS[index] ?? character])
)

/** A Japanese place name written for Chinese readers: 愛知県 → 爱知县, 鹿児島県 → 鹿儿岛县. */
export function chinesePlaceName(nameJa: string): string {
    return [...nameJa].map(character => SIMPLIFIED_BY_JAPANESE.get(character) ?? character).join('')
}

/** Both form lists, for the test that keeps them the same length. */
export const PLACE_NAME_FORM_COUNTS = {
    japanese: JAPANESE_CHARACTERS.length,
    simplified: SIMPLIFIED_CHARACTERS.length
} as const
