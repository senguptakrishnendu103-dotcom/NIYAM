import { describe, expect, it } from 'vitest'
import { commaList, lineList, parseJsonObject, statusClass, statusLabel } from '../regulatory'

describe('regulatory helpers', () => {
  it('formats snake_case statuses for display', () => {
    expect(statusLabel('pending_review')).toBe('pending review')
    expect(statusLabel('approved')).toBe('approved')
  })

  it('maps status values to visual tones', () => {
    expect(statusClass('approved')).toBe('success')
    expect(statusClass('verified')).toBe('success')
    expect(statusClass('current')).toBe('success')
    expect(statusClass('pending_review')).toBe('warning')
    expect(statusClass('rejected')).toBe('danger')
    expect(statusClass('unavailable')).toBe('danger')
    expect(statusClass('superseded')).toBe('danger')
    expect(statusClass('unknown')).toBe('neutral')
  })

  it('parses JSON object input and rejects invalid values', () => {
    expect(parseJsonObject('{"facility_types":["Clinic"]}', 'Conditions')).toEqual({
      facility_types: ['Clinic'],
    })
    expect(() => parseJsonObject('{', 'Conditions')).toThrow('Conditions must be valid JSON.')
    expect(() => parseJsonObject('[]', 'Conditions')).toThrow('Conditions must be a JSON object.')
    expect(() => parseJsonObject('null', 'Conditions')).toThrow('Conditions must be a JSON object.')
    expect(() => parseJsonObject('"text"', 'Conditions')).toThrow('Conditions must be a JSON object.')
  })

  it('splits and trims line and comma lists', () => {
    expect(lineList(' Fire NOC \n\n Staff list \n')).toEqual(['Fire NOC', 'Staff list'])
    expect(commaList('Clinic, Diagnostic laboratory ,,')).toEqual(['Clinic', 'Diagnostic laboratory'])
  })
})
