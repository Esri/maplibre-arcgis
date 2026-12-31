import { describe, expect, test } from 'vitest';
import { setUrlToken } from '../src/Util';

describe('setUrlToken', () => {
  test('Replaces duplicate tokens while preserving parameters, format, and fragment.', () => {
    const token = 'new+token/with=special&characters';
    const result = setUrlToken('https://example.com/resource?custom=value&f=pbf&token=old&token=duplicate#metadata', token);
    const url = new URL(result);

    expect(url.searchParams.getAll('token')).toEqual([token]);
    expect(url.searchParams.get('custom')).toBe('value');
    expect(url.searchParams.get('f')).toBe('pbf');
    expect(url.hash).toBe('#metadata');
  });

  test('Does not add a format unless requested.', () => {
    expect(new URL(setUrlToken('https://example.com/sprite', 'token')).searchParams.has('f')).toBe(false);
    expect(new URL(setUrlToken('https://example.com/sprite', 'token', false)).searchParams.has('f')).toBe(false);
    const result = setUrlToken('https://example.com/resource?f=pbf', 'token', true);
    expect(new URL(result).searchParams.getAll('f')).toEqual(['json']);
  });

  test('Preserves an absolute path and its template placeholders.', () => {
    const result = setUrlToken('https://example.com/tiles/{z}/{x}/{y}?custom=value#metadata', 'token', true);

    expect(result).toBe('https://example.com/tiles/{z}/{x}/{y}?custom=value&f=json&token=token#metadata');
  });

  test('Requires an absolute resource URL.', () => {
    expect(() => setUrlToken('../sprites/sprite', 'token')).toThrow(TypeError);
  });
});