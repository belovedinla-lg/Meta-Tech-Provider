import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { validateNodeConfig } from '../../utils/validation.js'

// ── Unit tests ────────────────────────────────────────────────────────────────

describe('validateNodeConfig — KEYWORD_MATCH', () => {
  it('returns valid when keyword is provided', () => {
    expect(validateNodeConfig('KEYWORD_MATCH', { keyword: 'hello' })).toEqual({
      valid: true,
      errors: {}
    })
  })

  it('returns error when keyword is empty string', () => {
    const result = validateNodeConfig('KEYWORD_MATCH', { keyword: '' })
    expect(result.valid).toBe(false)
    expect(result.errors.keyword).toBeDefined()
  })

  it('returns error when keyword is whitespace only', () => {
    const result = validateNodeConfig('KEYWORD_MATCH', { keyword: '   ' })
    expect(result.valid).toBe(false)
    expect(result.errors.keyword).toBeDefined()
  })

  it('returns error when keyword is missing', () => {
    const result = validateNodeConfig('KEYWORD_MATCH', {})
    expect(result.valid).toBe(false)
    expect(result.errors.keyword).toBeDefined()
  })
})

describe('validateNodeConfig — SEND_TEXT_MESSAGE', () => {
  it('returns valid when message is provided', () => {
    expect(validateNodeConfig('SEND_TEXT_MESSAGE', { message: 'Hi there' })).toEqual({
      valid: true,
      errors: {}
    })
  })

  it('returns error when message is empty', () => {
    const result = validateNodeConfig('SEND_TEXT_MESSAGE', { message: '' })
    expect(result.valid).toBe(false)
    expect(result.errors.message).toBeDefined()
  })

  it('returns error when message is missing', () => {
    const result = validateNodeConfig('SEND_TEXT_MESSAGE', {})
    expect(result.valid).toBe(false)
    expect(result.errors.message).toBeDefined()
  })
})

describe('validateNodeConfig — SEND_TEMPLATE_MESSAGE', () => {
  it('returns valid when both templateName and languageCode are provided', () => {
    expect(
      validateNodeConfig('SEND_TEMPLATE_MESSAGE', { templateName: 'welcome', languageCode: 'en_US' })
    ).toEqual({ valid: true, errors: {} })
  })

  it('returns error when templateName is missing', () => {
    const result = validateNodeConfig('SEND_TEMPLATE_MESSAGE', { languageCode: 'en_US' })
    expect(result.valid).toBe(false)
    expect(result.errors.templateName).toBeDefined()
    expect(result.errors.languageCode).toBeUndefined()
  })

  it('returns error when languageCode is missing', () => {
    const result = validateNodeConfig('SEND_TEMPLATE_MESSAGE', { templateName: 'welcome' })
    expect(result.valid).toBe(false)
    expect(result.errors.languageCode).toBeDefined()
    expect(result.errors.templateName).toBeUndefined()
  })

  it('returns both errors when both fields are missing', () => {
    const result = validateNodeConfig('SEND_TEMPLATE_MESSAGE', {})
    expect(result.valid).toBe(false)
    expect(result.errors.templateName).toBeDefined()
    expect(result.errors.languageCode).toBeDefined()
  })
})

describe('validateNodeConfig — WEBHOOK_FORWARD', () => {
  it('returns valid for a proper HTTPS URL', () => {
    expect(
      validateNodeConfig('WEBHOOK_FORWARD', { url: 'https://example.com/hook' })
    ).toEqual({ valid: true, errors: {} })
  })

  it('returns error for HTTP URL', () => {
    const result = validateNodeConfig('WEBHOOK_FORWARD', { url: 'http://example.com/hook' })
    expect(result.valid).toBe(false)
    expect(result.errors.url).toBeDefined()
  })

  it('returns error for empty URL', () => {
    const result = validateNodeConfig('WEBHOOK_FORWARD', { url: '' })
    expect(result.valid).toBe(false)
    expect(result.errors.url).toBeDefined()
  })

  it('returns error for URL that starts with spaces', () => {
    const result = validateNodeConfig('WEBHOOK_FORWARD', { url: ' https://example.com' })
    expect(result.valid).toBe(false)
    expect(result.errors.url).toBeDefined()
  })

  it('returns error when url is missing', () => {
    const result = validateNodeConfig('WEBHOOK_FORWARD', {})
    expect(result.valid).toBe(false)
    expect(result.errors.url).toBeDefined()
  })
})

describe('validateNodeConfig — no-config node types', () => {
  const noConfigTypes = ['MESSAGE_RECEIVED', 'ACCOUNT_STATUS_CHANGE', 'CONDITION', 'START']

  noConfigTypes.forEach(nodeType => {
    it(`returns valid for ${nodeType} with empty config`, () => {
      expect(validateNodeConfig(nodeType, {})).toEqual({ valid: true, errors: {} })
    })
  })
})

// ── Property-based tests ──────────────────────────────────────────────────────

// Feature: flow-builder-frontend, Property 5: Webhook URL field rejects non-HTTPS URLs
// Validates: Requirements 3.5
describe('Property 5: Webhook URL field rejects non-HTTPS URLs', () => {
  it('rejects any string that is not a valid HTTPS URL', () => {
    // Arbitrary: strings that do NOT start with "https://" followed by non-whitespace
    const nonHttpsUrl = fc.oneof(
      fc.constant(''),
      fc.constant('http://example.com'),
      fc.constant('ftp://example.com'),
      fc.constant('example.com'),
      // Random strings that don't match ^https://[^\s]+
      fc.string().filter(s => !/^https:\/\/[^\s]+/.test(s))
    )

    fc.assert(
      fc.property(nonHttpsUrl, (url) => {
        const result = validateNodeConfig('WEBHOOK_FORWARD', { url })
        expect(result.valid).toBe(false)
        expect(result.errors.url).toBeDefined()
      }),
      { numRuns: 100 }
    )
  })

  it('accepts any valid HTTPS URL', () => {
    // Arbitrary: valid HTTPS URLs (host + optional path, no spaces)
    const validHttpsUrl = fc
      .tuple(
        fc.stringMatching(/^[a-z0-9-]+(\.[a-z]{2,})+/),
        fc.stringMatching(/^(\/[a-z0-9_-]*)*$/)
      )
      .map(([host, path]) => `https://${host}${path || '/'}`)

    fc.assert(
      fc.property(validHttpsUrl, (url) => {
        const result = validateNodeConfig('WEBHOOK_FORWARD', { url })
        expect(result.valid).toBe(true)
        expect(result.errors).toEqual({})
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: flow-builder-frontend, Property 6: Required config fields prevent modal close when empty
// Validates: Requirements 3.6
describe('Property 6: Required config fields prevent modal close when empty', () => {
  it('KEYWORD_MATCH: any non-empty, non-whitespace keyword is valid', () => {
    const nonEmptyKeyword = fc.string({ minLength: 1 }).filter(s => s.trim().length > 0)

    fc.assert(
      fc.property(nonEmptyKeyword, (keyword) => {
        const result = validateNodeConfig('KEYWORD_MATCH', { keyword })
        expect(result.valid).toBe(true)
        expect(result.errors).toEqual({})
      }),
      { numRuns: 100 }
    )
  })

  it('SEND_TEXT_MESSAGE: any non-empty, non-whitespace message is valid', () => {
    const nonEmptyMessage = fc.string({ minLength: 1 }).filter(s => s.trim().length > 0)

    fc.assert(
      fc.property(nonEmptyMessage, (message) => {
        const result = validateNodeConfig('SEND_TEXT_MESSAGE', { message })
        expect(result.valid).toBe(true)
        expect(result.errors).toEqual({})
      }),
      { numRuns: 100 }
    )
  })

  it('SEND_TEMPLATE_MESSAGE: both fields non-empty yields valid', () => {
    const nonEmptyStr = fc.string({ minLength: 1 }).filter(s => s.trim().length > 0)

    fc.assert(
      fc.property(nonEmptyStr, nonEmptyStr, (templateName, languageCode) => {
        const result = validateNodeConfig('SEND_TEMPLATE_MESSAGE', { templateName, languageCode })
        expect(result.valid).toBe(true)
        expect(result.errors).toEqual({})
      }),
      { numRuns: 100 }
    )
  })

  it('SEND_TEMPLATE_MESSAGE: missing either field always yields invalid', () => {
    const nonEmptyStr = fc.string({ minLength: 1 }).filter(s => s.trim().length > 0)

    // Missing templateName
    fc.assert(
      fc.property(nonEmptyStr, (languageCode) => {
        const result = validateNodeConfig('SEND_TEMPLATE_MESSAGE', { languageCode })
        expect(result.valid).toBe(false)
        expect(result.errors.templateName).toBeDefined()
      }),
      { numRuns: 50 }
    )

    // Missing languageCode
    fc.assert(
      fc.property(nonEmptyStr, (templateName) => {
        const result = validateNodeConfig('SEND_TEMPLATE_MESSAGE', { templateName })
        expect(result.valid).toBe(false)
        expect(result.errors.languageCode).toBeDefined()
      }),
      { numRuns: 50 }
    )
  })
})
