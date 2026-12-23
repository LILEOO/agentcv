import { describe, expect, it } from 'vitest';
import {
  addSection,
  deleteSection,
  parseResumeMarkdown,
  patchSection,
  reorderSections,
} from '../src/index.js';

const resumeWithQuirks = [
  '---',
  'template: agent-engineer # keep',
  '---',
  '',
  '# 张启航',
  'contact  with   odd spacing ',
  '',
  '## !c[教育](#d44c47)!c[背景](#448361)',
  '',
  '- 浙江大学   ',
  '  - odd   bullet spacing',
  '',
  '<!-- keep education -->',
  '',
  '## icon:github 工作经历',
  '',
  '- **字节跳动**',
  '',
  '## 教育背景',
  '',
  '- duplicate section',
  '',
].join('\n');

describe('section addressing and span splicing', () => {
  it('generates deterministic decorated-title IDs with duplicate suffixes', () => {
    const doc = parseResumeMarkdown(resumeWithQuirks);

    expect(doc.sections.map((section) => section.id)).toEqual([
      'header',
      'sec-教育背景',
      'sec-工作经历',
      'sec-教育背景-2',
    ]);
    expect(doc.sectionSpans['sec-教育背景']).toEqual(doc.sections[1]?.span);
    expect(doc.sections[0]?.span).toEqual({
      start: resumeWithQuirks.indexOf('\n# 张启航'),
      end: doc.sections[1]?.span.start,
    });
  });

  it('patchSection changes only the target body and leaves other sections byte-identical', () => {
    const targetHeading = '## !c[教育](#d44c47)!c[背景](#448361)\n';
    const headingStart = resumeWithQuirks.indexOf(targetHeading);
    const untouchedStart = resumeWithQuirks.indexOf('## icon:github 工作经历');
    const untouchedSuffix = resumeWithQuirks.slice(untouchedStart);
    const unchangedPrefix = resumeWithQuirks.slice(0, headingStart + targetHeading.length);

    const result = patchSection(
      resumeWithQuirks,
      'sec-教育背景',
      '- 新内容\n- 第二行',
    );

    expect(result.diffSummary).toContain('sec-教育背景');
    expect(result.content.startsWith(unchangedPrefix)).toBe(true);
    expect(result.content.endsWith(untouchedSuffix)).toBe(true);

    const patchedDoc = parseResumeMarkdown(result.content);
    const patchedSection = patchedDoc.sections.find((section) => section.id === 'sec-教育背景');
    expect(patchedSection?.bodyMarkdown).toBe('\n- 新内容\n- 第二行\n\n');
    expect(patchedSection?.headingMarkdown).toBe(
      '## !c[教育](#d44c47)!c[背景](#448361)',
    );
  });

  it('patchSection can clear a body and patch the fixed header without touching later sections', () => {
    const minimal = '## A\n\nold\n\n## B\n\n- keep\n';
    expect(patchSection(minimal, 'sec-a', '').content).toBe(
      '## A\n\n## B\n\n- keep\n',
    );

    const headerPatched = patchSection(resumeWithQuirks, 'header', '# 新标题\n新联系方式');
    expect(headerPatched.content.startsWith('---\ntemplate: agent-engineer # keep\n---\n\n')).toBe(
      true,
    );
    expect(headerPatched.content).toContain('# 新标题\n新联系方式\n\n## !c[教育]');
    expect(
      headerPatched.content.slice(
        headerPatched.content.indexOf('## !c[教育](#d44c47)!c[背景](#448361)'),
      ),
    ).toBe(
      resumeWithQuirks.slice(
        resumeWithQuirks.indexOf('## !c[教育](#d44c47)!c[背景](#448361)'),
      ),
    );
  });

  it('addSection inserts after the requested section, preserves existing bytes, and avoids ID collisions', () => {
    const insertionPoint = resumeWithQuirks.indexOf('## icon:github 工作经历');
    const originalPrefix = resumeWithQuirks.slice(0, insertionPoint);
    const originalSuffix = resumeWithQuirks.slice(insertionPoint);

    const added = addSection(resumeWithQuirks, {
      title: '!c[项目](#d44c47)经历',
      markdown: '- AgentCV',
      afterSectionId: 'sec-教育背景',
    });

    expect(added.sectionId).toBe('sec-项目经历');
    expect(added.content.startsWith(originalPrefix)).toBe(true);
    expect(added.content.slice(added.content.indexOf('## icon:github 工作经历'))).toBe(
      originalSuffix,
    );

    const parsed = parseResumeMarkdown(added.content);
    expect(parsed.sections.map((section) => section.id)).toContain('sec-项目经历');
    expect(
      parsed.sections.find((section) => section.id === 'sec-项目经历')?.bodyMarkdown,
    ).toContain('- AgentCV');

    const duplicate = addSection(added.content, {
      title: '工作经历',
      markdown: '- 新经历',
    });
    expect(duplicate.sectionId).toBe('sec-工作经历-2');
  });

  it('deleteSection removes exactly one section and keeps the remaining bytes intact', () => {
    const before = resumeWithQuirks.slice(0, resumeWithQuirks.indexOf('## icon:github 工作经历'));
    const after = resumeWithQuirks.slice(resumeWithQuirks.indexOf('## 教育背景'));

    const deleted = deleteSection(resumeWithQuirks, 'sec-工作经历');

    expect(deleted.content).toBe(before + after);
    expect(deleted.content).not.toContain('## icon:github 工作经历');
    expect(parseResumeMarkdown(deleted.content).sections.map((section) => section.id)).toEqual([
      'header',
      'sec-教育背景',
      'sec-教育背景-2',
    ]);
  });

  it('reorderSections preserves each section slice and is a no-op for the current order', () => {
    const doc = parseResumeMarkdown(resumeWithQuirks);
    const currentIds = doc.sections.slice(1).map((section) => section.id);
    expect(reorderSections(resumeWithQuirks, currentIds).content).toBe(resumeWithQuirks);

    const originalSlices = doc.sections.slice(1).map((section) =>
      resumeWithQuirks.slice(section.span.start, section.span.end),
    );
    const result = reorderSections(resumeWithQuirks, [
      'sec-教育背景-2',
      'sec-工作经历',
      'sec-教育背景',
    ]);

    for (const slice of originalSlices) {
      expect(result.content).toContain(slice);
    }

    const duplicateIndex = result.content.indexOf('- duplicate section');
    const workIndex = result.content.indexOf('- **字节跳动**');
    const educationIndex = result.content.indexOf('- 浙江大学   ');
    expect(duplicateIndex).toBeLessThan(workIndex);
    expect(workIndex).toBeLessThan(educationIndex);

    const reordered = parseResumeMarkdown(result.content);
    expect(reordered.sections.slice(1).map((section) => section.title)).toEqual([
      '教育背景',
      '工作经历',
      '教育背景',
    ]);
  });
});
