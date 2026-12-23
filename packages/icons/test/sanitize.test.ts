import { describe, expect, it } from 'vitest';
import { sanitizeSvg } from '../src/index.js';

const CLEAN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><title>Demo</title><path fill="#123456" d="M2 2h20v20H2z"/></svg>';

describe('sanitizeSvg', () => {
  it('accepts a clean SVG and keeps a valid <svg>...</svg> root', () => {
    const result = sanitizeSvg(CLEAN_SVG);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.svg).toMatch(/^<svg\b/);
    expect(result.svg).toMatch(/<\/svg>$/);
    expect(result.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(result.svg).toContain('viewBox="0 0 24 24"');
    expect(result.svg).toContain('fill="#123456"');
  });

  it('accepts an XML declaration before the SVG root and strips it from the result', () => {
    const result = sanitizeSvg(`<?xml version="1.0" encoding="UTF-8"?>\n${CLEAN_SVG}`);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.svg).toMatch(/^<svg\b/);
    expect(result.svg).not.toContain('<?xml');
  });

  it.each([
    ['<script>', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><path d="M0 0"/></svg>'],
    ['uppercase <SCRIPT>', '<svg><SCRIPT>alert(1)</SCRIPT></svg>'],
    [
      '<foreignObject>',
      '<svg><foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject></svg>',
    ],
    ['<iframe>', '<svg><iframe src="https://example.com"></iframe></svg>'],
    ['<object>', '<svg><object data="x"></object></svg>'],
    ['<embed>', '<svg><embed src="x"/></svg>'],
  ])('rejects dangerous element %s', (_label, payload) => {
    const result = sanitizeSvg(payload);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBeTruthy();
  });

  it.each([
    ['onload on root', '<svg onload="alert(1)"><path d="M0 0"/></svg>'],
    ['unquoted onclick', '<svg><path onclick=alert(1) d="M0 0"/></svg>'],
    ['uppercase ONERROR', '<svg><image ONERROR="alert(1)" href="data:image/png;base64,AA=="/></svg>'],
    ['namespaced event handler', '<svg><path xlink:onload="alert(1)" d="M0 0"/></svg>'],
  ])('rejects event handler attribute: %s', (_label, payload) => {
    const result = sanitizeSvg(payload);

    expect(result.ok).toBe(false);
  });

  it.each([
    [
      'javascript href',
      '<svg><a href="javascript:alert(1)"><path d="M0 0"/></a></svg>',
    ],
    [
      'javascript xlink:href',
      '<svg><a xlink:href="javascript:alert(1)"><path d="M0 0"/></a></svg>',
    ],
    [
      'javascript src',
      '<svg><image src="javascript:alert(1)"/></svg>',
    ],
    [
      'entity and control-character obfuscated javascript href',
      '<svg><a href="java&#x0A;script:alert(1)"><path d="M0 0"/></a></svg>',
    ],
    [
      'mixed-case data:text/html href',
      '<svg><a href="DaTa:TeXt/HtMl;base64,PHNjcmlwdD4="><path d="M0 0"/></a></svg>',
    ],
    [
      'external https href',
      '<svg><a href="https://evil.example/"><path d="M0 0"/></a></svg>',
    ],
    [
      'external http xlink:href',
      '<svg><use xlink:href="http://evil.example/icon.svg#x"/></svg>',
    ],
    [
      'protocol-relative external href',
      '<svg><use href="//evil.example/a.svg#x"/></svg>',
    ],
  ])('rejects dangerous URL reference: %s', (_label, payload) => {
    const result = sanitizeSvg(payload);

    expect(result.ok).toBe(false);
  });

  it('allows internal fragment references and safe raster data URIs', () => {
    const payload =
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">' +
      '<defs><path id="p" d="M0 0h10v10H0z"/></defs>' +
      '<use href="#p"/><use xlink:href="#p"/>' +
      '<image href="data:image/png;base64,iVBORw0KGgo="/>' +
      '</svg>';

    const result = sanitizeSvg(payload);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.svg).toContain('href="#p"');
    expect(result.svg).toContain('xlink:href="#p"');
    expect(result.svg).toContain('data:image/png;base64,iVBORw0KGgo=');
    expect(result.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(result.svg).toContain('xmlns:xlink="http://www.w3.org/1999/xlink"');
  });

  it('rejects CSS-based script and external import vectors', () => {
    const externalImport = sanitizeSvg(
      '<svg><style>@import url("https://evil.example/x.css");</style><path d="M0 0"/></svg>',
    );
    const styleUrl = sanitizeSvg(
      '<svg><path style="background:url(javascript:alert(1))" d="M0 0"/></svg>',
    );

    expect(externalImport.ok).toBe(false);
    expect(styleUrl.ok).toBe(false);
  });

  it('allows benign style sheets without external references', () => {
    const result = sanitizeSvg(
      '<svg><style>.cls-1{fill:#00ff00}</style><path class="cls-1" d="M0 0"/></svg>',
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.svg).toContain('.cls-1{fill:#00ff00}');
  });

  it.each([
    ['empty input', ''],
    ['plain text', 'not svg'],
    ['non-SVG root', '<div>hello</div>'],
    ['unclosed child element', '<svg><path d="M0 0"></svg>'],
    ['multiple roots', '<svg></svg><svg></svg>'],
    ['trailing script', '<svg><path d="M0 0"/></svg><script>alert(1)</script>'],
    ['trailing text', '<svg><path d="M0 0"/></svg>trailing'],
    ['DOCTYPE entity declaration', '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg/>'],
    ['self-closing root without closing tag', '<svg/>'],
  ])('rejects malformed or invalid root: %s', (_label, payload) => {
    const result = sanitizeSvg(payload);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBeTruthy();
  });
});
