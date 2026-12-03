import { strToU8, zipSync } from 'fflate'

/**
 * The bytes of a booking export (#207): a CSV or a one-sheet Excel workbook. Both are built
 * in memory from rows the service already limited, and nothing is written to disk.
 */

export type ExportCell = string | number | null

export const CSV_CONTENT_TYPE = 'text/csv; charset=utf-8'
export const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** A byte order mark, so Excel in Japan reads the CSV as UTF-8 without an import step. */
const UTF8_BOM = '﻿'

// A spreadsheet runs a CSV cell that starts like a formula, and patient answers are free
// text, so such a cell gets a leading apostrophe (OWASP CSV injection).
const FORMULA_START = /^[=+\-@\t\r]/

/** One CSV cell: always quoted, inner quotes doubled, a formula start neutralised. */
export function csvCell(value: ExportCell): string {
    const text = value === null ? '' : String(value)
    const safe = FORMULA_START.test(text) ? `'${text}` : text
    return `"${safe.replace(/"/g, '""')}"`
}

/** The whole CSV: BOM, header row, CRLF line ends. */
export function csvFile(header: readonly string[], rows: readonly (readonly ExportCell[])[]): Uint8Array {
    const lines = [header, ...rows].map(cells => cells.map(csvCell).join(','))
    return strToU8(`${UTF8_BOM}${lines.join('\r\n')}\r\n`)
}

// XML 1.0 has no place for most control characters, and Excel refuses a sheet that holds one.
// eslint-disable-next-line no-control-regex -- these are the characters being removed
const XML_INVALID = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g

function xmlText(value: string): string {
    return value
        .replace(XML_INVALID, '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

/** A1-style column letters: 0 is A, 25 is Z, 26 is AA. */
export function columnLetters(index: number): string {
    let rest = index + 1
    let letters = ''
    while (rest > 0) {
        const digit = (rest - 1) % 26
        letters = `${String.fromCharCode(65 + digit)}${letters}`
        rest = Math.floor((rest - 1) / 26)
    }
    return letters
}

/**
 * Text is an inline string, never a formula, so Excel shows `=1+1` as typed and runs nothing.
 * That is why the apostrophe the CSV needs is not added here.
 */
function sheetCell(value: ExportCell, ref: string): string {
    if (value === null || value === '') {
        return ''
    }
    if (typeof value === 'number') {
        return `<c r="${ref}"><v>${value}</v></c>`
    }
    return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlText(value)}</t></is></c>`
}

function sheetXml(header: readonly string[], rows: readonly (readonly ExportCell[])[]): string {
    const body = [header, ...rows].map((cells, rowIndex) => {
        const rowNumber = rowIndex + 1
        const content = cells.map((cell, columnIndex) => sheetCell(cell, `${columnLetters(columnIndex)}${rowNumber}`))
        return `<row r="${rowNumber}">${content.join('')}</row>`
    })
    return `${XML_HEADER}<worksheet xmlns="${MAIN_NS}"><sheetData>${body.join('')}</sheetData></worksheet>`
}

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships'
const DOC_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PART = 'application/vnd.openxmlformats-officedocument.spreadsheetml'

const CONTENT_TYPES = `${XML_HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + `<Override PartName="/xl/workbook.xml" ContentType="${PART}.sheet.main+xml"/>`
    + `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${PART}.worksheet+xml"/>`
    + `<Override PartName="/xl/styles.xml" ContentType="${PART}.styles+xml"/>`
    + '</Types>'

const ROOT_RELS = `${XML_HEADER}<Relationships xmlns="${REL_NS}">`
    + `<Relationship Id="rId1" Type="${DOC_REL}/officeDocument" Target="xl/workbook.xml"/>`
    + '</Relationships>'

const WORKBOOK = `${XML_HEADER}<workbook xmlns="${MAIN_NS}" xmlns:r="${DOC_REL}">`
    + '<sheets><sheet name="Bookings" sheetId="1" r:id="rId1"/></sheets></workbook>'

const WORKBOOK_RELS = `${XML_HEADER}<Relationships xmlns="${REL_NS}">`
    + `<Relationship Id="rId1" Type="${DOC_REL}/worksheet" Target="worksheets/sheet1.xml"/>`
    + `<Relationship Id="rId2" Type="${DOC_REL}/styles" Target="styles.xml"/>`
    + '</Relationships>'

// The smallest style sheet Excel accepts without a repair prompt.
const STYLES = `${XML_HEADER}<styleSheet xmlns="${MAIN_NS}">`
    + '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>'
    + '<fills count="2"><fill><patternFill patternType="none"/></fill>'
    + '<fill><patternFill patternType="gray125"/></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>'
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
    + '</styleSheet>'

// A fixed time keeps the zip the same for the same rows, so a test can compare bytes.
const ZIP_TIME = new Date('2026-01-01T00:00:00.000Z')

/** A one-sheet workbook, header row first. */
export function xlsxFile(header: readonly string[], rows: readonly (readonly ExportCell[])[]): Uint8Array {
    return zipSync({
        '[Content_Types].xml': strToU8(CONTENT_TYPES),
        '_rels/.rels': strToU8(ROOT_RELS),
        'xl/workbook.xml': strToU8(WORKBOOK),
        'xl/_rels/workbook.xml.rels': strToU8(WORKBOOK_RELS),
        'xl/styles.xml': strToU8(STYLES),
        'xl/worksheets/sheet1.xml': strToU8(sheetXml(header, rows))
    }, { level: 6, mtime: ZIP_TIME })
}
