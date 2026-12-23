import { Mark, mergeAttributes } from '@tiptap/core';

export const ColorTextMark = Mark.create({
  name: 'colorText',
  excludes: '',

  addAttributes() {
    return {
      color: {
        default: '#c8433d',
        renderHTML: (attrs) => (attrs.color ? { style: `color: ${attrs.color}` } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-acv-color]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-acv-color': '1' }), 0];
  },
});

export const BgHighlightMark = Mark.create({
  name: 'bgHighlight',
  excludes: '',

  addAttributes() {
    return {
      color: {
        default: '#e7f3f8',
        renderHTML: (attrs) =>
          attrs.color
            ? {
                style: `background: ${attrs.color}; color: #1d1d1f; padding: 1px 6px; border-radius: 5px;`,
              }
            : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-acv-bg]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-acv-bg': '1' }), 0];
  },
});
