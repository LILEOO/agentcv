import { Node, mergeAttributes } from '@tiptap/core';

export const MultiColumnCell = Node.create({
  name: 'multiColumnCell',
  content: 'block+',
  isolating: true,

  parseHTML() {
    return [{ tag: 'div[data-type="multi-column-cell"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'multi-column-cell',
        class: 'acv-v-col-cell',
      }),
      0,
    ];
  },
});

export const MultiColumnNode = Node.create({
  name: 'multiColumn',
  group: 'block',
  content: 'multiColumnCell+',
  defining: true,

  parseHTML() {
    return [{ tag: 'div[data-type="multi-column"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'multi-column',
        class: 'acv-v-cols',
      }),
      0,
    ];
  },
});
