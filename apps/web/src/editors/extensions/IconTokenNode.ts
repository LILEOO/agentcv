import { Node, mergeAttributes } from '@tiptap/core';
import type { IconRegistry } from '@agentcv/icons';

export interface IconTokenOptions {
  getRegistry: () => IconRegistry;
  onSelectIcon?: (pos: number, currentSlug: string) => void;
}

/**
 * Pure ProseMirror DOM NodeView (avoids React 19 flushSync lifecycle warning
 * from ReactNodeViewRenderer and keeps inline icon chips ultra-fast & compact).
 */
export const IconTokenNode = Node.create<IconTokenOptions>({
  name: 'iconToken',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return {
      getRegistry: () => {
        throw new Error('IconTokenNode requires getRegistry option');
      },
    };
  },

  addAttributes() {
    return {
      slug: { default: '' },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-icon-token]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-icon-token': HTMLAttributes.slug })];
  },

  addNodeView() {
    return ({ node, getPos }) => {
      const dom = document.createElement('span');
      dom.contentEditable = 'false';

      const renderIntoDom = (slug: string) => {
        const registry = this.options.getRegistry();
        const entry = registry.get(slug);
        dom.className = `acv-v-icon-chip ${entry ? '' : 'is-missing'}`;
        dom.setAttribute('data-icon-token', slug);
        dom.title = entry ? `${entry.name} (icon:${slug}) — 点击替换` : `未找到图标 icon:${slug} — 点击替换`;
        dom.innerHTML = `<span class="acv-v-icon-glyph">${registry.renderInlineHtml(slug, { colorMode: 'brand' })}</span>${
          entry ? '' : `<span class="acv-v-icon-label">${slug}</span>`
        }`;
      };

      renderIntoDom(String(node.attrs.slug ?? ''));

      dom.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const pos = typeof getPos === 'function' ? getPos() : -1;
        if (typeof pos === 'number' && pos >= 0) {
          this.options.onSelectIcon?.(pos, String(node.attrs.slug ?? ''));
        }
      });

      return {
        dom,
        update(updatedNode) {
          if (updatedNode.type.name !== 'iconToken') return false;
          renderIntoDom(String(updatedNode.attrs.slug ?? ''));
          return true;
        },
      };
    };
  },
});
