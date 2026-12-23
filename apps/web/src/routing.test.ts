import { describe, expect, it } from 'vitest';
import { parseHashRoute, routeToHash } from './routing';

describe('hash routing', () => {
  it('defaults empty or unknown hashes to editor', () => {
    expect(parseHashRoute('')).toBe('editor');
    expect(parseHashRoute('#')).toBe('editor');
    expect(parseHashRoute('#/')).toBe('editor');
    expect(parseHashRoute('#/unknown')).toBe('editor');
  });

  it('parses resumes, templates, and editor routes case-insensitively', () => {
    expect(parseHashRoute('#/resumes')).toBe('resumes');
    expect(parseHashRoute('#/RESUMES?sort=recent')).toBe('resumes');
    expect(parseHashRoute('#/templates')).toBe('templates');
    expect(parseHashRoute('#/editor')).toBe('editor');
  });

  it('round-trips routeToHash cleanly', () => {
    expect(parseHashRoute(routeToHash('resumes'))).toBe('resumes');
    expect(parseHashRoute(routeToHash('templates'))).toBe('templates');
    expect(parseHashRoute(routeToHash('editor'))).toBe('editor');
  });
});
