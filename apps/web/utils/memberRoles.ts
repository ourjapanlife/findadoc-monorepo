/** The message key for each role title in `member_directory/members.json`. */
const MEMBER_ROLE_KEYS: Record<string, string> = {
    'Board Member': 'about.roles.boardMember',
    CEO: 'about.roles.ceo',
    'Co-Founder': 'about.roles.coFounder',
    'Community & Partnerships Advisor': 'about.roles.communityPartnershipsAdvisor',
    CTO: 'about.roles.cto',
    Design: 'about.roles.design',
    Developer: 'about.roles.developer',
    'Healthcare Strategy & Access Advisor': 'about.roles.healthcareStrategyAccessAdvisor',
    'Language Support': 'about.roles.languageSupport',
    'Medical & Social Welfare Expert': 'about.roles.medicalSocialWelfareExpert',
    'Moderation Lead': 'about.roles.moderationLead',
    'Public Health Expert': 'about.roles.publicHealthExpert',
    'Representative Director': 'about.roles.representativeDirector',
    'UI/UX Designer': 'about.roles.uiUxDesigner'
}

/**
 * A member's role in the reader's language. A title with no key shows as written,
 * so a new member never shows a missing-message key.
 */
export function memberRoleTitle(title: string, translate: (key: string) => string): string {
    const key = MEMBER_ROLE_KEYS[title]
    return key === undefined ? title : translate(key)
}

/** Every role title that has a message key, for the test that keeps the two in step. */
export const TRANSLATED_MEMBER_ROLES = Object.keys(MEMBER_ROLE_KEYS)
