import { describe, expect, it } from 'vitest';
import {
  parseResumeMarkdown,
  serializeResumeMarkdown,
  updateFrontmatter,
} from '../src/index.js';

const frontmatterResume = `---
schemaVersion: 1
template: agent-engineer # keep template comment
style:
  themeColor: "#c8433d"
  fontSize: 13.5          # px
  lineHeight: 1.55        # ratio
  marginY: 12             # mm
  sectionGap: 10          # gap
  justify: true
avatar:
  src: "./assets/avatar.jpg" # local avatar
  shape: rounded
  x: 170                  # x mm
  y: 10
  width: 24
  height: 30
  visible: true
schoolBadge:
  src: ""
  shape: strip
  x: 14
  y: 8
  width: 36
  height: 12
  visible: false
---

## 教育背景

- 浙江大学
`;

describe('updateFrontmatter', () => {
  it('preserves YAML inline comments, key order, nested values, and body bytes', () => {
    const updated = updateFrontmatter(frontmatterResume, {
      style: { marginY: 9, fontSize: 12.5 },
      avatar: { x: 160, visible: false },
      schoolBadge: { shape: 'circle' },
    });

    const doc = parseResumeMarkdown(updated);
    expect(doc.frontmatter.style).toMatchObject({
      themeColor: '#c8433d',
      fontSize: 12.5,
      lineHeight: 1.55,
      marginY: 9,
      sectionGap: 10,
      justify: true,
    });
    expect(doc.frontmatter.avatar).toMatchObject({
      src: './assets/avatar.jpg',
      shape: 'rounded',
      x: 160,
      y: 10,
      width: 24,
      height: 30,
      visible: false,
    });
    expect(doc.frontmatter.schoolBadge).toMatchObject({
      shape: 'circle',
      x: 14,
      y: 8,
      visible: false,
    });

    for (const comment of [
      '# keep template comment',
      '# px',
      '# ratio',
      '# mm',
      '# gap',
      '# local avatar',
      '# x mm',
    ]) {
      expect(updated).toContain(comment);
    }

    const orderedKeys = [
      'schemaVersion:',
      'template:',
      'style:',
      'themeColor:',
      'fontSize:',
      'lineHeight:',
      'marginY:',
      'sectionGap:',
      'avatar:',
      'src:',
      'shape:',
      'x:',
      'y:',
      'width:',
      'height:',
      'schoolBadge:',
    ];
    const positions = orderedKeys.map((key) => {
      const topLevel = updated.indexOf(`\n${key}`);
      return topLevel >= 0 ? topLevel : updated.indexOf(`\n  ${key}`);
    });
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((left, right) => left - right));

    const body = frontmatterResume.slice(frontmatterResume.indexOf('## 教育背景'));
    expect(updated.slice(updated.indexOf('## 教育背景'))).toBe(body);
  });

  it('preserves comments through parse and canonical serialization', () => {
    const serialized = serializeResumeMarkdown(parseResumeMarkdown(frontmatterResume));

    for (const comment of ['# keep template comment', '# px', '# ratio', '# mm', '# gap']) {
      expect(serialized).toContain(comment);
    }
    expect(serialized.indexOf('fontSize:')).toBeLessThan(serialized.indexOf('marginY:'));
    expect(serialized.slice(serialized.indexOf('## 教育背景'))).toBe(
      frontmatterResume.slice(frontmatterResume.indexOf('## 教育背景')),
    );
  });

  it('preserves comments when patching style.iconScale', () => {
    const updated = updateFrontmatter(frontmatterResume, {
      style: { iconScale: 1.45 },
    });

    expect(updated).toContain('iconScale: 1.45');
    for (const comment of [
      '# keep template comment',
      '# px',
      '# ratio',
      '# mm',
      '# gap',
      '# local avatar',
      '# x mm',
    ]) {
      expect(updated).toContain(comment);
    }
    expect(updated.slice(updated.indexOf('## 教育背景'))).toBe(
      frontmatterResume.slice(frontmatterResume.indexOf('## 教育背景')),
    );
    expect(parseResumeMarkdown(updated).frontmatter.style.iconScale).toBe(1.45);
  });
});
