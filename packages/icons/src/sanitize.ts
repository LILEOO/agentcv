export type SanitizeSvgResult =
  | { ok: true; svg: string }
  | { ok: false; reason: string };

interface ParsedAttribute {
  name: string;
  value: string;
  hasValue: boolean;
}

const DANGEROUS_ELEMENTS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'applet',
  'frame',
  'frameset',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'audio',
  'video',
  'canvas',
  'link',
  'meta',
  'base',
  'set',
  'animate',
  'animatemotion',
  'animatetransform',
  'discard',
]);

const URL_ATTRIBUTES = new Set([
  'href',
  'src',
  'srcset',
  'action',
  'formaction',
  'poster',
  'background',
  'srcdoc',
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  colon: ':',
  tab: '\t',
  newline: '\n',
  sol: '/',
};

const SAFE_RASTER_DATA_URI =
  /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i;

function fail(reason: string): SanitizeSvgResult {
  return { ok: false, reason };
}

function localName(name: string): string {
  const separator = name.lastIndexOf(':');
  return separator >= 0 ? name.slice(separator + 1) : name;
}

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);?/gi, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const isHex = entity[1]?.toLowerCase() === 'x';
      const codePoint = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      if (Number.isFinite(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff) {
        return String.fromCodePoint(codePoint);
      }
      return match;
    }

    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function decodeCssEscapes(value: string): string {
  return value
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_match, hex: string) => {
      const codePoint = Number.parseInt(hex, 16);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : '';
    })
    .replace(/\\(.)/g, '$1');
}

function compactForScheme(value: string): string {
  return value.replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
}

function isSafeUrlValue(value: string): boolean {
  const compact = compactForScheme(decodeEntities(value));

  if (!compact || compact.startsWith('#')) return true;
  if (compact.startsWith('data:')) return SAFE_RASTER_DATA_URI.test(compact);
  if (compact.startsWith('//')) return false;
  if (compact.includes('\\')) return false;
  if (/^[a-z][a-z0-9+.-]*:/.test(compact)) return false;

  return true;
}

function isSafeCss(cssText: string): boolean {
  const decoded = decodeCssEscapes(decodeEntities(cssText));
  const lower = decoded.replace(/\/\*[\s\S]*?\*\//g, '').toLowerCase();

  if (
    /@import|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|-moz-binding|behavior\s*:/.test(
      lower,
    )
  ) {
    return false;
  }

  const urlPattern = /url\s*\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi;
  let match: RegExpExecArray | null;
  while ((match = urlPattern.exec(decoded)) !== null) {
    if (!isSafeUrlValue(match[2].trim())) return false;
  }

  return true;
}

function validateAttribute(
  name: string,
  value: string,
): { ok: true } | { ok: false; reason: string } {
  const lowerName = name.toLowerCase();
  const local = localName(name).toLowerCase();

  if (lowerName.startsWith('on') || local.startsWith('on')) {
    return { ok: false, reason: `Event handler attribute "${name}" is not allowed` };
  }

  if (lowerName === 'xml:base') {
    return { ok: false, reason: 'The xml:base attribute is not allowed' };
  }

  if (URL_ATTRIBUTES.has(local)) {
    if (local === 'srcset') {
      const candidates = value
        .split(',')
        .map((candidate) => candidate.trim().split(/\s+/)[0])
        .filter(Boolean);
      if (candidates.some((candidate) => !isSafeUrlValue(candidate))) {
        return { ok: false, reason: `Unsafe URL in attribute "${name}"` };
      }
    } else if (!isSafeUrlValue(value)) {
      return { ok: false, reason: `Unsafe URL in attribute "${name}"` };
    }
  }

  if (local === 'style') {
    if (!isSafeCss(value)) {
      return { ok: false, reason: 'Unsafe CSS in style attribute' };
    }
  } else if (/url\s*\(/i.test(value) && !isSafeCss(value)) {
    return { ok: false, reason: `Unsafe url() reference in attribute "${name}"` };
  }

  return { ok: true };
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&(?!(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]+);)/gi, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function sanitizeSvg(rawSvg: string): SanitizeSvgResult {
  if (typeof rawSvg !== 'string') return fail('SVG input must be a string');

  let input = rawSvg.replace(/^\uFEFF/, '').trim();
  if (!input) return fail('SVG is empty');

  input = input.replace(/^<\?xml[\s\S]*?\?>\s*/i, '');
  if (!input) return fail('SVG is empty');
  if (/<!DOCTYPE/i.test(input)) return fail('DOCTYPE declarations are not allowed');

  let index = 0;
  let output = '';
  const stack: string[] = [];
  let rootSeen = false;
  let rootClosed = false;

  while (index < input.length) {
    if (rootClosed) {
      const remaining = input.slice(index);
      if (/^\s*$/.test(remaining)) break;
      if (remaining.startsWith('<!--')) {
        const commentEnd = remaining.indexOf('-->');
        if (commentEnd === -1) return fail('Unclosed SVG comment');
        index += commentEnd + 3;
        continue;
      }
      return fail('Unexpected content after closing </svg>');
    }

    if (input[index] !== '<') {
      const nextTag = input.indexOf('<', index);
      const text = nextTag === -1 ? input.slice(index) : input.slice(index, nextTag);
      if (stack.length === 0) {
        if (text.trim().length > 0) {
          return fail('SVG must have a single <svg> root element');
        }
      } else {
        output += text;
      }
      index += text.length;
      continue;
    }

    if (input.startsWith('<!--', index)) {
      const commentEnd = input.indexOf('-->', index + 4);
      if (commentEnd === -1) return fail('Unclosed SVG comment');
      index = commentEnd + 3;
      continue;
    }

    if (input.startsWith('<![CDATA[', index)) {
      return fail('CDATA sections are not allowed');
    }

    if (input.startsWith('<!', index) || input.startsWith('<?', index)) {
      return fail('XML declarations and processing instructions are not allowed');
    }

    if (input.startsWith('</', index)) {
      const closeMatch = /^<\/([A-Za-z][A-Za-z0-9:_-]*)\s*>/.exec(input.slice(index));
      if (!closeMatch) return fail('Malformed closing tag');

      const closeName = closeMatch[1];
      const expected = stack.pop();
      if (!expected || expected !== closeName.toLowerCase()) {
        return fail(`Mismatched closing tag </${closeName}>`);
      }

      output += `</${closeName}>`;
      index += closeMatch[0].length;
      if (stack.length === 0) rootClosed = true;
      continue;
    }

    index += 1;
    const nameMatch = /^([A-Za-z][A-Za-z0-9:_-]*)/.exec(input.slice(index));
    if (!nameMatch) return fail('Malformed opening tag');

    const tagName = nameMatch[1];
    const tagLocal = localName(tagName).toLowerCase();
    if (DANGEROUS_ELEMENTS.has(tagLocal)) {
      return fail(`Dangerous element <${tagName}> is not allowed`);
    }
    index += tagName.length;

    const attributes: ParsedAttribute[] = [];
    let selfClosing = false;
    let tagClosed = false;

    while (index < input.length) {
      while (index < input.length && /\s/.test(input[index])) index += 1;
      if (index >= input.length) break;

      if (input[index] === '>') {
        index += 1;
        tagClosed = true;
        break;
      }

      if (input[index] === '/' && input[index + 1] === '>') {
        index += 2;
        selfClosing = true;
        tagClosed = true;
        break;
      }

      const attributeNameMatch = /^([^\s=/>]+)/.exec(input.slice(index));
      if (!attributeNameMatch) return fail('Malformed attribute in SVG tag');

      const attributeName = attributeNameMatch[1];
      index += attributeName.length;
      while (index < input.length && /\s/.test(input[index])) index += 1;

      let attributeValue = '';
      let hasValue = false;

      if (input[index] === '=') {
        hasValue = true;
        index += 1;
        while (index < input.length && /\s/.test(input[index])) index += 1;

        const quote = input[index];
        if (quote === '"' || quote === "'") {
          index += 1;
          const endQuote = input.indexOf(quote, index);
          if (endQuote === -1) return fail(`Unclosed attribute "${attributeName}"`);
          attributeValue = input.slice(index, endQuote);
          index = endQuote + 1;
        } else {
          const valueMatch = /^([^\s>]+)/.exec(input.slice(index));
          if (!valueMatch) return fail(`Missing value for attribute "${attributeName}"`);
          attributeValue = valueMatch[0];
          index += attributeValue.length;
        }
      }

      const validation = validateAttribute(attributeName, attributeValue);
      if (!validation.ok) return validation;

      attributes.push({
        name: attributeName,
        value: attributeValue,
        hasValue,
      });
    }

    if (!tagClosed) return fail(`Unclosed tag <${tagName}>`);

    const serializedAttributes = attributes
      .map((attribute) =>
        attribute.hasValue
          ? ` ${attribute.name}="${escapeAttribute(attribute.value)}"`
          : ` ${attribute.name}`,
      )
      .join('');

    output += `<${tagName}${serializedAttributes}${selfClosing ? '/>' : '>'}`;

    if (!rootSeen) {
      if (tagLocal !== 'svg') return fail('SVG must have a root <svg> element');
      if (selfClosing) return fail('SVG root must contain a closing </svg> tag');
      rootSeen = true;
    }

    if (selfClosing) continue;

    stack.push(tagLocal);

    if (tagLocal === 'style') {
      const remaining = input.slice(index);
      const closeMatch = /<\/style\s*>/i.exec(remaining);
      if (!closeMatch || closeMatch.index === undefined) {
        return fail('Unclosed <style> element');
      }

      const cssText = remaining.slice(0, closeMatch.index);
      if (!isSafeCss(cssText)) return fail('Dangerous CSS inside <style>');

      output += cssText;
      output += '</style>';
      index += closeMatch.index + closeMatch[0].length;
      stack.pop();
      if (stack.length === 0) rootClosed = true;
    }
  }

  if (!rootSeen) return fail('SVG must have a root <svg> element');
  if (stack.length > 0 || !rootClosed) {
    return fail('SVG must be a complete, well-formed <svg>...</svg> element');
  }

  const svg = output.trim();
  if (!/^<svg(?:\s|>)/i.test(svg) || !/<\/svg\s*>$/i.test(svg)) {
    return fail('SVG must have a valid <svg>...</svg> root');
  }

  return { ok: true, svg };
}
