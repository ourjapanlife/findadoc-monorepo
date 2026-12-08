import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { duplicateMessageKeys, localeMessageProblems } from './localeMessages.js'

const layerI18nDirectory = path.dirname(fileURLToPath(import.meta.url))

export function allowedSameAsEnglishKeys(allowlist, filename) {
    const shared = Array.isArray(allowlist.all) ? allowlist.all : []
    const localeCode = filename.replace(/\.json$/, '')
    const local = Array.isArray(allowlist[localeCode]) ? allowlist[localeCode] : []
    return new Set([...shared, ...local])
}

export function localeFileProblems(localesDirectoryPath, allowlist) {
    const english = JSON.parse(fs.readFileSync(path.join(localesDirectoryPath, 'en.json'), 'utf8'))
    const localeFiles = fs.readdirSync(localesDirectoryPath)
        .filter(filename => filename.endsWith('.json') && filename !== 'en.json')
        .sort()

    const duplicateProblems = ['en.json', ...localeFiles].flatMap(filename =>
        duplicateMessageKeys(fs.readFileSync(path.join(localesDirectoryPath, filename), 'utf8'))
            .map(key => `${filename}: ${key}: duplicate key`))

    return [...duplicateProblems, ...localeFiles.flatMap(filename => {
        const translated = JSON.parse(fs.readFileSync(path.join(localesDirectoryPath, filename), 'utf8'))
        return localeMessageProblems(english, translated, allowedSameAsEnglishKeys(allowlist, filename))
            .map(problem => `${filename}: ${problem}`)
    })]
}

function reportProblems(problems) {
    const byFile = new Map()
    for (const problem of problems) {
        const splitAt = problem.indexOf(': ')
        const filename = problem.slice(0, splitAt)
        const detail = problem.slice(splitAt + 2)
        const rows = byFile.get(filename) ?? []
        rows.push(detail)
        byFile.set(filename, rows)
    }

    const lines = []
    for (const [filename, rows] of byFile) {
        lines.push(filename)
        for (const row of rows) {
            lines.push(row)
        }
        lines.push('')
    }
    const report = lines.join('\n')
    process.stdout.write(report)
    process.stderr.write(report)
}

/**
 * Top-level message groups found in more than one i18n directory. The layer's messages and an
 * app's messages merge at runtime, so a group lives in exactly one of them.
 */
export function overlappingGroups(i18nDirectories) {
    const owners = new Map()
    for (const directory of i18nDirectories) {
        const english = JSON.parse(fs.readFileSync(path.join(directory, 'locales', 'en.json'), 'utf8'))
        for (const group of Object.keys(english)) {
            owners.set(group, [...(owners.get(group) ?? []), directory])
        }
    }
    return [...owners].filter(([, directories]) => directories.length > 1)
        .map(([group, directories]) => `en.json: ${group}: defined in ${directories.join(' and ')}`)
}

/**
 * Checks each i18n directory: every locale file against that directory's `en.json`, with its
 * `sameAsEnglish.json`. An app passes the layer's directory and its own.
 */
export function i18nDirectoryProblems(i18nDirectories) {
    const problems = i18nDirectories.flatMap(directory => {
        const allowlistPath = path.join(directory, 'sameAsEnglish.json')
        const allowlist = fs.existsSync(allowlistPath) ? JSON.parse(fs.readFileSync(allowlistPath, 'utf8')) : {}
        return localeFileProblems(path.join(directory, 'locales'), allowlist)
    })
    return [...problems, ...overlappingGroups(i18nDirectories)]
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectRun) {
    const requested = process.argv.slice(2).map(directory => path.resolve(directory))
    const problems = i18nDirectoryProblems(requested.length > 0 ? requested : [layerI18nDirectory])
    if (problems.length > 0) {
        reportProblems(problems)
        process.exit(1)
    }
}
