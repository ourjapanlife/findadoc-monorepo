import { describe, expect, it } from 'vitest'
import members from '../../../member_directory/members.json'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { memberRoleTitle, TRANSLATED_MEMBER_ROLES } from '../../../utils/memberRoles'

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../..')

describe('memberRoleTitle', () => {
    it('has a message for every role title on the about page', () => {
        const titles = new Set([...members.members, ...members.board, ...members.cofounders].map(member => member.title))
        expect([...titles].filter(title => !TRANSLATED_MEMBER_ROLES.includes(title))).toEqual([])
    })

    it('names each role with an English message that matches the stored title', () => {
        const en: unknown = JSON.parse(readFileSync(join(ROOT_DIR, 'i18n/locales/en.json'), 'utf8'))
        const roles = (en as { about: { roles: Record<string, string> } }).about.roles
        for (const title of TRANSLATED_MEMBER_ROLES) {
            expect(memberRoleTitle(title, key => roles[key.replace('about.roles.', '')] ?? key)).toBe(title)
        }
    })

    it('shows a title that has no message as written', () => {
        expect(memberRoleTitle('Advisor', key => `translated ${key}`)).toBe('Advisor')
    })
})
