import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import {
  Bold,
  Code,
  Columns3,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Palette,
  Redo2,
  SmilePlus,
  Undo2,
} from 'lucide-react';
import { parseResumeMarkdown } from '@agentcv/core';
import type { IconRegistry } from '@agentcv/icons';
import {
  astToTiptapDoc,
  replaceBodyPreservingFrontmatter,
  tiptapDocToMarkdownBody,
} from './tiptap-adapter';
import { MultiColumnCell, MultiColumnNode } from './extensions/MultiColumnNode';
import { IconTokenNode } from './extensions/IconTokenNode';
import { BgHighlightMark, ColorTextMark } from './extensions/ColorMarks';
import { HtmlCommentNode } from './extensions/HtmlCommentNode';

export interface VisualEditorProps {
  rawMarkdown: string;
  revisionKey: string;
  icons: IconRegistry;
  themeColor: string;
  iconScale?: number;
  onChange: (nextMarkdown: string) => void;
  onRequestIconPicker: (onPicked: (slug: string) => void, initialSlug?: string) => void;
}

export function VisualEditor({
  rawMarkdown,
  revisionKey,
  icons,
  themeColor,
  iconScale = 1.25,
  onChange,
  onRequestIconPicker,
}: VisualEditorProps) {
  const iconsRef = useRef(icons);
  iconsRef.current = icons;
  const rawRef = useRef(rawMarkdown);
  rawRef.current = rawMarkdown;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onPickerRef = useRef(onRequestIconPicker);
  onPickerRef.current = onRequestIconPicker;

  const isSyncingRef = useRef(false);
  const lastEmittedBodyRef = useRef<string>('');
  const [slashOpen, setSlashOpen] = useState(false);

  const initialDoc = useMemo(() => {
    const parsed = parseResumeMarkdown(rawMarkdown);
    return astToTiptapDoc(parsed.ast);
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        codeBlock: false,
      }),
      Link.configure({ openOnClick: false }),
      Placeholder.configure({
        placeholder: '输入简历内容，或输入 /icon 插入大厂/技术图标、/cols 插入多列排版…',
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      MultiColumnCell,
      MultiColumnNode,
      ColorTextMark,
      BgHighlightMark,
      HtmlCommentNode,
      IconTokenNode.configure({
        getRegistry: () => iconsRef.current,
        onSelectIcon: (pos, currentSlug) => {
          onPickerRef.current((newSlug) => {
            if (!editor) return;
            editor
              .chain()
              .focus()
              .setNodeSelection(pos)
              .insertContent({ type: 'iconToken', attrs: { slug: newSlug } })
              .run();
          }, currentSlug);
        },
      }),
    ],
    content: initialDoc,
    onUpdate: ({ editor: ed }) => {
      if (isSyncingRef.current) return;
      const body = tiptapDocToMarkdownBody(ed.getJSON());
      lastEmittedBodyRef.current = body;
      const nextRaw = replaceBodyPreservingFrontmatter(rawRef.current, body);
      if (nextRaw !== rawRef.current) {
        rawRef.current = nextRaw;
        onChangeRef.current(nextRaw);
      }

      const { $from } = ed.state.selection;
      const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\0', '\0');
      if (textBefore.endsWith('/icon')) {
        setSlashOpen(false);
        ed.chain()
          .focus()
          .deleteRange({ from: $from.pos - 5, to: $from.pos })
          .run();
        onPickerRef.current((slug) => {
          ed.chain()
            .focus()
            .insertContent([{ type: 'text', text: ' ' }, { type: 'iconToken', attrs: { slug } }, { type: 'text', text: ' ' }])
            .run();
        });
      } else if (textBefore.endsWith('/cols')) {
        setSlashOpen(false);
        ed.chain()
          .focus()
          .deleteRange({ from: $from.pos - 5, to: $from.pos })
          .insertContent({
            type: 'multiColumn',
            content: [
              { type: 'multiColumnCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '公司 / 学校', marks: [{ type: 'bold' }] }] }] },
              { type: 'multiColumnCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '职位 / 专业', marks: [{ type: 'bold' }] }] }] },
              { type: 'multiColumnCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '2025.06 - 至今', marks: [{ type: 'bold' }] }] }] },
            ],
          })
          .run();
      } else if (textBefore.endsWith('/')) {
        setSlashOpen(true);
      } else if (slashOpen) {
        setSlashOpen(false);
      }
    },
  });

  useEffect(() => {
    if (!editor) return;
    const parsed = parseResumeMarkdown(rawMarkdown);
    const nextJson = astToTiptapDoc(parsed.ast);
    const nextCanonicalBody = tiptapDocToMarkdownBody(nextJson);
    if (nextCanonicalBody === lastEmittedBodyRef.current) return;
    isSyncingRef.current = true;
    editor.commands.setContent(nextJson, false);
    lastEmittedBodyRef.current = nextCanonicalBody;
    isSyncingRef.current = false;
  }, [editor, revisionKey]);

  const insertMultiColumn = () => {
    editor
      ?.chain()
      .focus()
      .insertContent({
        type: 'multiColumn',
        content: [
          { type: 'multiColumnCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '组织 / 公司', marks: [{ type: 'bold' }] }] }] },
          { type: 'multiColumnCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '角色 / 方向', marks: [{ type: 'bold' }] }] }] },
          { type: 'multiColumnCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: '2025.01 - 2026.06', marks: [{ type: 'bold' }] }] }] },
        ],
      })
      .run();
  };

  const openIconInsert = () => {
    onRequestIconPicker((slug) => {
      editor
        ?.chain()
        .focus()
        .insertContent([{ type: 'iconToken', attrs: { slug } }, { type: 'text', text: ' ' }])
        .run();
    });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="visual-editor">
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--surface-border)] px-3 py-1.5">
        <button
          type="button"
          className="acv-icon-btn"
          onClick={() => editor?.chain().focus().undo().run()}
          title="撤销 (⌘Z)"
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          className="acv-icon-btn"
          onClick={() => editor?.chain().focus().redo().run()}
          title="重做 (⇧⌘Z)"
        >
          <Redo2 size={14} />
        </button>
        <span className="mx-1 h-4 w-px bg-[var(--surface-border)]" />
        <button
          type="button"
          className={`acv-icon-btn ${editor?.isActive('heading', { level: 2 }) ? 'is-active' : ''}`}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          title="章节标题 (H2)"
        >
          <Heading2 size={14} />
        </button>
        <button
          type="button"
          className={`acv-icon-btn ${editor?.isActive('heading', { level: 3 }) ? 'is-active' : ''}`}
          onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
          title="姓名/副标题 (H3)"
        >
          <Heading3 size={14} />
        </button>
        <button
          type="button"
          className={`acv-icon-btn ${editor?.isActive('bold') ? 'is-active' : ''}`}
          onClick={() => editor?.chain().focus().toggleBold().run()}
          title="加粗"
        >
          <Bold size={14} />
        </button>
        <button
          type="button"
          className={`acv-icon-btn ${editor?.isActive('italic') ? 'is-active' : ''}`}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          title="斜体"
        >
          <Italic size={14} />
        </button>
        <button
          type="button"
          className={`acv-icon-btn ${editor?.isActive('code') ? 'is-active' : ''}`}
          onClick={() => editor?.chain().focus().toggleCode().run()}
          title="技术徽章标签 (`Tag`)"
        >
          <Code size={14} />
        </button>
        <button
          type="button"
          className={`acv-icon-btn ${editor?.isActive('bulletList') ? 'is-active' : ''}`}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          title="无序列表"
        >
          <List size={14} />
        </button>
        <button
          type="button"
          className={`acv-icon-btn ${editor?.isActive('orderedList') ? 'is-active' : ''}`}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          title="有序列表"
        >
          <ListOrdered size={14} />
        </button>
        <span className="mx-1 h-4 w-px bg-[var(--surface-border)]" />
        <button
          type="button"
          className={`acv-icon-btn ${editor?.isActive('colorText') ? 'is-active' : ''}`}
          onClick={() =>
            editor?.isActive('colorText')
              ? editor.chain().focus().unsetMark('colorText').run()
              : editor?.chain().focus().setMark('colorText', { color: themeColor }).run()
          }
          title="主题色文字 (!c)"
        >
          <Palette size={14} />
        </button>
        <button
          type="button"
          className={`acv-icon-btn ${editor?.isActive('bgHighlight') ? 'is-active' : ''}`}
          onClick={() =>
            editor?.isActive('bgHighlight')
              ? editor.chain().focus().unsetMark('bgHighlight').run()
              : editor?.chain().focus().setMark('bgHighlight', { color: '#e7f3f8' }).run()
          }
          title="浅色背景高亮 (!bg)"
        >
          <Highlighter size={14} />
        </button>
        <button
          type="button"
          className="acv-icon-btn gap-1 px-2 text-[12px]"
          onClick={insertMultiColumn}
          title="插入多列横排 (/cols)"
        >
          <Columns3 size={14} />
          <span>多列</span>
        </button>
        <button
          type="button"
          className="acv-icon-btn gap-1 px-2 text-[12px]"
          onClick={openIconInsert}
          title="插入矢量图标 (/icon)"
          data-testid="visual-insert-icon"
        >
          <SmilePlus size={14} />
          <span>图标</span>
        </button>
      </div>

      {slashOpen && (
        <div className="mx-4 mt-2 flex items-center gap-2 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-[12px] shadow-sm">
          <span className="text-[var(--text-secondary)]">斜杠快捷命令：</span>
          <button
            type="button"
            className="acv-btn py-0.5 text-[12px]"
            onClick={() => {
              setSlashOpen(false);
              if (editor) {
                const pos = editor.state.selection.$from.pos;
                editor.chain().focus().deleteRange({ from: Math.max(0, pos - 1), to: pos }).run();
              }
              openIconInsert();
            }}
          >
            /icon 插入图标
          </button>
          <button
            type="button"
            className="acv-btn py-0.5 text-[12px]"
            onClick={() => {
              setSlashOpen(false);
              if (editor) {
                const pos = editor.state.selection.$from.pos;
                editor.chain().focus().deleteRange({ from: Math.max(0, pos - 1), to: pos }).run();
              }
              insertMultiColumn();
            }}
          >
            /cols 插入多列
          </button>
        </div>
      )}

      <div
        className="acv-visual-scroll min-h-0 flex-1 overflow-y-auto px-5 py-4"
        style={{
          overscrollBehavior: 'contain',
          ['--acv-editor-icon-size' as string]: `${Math.max(0.95, Math.min(1.6, iconScale * 0.94)).toFixed(2)}em`,
        }}
      >
        <EditorContent editor={editor} className="acv-tiptap" />
      </div>
    </div>
  );
}
