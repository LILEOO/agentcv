import { Node, mergeAttributes } from '@tiptap/core';

export const HtmlCommentNode = Node.create({
  name: 'htmlComment',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      value: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-html-comment]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-html-comment': '1',
        class: 'acv-v-comment',
      }),
      `<!-- ${String(node.attrs.value ?? '').trim()} -->`,
    ];
  },
});
