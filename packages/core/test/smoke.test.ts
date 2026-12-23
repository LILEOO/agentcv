import { describe, it, expect } from 'vitest';
import { parseResumeMarkdown, computeRevision } from '../src/index.js';

describe('core tracer bullet', () => {
  it('parses frontmatter template and computes deterministic revision', () => {
    const raw = '---\ntemplate: agent-engineer\n---\n\n## 教育背景\n\n- 浙江大学\n';
    const doc = parseResumeMarkdown(raw);
    expect(doc.frontmatter.template).toBe('agent-engineer');
    expect(doc.sections.some((s) => s.title === '教育背景')).toBe(true);
    expect(computeRevision(raw)).toHaveLength(64);
    expect(computeRevision(raw)).toBe(computeRevision(raw));
  });
});
