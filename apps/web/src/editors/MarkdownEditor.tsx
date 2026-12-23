import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import { markdown } from '@codemirror/lang-markdown';
import { autocompletion, type CompletionContext } from '@codemirror/autocomplete';
import { Bold, Code, Columns3, Italic, List, SmilePlus } from 'lucide-react';
import type { IconRegistry } from '@agentcv/icons';

export interface MarkdownEditorProps {
  value: string;
  icons: IconRegistry;
  onChange: (next: string) => void;
  onRequestIconPicker: (onPicked: (slug: string) => void) => void;
}

const customTokenDecorator = new MatchDecorator({
  regexp: /(icon:[a-zA-Z0-9_-]+|!c\[[^\]]+\]\([^)]+\)|!bg\[[^\]]+\]\([^)]+\)|^:::.*$)/gm,
  decoration: (match) => {
    const token = match[0];
    if (token.startsWith('icon:')) return Decoration.mark({ class: 'cm-acv-icon' });
    if (token.startsWith(':::')) return Decoration.mark({ class: 'cm-acv-col' });
    return Decoration.mark({ class: 'cm-acv-color' });
  },
});

const customTokenPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = customTokenDecorator.createDeco(view);
    }
    update(update: import('@codemirror/view').ViewUpdate) {
      this.decorations = customTokenDecorator.updateDeco(update, this.decorations);
    }
  },
  { decorations: (v) => v.decorations },
);

export function MarkdownEditor({
  value,
  icons,
  onChange,
  onRequestIconPicker,
}: MarkdownEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const applyingExternalRef = useRef(false);
  const iconsRef = useRef(icons);
  iconsRef.current = icons;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!hostRef.current) return;

    const iconCompletionSource = (context: CompletionContext) => {
      const word = context.matchBefore(/icon:[a-zA-Z0-9_\u4e00-\u9fa5-]*/);
      if (!word || (word.from === word.to && !context.explicit)) return null;
      const query = word.text.slice('icon:'.length);
      const matches = iconsRef.current.search(query, { limit: 16 });
      return {
        from: word.from,
        options: matches.map((entry) => ({
          label: `icon:${entry.slug}`,
          detail: entry.name,
          info: entry.aliases.slice(0, 3).join(' · '),
          type: 'keyword',
        })),
      };
    };

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        markdown(),
        EditorView.lineWrapping,
        customTokenPlugin,
        autocompletion({ override: [iconCompletionSource] }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged || applyingExternalRef.current) return;
          onChangeRef.current(update.state.doc.toString());
        }),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === value) return;
    applyingExternalRef.current = true;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: value },
    });
    applyingExternalRef.current = false;
  }, [value]);

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    const view = viewRef.current;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to) || placeholder;
    view.dispatch({
      changes: { from, to, insert: `${before}${selected}${after}` },
      selection: { anchor: from + before.length + selected.length + after.length },
    });
    view.focus();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="md-editor">
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--surface-border)] px-3 py-1.5">
        <button
          type="button"
          className="acv-icon-btn"
          onClick={() => insertSnippet('**', '**', '加粗内容')}
          title="加粗"
        >
          <Bold size={14} />
        </button>
        <button
          type="button"
          className="acv-icon-btn"
          onClick={() => insertSnippet('*', '*', '斜体内容')}
          title="斜体"
        >
          <Italic size={14} />
        </button>
        <button
          type="button"
          className="acv-icon-btn"
          onClick={() => insertSnippet('`', '`', 'Tag')}
          title="徽章标签"
        >
          <Code size={14} />
        </button>
        <button
          type="button"
          className="acv-icon-btn"
          onClick={() => insertSnippet('\n- ', '', '要点内容')}
          title="列表项"
        >
          <List size={14} />
        </button>
        <span className="mx-1 h-4 w-px bg-[var(--surface-border)]" />
        <button
          type="button"
          className="acv-icon-btn gap-1 px-2 text-[12px]"
          onClick={() =>
            insertSnippet('\n::: start\n**公司 / 学校**\n:::\n**角色 / 专业**\n:::\n**2025.01 - 2026.06**\n::: end\n')
          }
          title="插入多列排版"
        >
          <Columns3 size={14} />
          <span>多列</span>
        </button>
        <button
          type="button"
          className="acv-icon-btn gap-1 px-2 text-[12px]"
          onClick={() =>
            onRequestIconPicker((slug) => {
              const view = viewRef.current;
              if (!view) return;
              const { from, to } = view.state.selection.main;
              const prevChar = from > 0 ? view.state.sliceDoc(from - 1, from) : ' ';
              const nextChar = to < view.state.doc.length ? view.state.sliceDoc(to, to + 1) : ' ';
              const prefix = /\s/.test(prevChar) ? '' : ' ';
              const suffix = /\s/.test(nextChar) ? '' : ' ';
              insertSnippet(`${prefix}icon:${slug}${suffix}`);
            })
          }
          title="插入图标 (支持输入 icon: 自动补全)"
          data-testid="md-insert-icon"
        >
          <SmilePlus size={14} />
          <span>图标</span>
        </button>
        <span className="ml-auto hidden text-[11px] text-[var(--text-secondary)] lg:inline">
          输入 <code className="rounded bg-black/5 px-1 dark:bg-white/10">icon:</code> 自动补全图标
        </span>
      </div>

      <div ref={hostRef} className="min-h-0 flex-1 overflow-hidden" />
    </div>
  );
}
