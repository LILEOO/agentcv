import { describe, it, expect } from 'vitest';
import { parseResumeMarkdown } from '@agentcv/core';
import { AGENT_ENGINEER_STARTER, renderResumeHtml } from '../src/index.js';

describe('templates tracer bullet', () => {
  it('renders starter resume with intact style vars and data-section-id', () => {
    const doc = parseResumeMarkdown(AGENT_ENGINEER_STARTER);
    const { html, css } = renderResumeHtml(doc);
    expect(html).toContain('data-template="agent-engineer"');
    expect(html).toContain('data-section-id="sec-教育背景"');
    expect(html).toContain('--acv-font-size:13.5px');
    expect(css).toContain('list-style-type: disc');
  });
});
