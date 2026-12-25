import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanelLeftOpen, SlidersHorizontal } from 'lucide-react';
import {
  deleteSection,
  parseResumeMarkdown,
  reorderSections,
  solveAutoFit,
  updateFrontmatter,
  type OverlayConfig,
  type ResumeStyle,
} from '@agentcv/core';
import { createIconRegistry, type IconEntry } from '@agentcv/icons';
import {
  AGENT_ENGINEER_STARTER,
  RESUME_TEMPLATES,
  getStyleSkin,
  type ResumeTemplateMeta,
  type StyleSkinId,
} from '@agentcv/templates';
import { LocalRepository } from './repositories/local';
import { StaticRepository } from './repositories/static';
import type {
  ConflictState,
  DocumentRepository,
  HistoryItem,
  ResumeListItem,
  RuntimeMode,
  UploadIconInput,
} from './repositories/types';
import { VisualEditor } from './editors/VisualEditor';
import { MarkdownEditor } from './editors/MarkdownEditor';
import { PreviewPane } from './components/PreviewPane';
import { TopBar, type EditorMode } from './components/TopBar';
import { WorkspaceNav } from './components/WorkspaceNav';
import { StylePopover } from './components/StylePopover';
import { IconPickerModal } from './components/IconPickerModal';
import { TemplateGalleryPage } from './components/TemplateGalleryPage';
import { MyResumesPage } from './components/MyResumesPage';
import { PhotoModal } from './components/PhotoModal';
import { AgentToast, type AgentToastNotice } from './components/AgentToast';
import { AgentConnectModal } from './components/AgentConnectModal';
import { DesktopUpdateBanner } from './components/DesktopUpdateBanner';
import { HistoryDrawer } from './components/HistoryDrawer';
import { MobileSheet } from './components/MobileSheet';
import { parseHashRoute, routeToHash, type AppRoute } from './routing';
import {
  getDesktopBridge,
  getPathBasename,
  type DesktopMenuCommand,
  type UpdateCheckState,
} from './desktop-bridge';

const SPLIT_STORAGE_KEY = 'agentcv:editor-split-pct';
const DEFAULT_SPLIT_PCT = 42;
const MIN_SPLIT_PCT = 24;
const MAX_SPLIT_PCT = 62;

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function App() {
  const desktop = useMemo(() => getDesktopBridge(), []);
  const [workspaceDir, setWorkspaceDir] = useState<string>('');
  const [recentWorkspaces, setRecentWorkspaces] = useState<string[]>([]);
  const [agentConnectOpen, setAgentConnectOpen] = useState(false);
  const [updateState, setUpdateState] = useState<UpdateCheckState | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);

  const [content, setContent] = useState<string>(AGENT_ENGINEER_STARTER);
  const [revision, setRevision] = useState<string>('');
  const [externalRevKey, setExternalRevKey] = useState<string>('init');
  const [fileName, setFileName] = useState<string>('resume.md');
  const [resumes, setResumes] = useState<ResumeListItem[]>([]);
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>('static');
  const [statusText, setStatusText] = useState<string>('初始化中…');
  const [editorMode, setEditorMode] = useState<EditorMode>('visual');
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [zoom, setZoom] = useState<number>(0.9);
  const [splitPct, setSplitPct] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(SPLIT_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= MIN_SPLIT_PCT && saved <= MAX_SPLIT_PCT) {
        return saved;
      }
    } catch {
      // Ignore storage error
    }
    return DEFAULT_SPLIT_PCT;
  });
  const [editorCollapsed, setEditorCollapsed] = useState<boolean>(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState<boolean>(false);

  const [colorTheme, setColorTheme] = useState<'light' | 'dark'>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light',
  );
  const [iconColorMode, setIconColorMode] = useState<'brand' | 'monochrome'>('brand');
  const [customIcons, setCustomIcons] = useState<IconEntry[]>([]);

  const [activeRoute, setActiveRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? parseHashRoute(window.location.hash) : 'editor',
  );
  const [styleOpen, setStyleOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [iconPicker, setIconPicker] = useState<{ open: boolean; onPick?: (slug: string) => void }>({
    open: false,
  });

  const [agentNotice, setAgentNotice] = useState<AgentToastNotice | null>(null);
  const [conflict, setConflict] = useState<ConflictState | null>(null);
  const [isFitting, setIsFitting] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);

  const mainRef = useRef<HTMLElement | null>(null);
  const repoRef = useRef<DocumentRepository>(new StaticRepository());
  const revisionRef = useRef(revision);
  revisionRef.current = revision;
  const contentRef = useRef(content);
  contentRef.current = content;
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveSummaryRef = useRef<string | undefined>(undefined);
  const noticeTimerRef = useRef<number | null>(null);
  const showNoticeRef = useRef<
    | ((
        summary: string,
        sectionIdOrOpts?:
          | string
          | {
              sectionId?: string;
              hideUndo?: boolean;
              action?: { label: string; onClick: () => void };
            },
      ) => void)
    | null
  >(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', colorTheme);
    if (desktop) {
      void desktop.syncTitleBarTheme(colorTheme);
    }
  }, [colorTheme, desktop]);

  // Desktop-only bootstrap: workspace info, updater stream, and .md drag-and-drop.
  useEffect(() => {
    if (!desktop) return;
    let cancelled = false;

    const loadWorkspaceInfo = () => {
      void desktop
        .getWorkspaceInfo()
        .then((info) => {
          if (cancelled) return;
          setWorkspaceDir(info.workspaceDir);
          setRecentWorkspaces(info.recentWorkspaces);
        })
        .catch(() => undefined);
    };
    loadWorkspaceInfo();

    const unsubscribeUpdate = desktop.onUpdateState((next) => {
      if (cancelled) return;
      setUpdateState(next);
      if (next.status === 'available' || next.status === 'downloaded') {
        setUpdateDismissed(false);
      }
    });

    void desktop.checkForUpdates().catch(() => undefined);

    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
      }
    };
    const onDrop = (e: DragEvent) => {
      const files = Array.from(e.dataTransfer?.files ?? []);
      const mdFile = files.find((f) => f.name.toLowerCase().endsWith('.md'));
      if (!mdFile) return;
      e.preventDefault();
      const filePath = desktop.getPathForFile(mdFile);
      if (filePath) {
        void desktop
          .openExternalMarkdownPath(filePath)
          .then((res) => {
            if (res.opened) loadWorkspaceInfo();
          })
          .catch((err) => {
            showNoticeRef.current?.(
              err instanceof Error ? err.message : '打开拖拽文件失败',
              { hideUndo: true },
            );
          });
      }
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);

    return () => {
      cancelled = true;
      unsubscribeUpdate();
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [desktop]);

  // Sync Hash route with browser Back / Forward buttons
  useEffect(() => {
    const onHashChange = () => {
      setActiveRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Global keyboard shortcuts (zero animation!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setEditorMode((prev) => (prev === 'visual' ? 'md' : 'visual'));
      } else if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setEditorCollapsed((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void persistNow(contentRef.current, '手动保存');
      } else if (e.key === 'Escape') {
        setStyleOpen(false);
        setPhotoOpen(false);
        setHistoryOpen(false);
        setMobileSheetOpen(false);
        setAgentConnectOpen(false);
        setIconPicker({ open: false });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const iconRegistry = useMemo(() => createIconRegistry(customIcons), [customIcons]);

  const parsedDoc = useMemo(() => parseResumeMarkdown(content), [content]);

  const showNotice = useCallback(
    (
      summary: string,
      sectionIdOrOpts?:
        | string
        | {
            sectionId?: string;
            hideUndo?: boolean;
            action?: { label: string; onClick: () => void };
          },
    ) => {
      if (typeof sectionIdOrOpts === 'string' || sectionIdOrOpts === undefined) {
        setAgentNotice({ summary, sectionId: sectionIdOrOpts });
      } else {
        setAgentNotice({ summary, ...sectionIdOrOpts });
      }
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = window.setTimeout(() => setAgentNotice(null), 6000);
    },
    [],
  );
  showNoticeRef.current = showNotice;

  const refreshResumeList = useCallback(async () => {
    try {
      const { resumes: list } = await repoRef.current.listResumes();
      setResumes(list);
    } catch {
      // Non-fatal if list endpoint temporarily unavailable
    }
  }, []);

  const persistNow = useCallback(
    async (nextContent: string, summary?: string, force = false) => {
      const repo = repoRef.current;
      setStatusText('保存中…');
      try {
        const res = await repo.save(nextContent, force ? undefined : revisionRef.current || undefined, summary);
        if (res.ok) {
          setRevision(res.revision);
          setConflict(null);
          setStatusText(repo.mode === 'local' ? '已同步到磁盘' : '已保存到本地浏览器');
          void refreshResumeList();
        } else {
          setConflict(res.conflict);
          setStatusText('检测到版本冲突');
        }
      } catch {
        setStatusText(repo.mode === 'local' ? '保存失败（服务未连接）' : '本地保存失败');
      }
    },
    [refreshResumeList],
  );

  const scheduleSave = useCallback(
    (nextContent: string, summary?: string) => {
      pendingSaveSummaryRef.current = summary;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        void persistNow(nextContent, summary);
      }, 280);
    },
    [persistNow],
  );

  const flushPendingSave = useCallback(
    async (summary?: string): Promise<void> => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        const resolvedSummary =
          summary ?? pendingSaveSummaryRef.current ?? '切页自动保存';
        pendingSaveSummaryRef.current = undefined;
        await persistNow(contentRef.current, resolvedSummary);
      }
    },
    [persistNow],
  );

  const navigateTo = useCallback(
    (route: AppRoute) => {
      if (route !== 'editor') {
        void flushPendingSave();
        setStyleOpen(false);
        setPhotoOpen(false);
        setHistoryOpen(false);
        setMobileSheetOpen(false);
        setIconPicker({ open: false });
      }
      if (route === 'resumes') {
        void refreshResumeList();
      }
      setActiveRoute(route);
      const targetHash = routeToHash(route);
      if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
    },
    [flushPendingSave, refreshResumeList],
  );

  // Bootstrap: probe LocalRepository only when served by local dev server or Vite DEV
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    const init = async () => {
      const shouldProbeLocal =
        import.meta.env.DEV ||
        Boolean(document.querySelector('meta[name="agentcv-runtime"][content="local"]'));

      if (shouldProbeLocal) {
        const local = new LocalRepository();
        try {
          const payload = await local.load();
          if (cancelled) return;
          repoRef.current = local;
          setRuntimeMode('local');
          setFileName(payload.fileName ?? payload.path.split('/').pop() ?? 'resume.md');
          setContent(payload.content);
          setRevision(payload.revision);
          setExternalRevKey(payload.revision);
          setStatusText('本地协同已连接');

          const [icons, resumeList] = await Promise.all([
            local.loadCustomIcons(),
            local.listResumes().catch(() => ({ activeId: '', resumes: [] })),
          ]);
          if (!cancelled) {
            setCustomIcons(icons);
            setResumes(resumeList.resumes);
          }

          unsubscribe = local.subscribe((ev) => {
            if (ev.revision && ev.revision === revisionRef.current) return;
            setRevision(ev.revision);
            setContent(ev.content);
            if (ev.fileName) setFileName(ev.fileName);
            setExternalRevKey(`${ev.revision}-${Date.now()}`);
            setConflict(null);
            void refreshResumeList();
            if (ev.source === 'agent' || ev.source === 'cli') {
              setStatusText('已接收 Agent 更新');
              showNotice(ev.summary || 'Agent 已更新简历', ev.sectionId);
            }
          });
          return;
        } catch {
          // Fall through cleanly to zero-backend StaticRepository
        }
      }

      if (cancelled) return;
      const staticRepo = new StaticRepository();
      repoRef.current = staticRepo;
      const [payload, icons, resumeList] = await Promise.all([
        staticRepo.load(),
        staticRepo.loadCustomIcons(),
        staticRepo.listResumes(),
      ]);
      if (cancelled) return;
      setRuntimeMode('static');
      setFileName(payload.fileName ?? payload.path);
      setContent(payload.content);
      setRevision(payload.revision);
      setExternalRevKey(payload.revision);
      setCustomIcons(icons);
      setResumes(resumeList.resumes);
      setStatusText('纯静态离线模式');
    };

    void init();
    return () => {
      cancelled = true;
      unsubscribe?.();
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, [showNotice, refreshResumeList]);

  const applyLocalMutation = useCallback(
    (nextContent: string, summary?: string, syncVisual = false) => {
      setContent(nextContent);
      setStatusText('待保存…');
      if (syncVisual) setExternalRevKey(`mut-${Date.now()}`);
      scheduleSave(nextContent, summary);
    },
    [scheduleSave],
  );

  // 1:1 Pointer Capture split resize (Apple direct manipulation)
  const handleSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = mainRef.current;
    if (!container) return;
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    setIsDraggingSplit(true);
    let latestPct = splitPct;

    const onMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((ev.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(MIN_SPLIT_PCT, Math.min(MAX_SPLIT_PCT, Number(rawPct.toFixed(1))));
      latestPct = clamped;
      setSplitPct(clamped);
    };

    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      setIsDraggingSplit(false);
      try {
        localStorage.setItem(SPLIT_STORAGE_KEY, String(latestPct));
      } catch {
        // Ignore
      }
    };

    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  };

  const handlePatchStyle = useCallback(
    (patch: Partial<ResumeStyle>) => {
      const next = updateFrontmatter(contentRef.current, { style: patch });
      applyLocalMutation(next, '更新排版样式', false);
    },
    [applyLocalMutation],
  );

  const handleUpdateOverlay = useCallback(
    (kind: 'avatar' | 'schoolBadge', patch: Partial<OverlayConfig>) => {
      const next = updateFrontmatter(contentRef.current, { [kind]: patch });
      applyLocalMutation(next, kind === 'avatar' ? '更新证件照' : '更新校徽', false);
    },
    [applyLocalMutation],
  );

  const handleSelectSkin = useCallback(
    (skinId: StyleSkinId) => {
      const skin = getStyleSkin(skinId);
      const next = updateFrontmatter(contentRef.current, {
        template: skinId,
        style: { themeColor: skin.defaultThemeColor },
      });
      applyLocalMutation(next, `切换视觉风格：${skin.name}`, false);
    },
    [applyLocalMutation],
  );

  // Create a brand new resume from a Template Gallery card
  const handleCreateFromTemplate = useCallback(
    async (tpl: ResumeTemplateMeta) => {
      try {
        const { resume, doc } = await repoRef.current.createResume({
          name: tpl.name,
          templateId: tpl.id,
          select: true,
        });
        const loaded = doc ?? (await repoRef.current.load());
        setFileName(loaded.fileName ?? resume.fileName);
        setContent(loaded.content);
        setRevision(loaded.revision);
        setExternalRevKey(`new-${loaded.revision}-${Date.now()}`);
        setConflict(null);
        setStatusText(repoRef.current.mode === 'local' ? '已新建简历文件' : '已新建本地简历');
        showNotice(`已基于「${tpl.name}」创建新简历：${resume.fileName}`);
        await refreshResumeList();
        navigateTo('editor');
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '创建简历失败');
      }
    },
    [navigateTo, refreshResumeList, showNotice],
  );

  const handleReplaceCurrentWithTemplate = useCallback(
    (tpl: ResumeTemplateMeta) => {
      applyLocalMutation(tpl.markdown, `套用模板范本：${tpl.name}`, true);
      showNotice(`已套用「${tpl.name}」范本（原版本已自动保存快照，可随时撤销）`);
      navigateTo('editor');
    },
    [applyLocalMutation, navigateTo, showNotice],
  );

  const handleSelectResume = useCallback(
    async (id: string) => {
      try {
        const payload = await repoRef.current.selectResume(id);
        setFileName(payload.fileName ?? payload.path.split('/').pop() ?? 'resume.md');
        setContent(payload.content);
        setRevision(payload.revision);
        setExternalRevKey(`sel-${payload.revision}-${Date.now()}`);
        setConflict(null);
        setStatusText(repoRef.current.mode === 'local' ? '本地协同已连接' : '纯静态离线模式');
        await refreshResumeList();
        navigateTo('editor');
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '切换简历失败');
      }
    },
    [navigateTo, refreshResumeList, showNotice],
  );

  const handleDuplicateResume = useCallback(
    async (id: string) => {
      try {
        const copy = await repoRef.current.duplicateResume(id);
        await refreshResumeList();
        showNotice(`已创建副本：${copy.fileName}`);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '创建副本失败');
      }
    },
    [refreshResumeList, showNotice],
  );

  const handleRenameResume = useCallback(
    async (id: string, newName: string) => {
      const renamed = await repoRef.current.renameResume(id, newName);
      if (renamed.active) {
        setFileName(renamed.fileName);
      }
      await refreshResumeList();
      showNotice(`已重命名为：${renamed.fileName}`);
    },
    [refreshResumeList, showNotice],
  );

  const handleDeleteResume = useCallback(
    async (id: string) => {
      try {
        const { doc } = await repoRef.current.deleteResume(id);
        setFileName(doc.fileName ?? doc.path.split('/').pop() ?? 'resume.md');
        setContent(doc.content);
        setRevision(doc.revision);
        setExternalRevKey(`del-${doc.revision}-${Date.now()}`);
        await refreshResumeList();
        showNotice('已移入回收站');
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '删除失败');
      }
    },
    [refreshResumeList, showNotice],
  );

  const handleMoveSection = useCallback(
    (sectionId: string, direction: -1 | 1) => {
      const doc = parseResumeMarkdown(contentRef.current);
      const movable = doc.sections.filter((s) => s.id !== 'header').map((s) => s.id);
      const idx = movable.indexOf(sectionId);
      const targetIdx = idx + direction;
      if (idx < 0 || targetIdx < 0 || targetIdx >= movable.length) return;
      [movable[idx], movable[targetIdx]] = [movable[targetIdx], movable[idx]];
      const { content: next } = reorderSections(contentRef.current, movable);
      applyLocalMutation(next, '调整章节顺序', true);
    },
    [applyLocalMutation],
  );

  const handleDeleteSection = useCallback(
    (sectionId: string) => {
      const { content: next } = deleteSection(contentRef.current, sectionId);
      applyLocalMutation(next, '删除章节', true);
    },
    [applyLocalMutation],
  );

  const handleFitOnePage = useCallback(async () => {
    setIsFitting(true);
    try {
      const repo = repoRef.current;
      if (repo.fitOnePage) {
        const res = await repo.fitOnePage(parsedDoc.frontmatter.style.targetPages || 1);
        if (res) {
          setContent(res.content);
          setRevision(res.revision);
          setExternalRevKey(`fit-${res.revision}`);
          showNotice(
            res.fitted
              ? '智能一页已完成排版收敛'
              : `已触及可读下限，仍超出约 ${res.overflowMm}mm（建议精简 ${res.suggestedTrimLines} 行）`,
          );
          return;
        }
      }
      const pageEl = document.querySelector<HTMLElement>('[data-testid="a4-preview"] .acv-page');
      if (!pageEl) return;
      const result = await solveAutoFit(
        parsedDoc.frontmatter.style,
        (cand) => {
          const prevStyle = pageEl.getAttribute('style') ?? '';
          pageEl.style.setProperty('--acv-margin-y', `${cand.marginY}mm`);
          pageEl.style.setProperty('--acv-section-gap', `${cand.sectionGap}px`);
          pageEl.style.setProperty('--acv-line-height', String(cand.lineHeight));
          pageEl.style.setProperty('--acv-font-size', `${cand.fontSize}px`);
          const prevMin = pageEl.style.minHeight;
          pageEl.style.minHeight = '0px';
          const mm = pageEl.scrollHeight / (96 / 25.4);
          pageEl.style.minHeight = prevMin;
          pageEl.setAttribute('style', prevStyle);
          return mm;
        },
        parsedDoc.frontmatter.style.targetPages || 1,
      );
      const updated = updateFrontmatter(contentRef.current, { style: result.appliedStyle });
      applyLocalMutation(updated, '智能一页排版收敛', false);
      showNotice(
        result.fitted
          ? '智能一页已完成排版收敛'
          : `已触及可读下限，仍超出约 ${result.overflowMm}mm（建议精简 ${result.suggestedTrimLines} 行）`,
      );
    } finally {
      setIsFitting(false);
    }
  }, [parsedDoc.frontmatter.style, applyLocalMutation, showNotice]);

  const handleExport = useCallback(
    async (format: 'pdf' | 'png' | 'md' | 'print') => {
      if (format === 'print') {
        window.print();
        return;
      }
      if (format === 'md') {
        if (desktop) {
          try {
            const base64 = bytesToBase64(new TextEncoder().encode(contentRef.current));
            const saved = await desktop.saveExportedFile({
              defaultFileName: fileName,
              format: 'md',
              dataBase64: base64,
            });
            if (saved.saved && saved.filePath) {
              showNotice(`已导出 ${getPathBasename(saved.filePath)}`, {
                hideUndo: true,
                action: {
                  label: desktop.platform === 'darwin' ? '在 Finder 中显示' : '在文件夹中显示',
                  onClick: () => void desktop.revealInFolder(saved.filePath),
                },
              });
            }
          } catch (err) {
            showNotice(err instanceof Error ? err.message : '导出失败', {
              hideUndo: true,
            });
          }
          return;
        }
        triggerBlobDownload(new Blob([contentRef.current], { type: 'text/markdown;charset=utf-8' }), fileName);
        return;
      }
      const repo = repoRef.current;
      if (!repo.exportBinary) {
        window.print();
        return;
      }
      setExportingFormat(format);
      try {
        await persistNow(contentRef.current, '导出前自动保存');
        const blob = await repo.exportBinary(format);
        if (blob) {
          const base = fileName.replace(/\.md$/i, '');
          const defaultFileName = `${base}.${format}`;
          if (desktop) {
            const bytes = new Uint8Array(await blob.arrayBuffer());
            const saved = await desktop.saveExportedFile({
              defaultFileName,
              format,
              dataBase64: bytesToBase64(bytes),
            });
            if (saved.saved && saved.filePath) {
              showNotice(`已导出 ${getPathBasename(saved.filePath)}`, {
                hideUndo: true,
                action: {
                  label: desktop.platform === 'darwin' ? '在 Finder 中显示' : '在文件夹中显示',
                  onClick: () => void desktop.revealInFolder(saved.filePath),
                },
              });
            }
          } else {
            triggerBlobDownload(blob, defaultFileName);
          }
        }
      } catch (err) {
        showNotice(err instanceof Error ? err.message : '导出失败');
      } finally {
        setExportingFormat(null);
      }
    },
    [desktop, fileName, persistNow, showNotice],
  );

  const handleOpenHistory = useCallback(async () => {
    const list = await repoRef.current.listHistory();
    setHistoryItems(list);
    setHistoryOpen(true);
  }, []);

  const handleRestoreSnapshot = useCallback(
    async (snapshotId: string) => {
      const payload = await repoRef.current.restoreSnapshot(snapshotId, revisionRef.current || undefined);
      setContent(payload.content);
      setRevision(payload.revision);
      setExternalRevKey(`restore-${payload.revision}-${Date.now()}`);
      setStatusText('已恢复历史快照');
      showNotice('已恢复至所选历史快照');
    },
    [showNotice],
  );

  const handleUndoLatest = useCallback(async () => {
    const list = await repoRef.current.listHistory();
    if (list.length > 0) {
      await handleRestoreSnapshot(list[0].id);
    }
  }, [handleRestoreSnapshot]);

  const handleUploadCustomIcon = useCallback(async (input: UploadIconInput) => {
    const entry = await repoRef.current.uploadCustomIcon(input);
    setCustomIcons((prev) => [entry, ...prev.filter((i) => i.slug !== entry.slug)]);
    return entry;
  }, []);

  const handleImportMarkdown = useCallback(
    async (file: File) => {
      const text = await file.text();
      try {
        const { resume, doc } = await repoRef.current.createResume({
          name: file.name,
          markdown: text,
          select: true,
        });
        const loaded = doc ?? (await repoRef.current.load());
        setFileName(loaded.fileName ?? resume.fileName);
        setContent(loaded.content);
        setRevision(loaded.revision);
        setExternalRevKey(`import-${loaded.revision}-${Date.now()}`);
        await refreshResumeList();
        showNotice(`已导入新简历：${resume.fileName}`);
        navigateTo('editor');
      } catch {
        setFileName(file.name);
        applyLocalMutation(text, `导入文件：${file.name}`, true);
        navigateTo('editor');
      }
    },
    [applyLocalMutation, navigateTo, refreshResumeList, showNotice],
  );

  const resolveAssetUrl = useCallback((src: string) => repoRef.current.resolveAssetUrl(src), []);

  const handlePickWorkspace = useCallback(async () => {
    if (!desktop) return;
    await flushPendingSave('切换工作区前自动保存');
    const res = await desktop.pickWorkspaceFolder();
    if (res.switched && res.workspaceDir) {
      setWorkspaceDir(res.workspaceDir);
    }
  }, [desktop, flushPendingSave]);

  const handleSwitchWorkspace = useCallback(
    async (dir: string) => {
      if (!desktop) return;
      await flushPendingSave('切换工作区前自动保存');
      const res = await desktop.switchWorkspace(dir);
      if (res.switched && res.workspaceDir) {
        setWorkspaceDir(res.workspaceDir);
      }
    },
    [desktop, flushPendingSave],
  );

  const handleOpenMarkdownDialog = useCallback(async () => {
    if (!desktop) return;
    await flushPendingSave('切换工作区前自动保存');
    const res = await desktop.openMarkdownFileDialog();
    if (res.opened) {
      const info = await desktop.getWorkspaceInfo().catch(() => null);
      if (info) {
        setWorkspaceDir(info.workspaceDir);
        setRecentWorkspaces(info.recentWorkspaces);
      }
    }
  }, [desktop, flushPendingSave]);

  const handleRevealWorkspace = useCallback(() => {
    if (!desktop) return;
    void desktop.revealInFolder(workspaceDir || undefined);
  }, [desktop, workspaceDir]);

  const handleUpdateAction = useCallback(() => {
    if (!desktop) return;
    void desktop.installOrOpenUpdate().catch((err) => {
      showNotice(err instanceof Error ? err.message : '更新操作失败', { hideUndo: true });
    });
  }, [desktop, showNotice]);

  // Wire native desktop menu commands to live callbacks via ref so listeners stay single-bound.
  const menuHandlerRef = useRef<(cmd: DesktopMenuCommand) => void>(() => {});
  menuHandlerRef.current = (cmd: DesktopMenuCommand) => {
    switch (cmd) {
      case 'new-resume':
        navigateTo('templates');
        break;
      case 'switch-workspace':
        void handlePickWorkspace();
        break;
      case 'open-md':
      case 'import-md':
        void handleOpenMarkdownDialog();
        break;
      case 'export-pdf':
        void handleExport('pdf');
        break;
      case 'export-png':
        void handleExport('png');
        break;
      case 'toggle-editor-mode':
        setEditorMode((prev) => (prev === 'visual' ? 'md' : 'visual'));
        break;
      case 'toggle-editor-collapsed':
        setEditorCollapsed((v) => !v);
        break;
      case 'toggle-theme':
        setColorTheme((t) => (t === 'dark' ? 'light' : 'dark'));
        break;
      case 'zoom-in':
        setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))));
        break;
      case 'zoom-out':
        setZoom((z) => Math.max(0.5, Number((z - 0.1).toFixed(2))));
        break;
      case 'zoom-reset':
        setZoom(0.9);
        break;
      case 'fit-one-page':
        void handleFitOnePage();
        break;
      case 'open-agent-connect':
        setAgentConnectOpen(true);
        break;
    }
  };

  useEffect(() => {
    if (!desktop) return;
    return desktop.onMenuCommand((cmd) => menuHandlerRef.current(cmd));
  }, [desktop]);

  if (activeRoute === 'resumes' || activeRoute === 'templates') {
    return (
      <div className="flex h-dvh flex-col overflow-hidden">
        <WorkspaceNav
          activeRoute={activeRoute}
          activeFileName={fileName}
          resumeCount={Math.max(1, resumes.length)}
          templateCount={RESUME_TEMPLATES.length}
          colorTheme={colorTheme}
          onNavigate={navigateTo}
          onImportMarkdown={(f) => void handleImportMarkdown(f)}
          onToggleTheme={() => setColorTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          desktopPlatform={desktop?.platform}
          workspaceDir={workspaceDir}
          recentWorkspaces={recentWorkspaces}
          onPickWorkspace={() => void handlePickWorkspace()}
          onSwitchWorkspace={(dir) => void handleSwitchWorkspace(dir)}
          onOpenMarkdownDialog={() => void handleOpenMarkdownDialog()}
          onRevealWorkspace={handleRevealWorkspace}
          onOpenAgentConnect={() => setAgentConnectOpen(true)}
        />

        {desktop && (
          <DesktopUpdateBanner
            state={updateState}
            dismissed={updateDismissed}
            onAction={handleUpdateAction}
            onDismiss={() => setUpdateDismissed(true)}
          />
        )}

        <AgentToast
          notice={agentNotice}
          onUndo={() => void handleUndoLatest()}
          onDismissNotice={() => setAgentNotice(null)}
          conflict={null}
          onAcceptLatest={() => {}}
          onForceSaveMine={() => {}}
        />

        {activeRoute === 'resumes' ? (
          <MyResumesPage
            runtimeMode={runtimeMode}
            resumes={resumes}
            icons={iconRegistry}
            resolveAssetUrl={resolveAssetUrl}
            onSelect={(id) => void handleSelectResume(id)}
            onOpenTemplateGallery={() => navigateTo('templates')}
            onDuplicate={(id) => void handleDuplicateResume(id)}
            onRename={handleRenameResume}
            onDelete={(id) => void handleDeleteResume(id)}
            onImportMarkdown={(f) => void handleImportMarkdown(f)}
          />
        ) : (
          <TemplateGalleryPage
            icons={iconRegistry}
            onCreateFromTemplate={(tpl) => void handleCreateFromTemplate(tpl)}
            onReplaceCurrentWithTemplate={handleReplaceCurrentWithTemplate}
          />
        )}

        {desktop && (
          <AgentConnectModal
            open={agentConnectOpen}
            desktop={desktop}
            onClose={() => setAgentConnectOpen(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div className={`flex h-dvh flex-col overflow-hidden ${isDraggingSplit ? 'select-none cursor-col-resize' : ''}`}>
      <TopBar
        fileName={fileName}
        resumeCount={Math.max(1, resumes.length)}
        runtimeMode={runtimeMode}
        statusText={statusText}
        editorMode={editorMode}
        onEditorModeChange={setEditorMode}
        editorCollapsed={editorCollapsed}
        onToggleEditorCollapsed={() => setEditorCollapsed((v) => !v)}
        colorTheme={colorTheme}
        onToggleTheme={() => setColorTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        zoom={zoom}
        onZoomChange={setZoom}
        isFitting={isFitting}
        onFitOnePage={() => void handleFitOnePage()}
        onOpenMyResumes={() => navigateTo('resumes')}
        onOpenTemplates={() => navigateTo('templates')}
        onOpenStyle={() => setStyleOpen((v) => !v)}
        onOpenPhoto={() => setPhotoOpen(true)}
        onOpenHistory={() => void handleOpenHistory()}
        onImportMarkdown={(f) => void handleImportMarkdown(f)}
        onExport={(fmt) => void handleExport(fmt)}
        exportingFormat={exportingFormat}
        desktopPlatform={desktop?.platform}
        workspaceDir={workspaceDir}
        recentWorkspaces={recentWorkspaces}
        onPickWorkspace={() => void handlePickWorkspace()}
        onSwitchWorkspace={(dir) => void handleSwitchWorkspace(dir)}
        onOpenMarkdownDialog={() => void handleOpenMarkdownDialog()}
        onRevealWorkspace={handleRevealWorkspace}
        onOpenAgentConnect={() => setAgentConnectOpen(true)}
      />

      {desktop && (
        <DesktopUpdateBanner
          state={updateState}
          dismissed={updateDismissed}
          onAction={handleUpdateAction}
          onDismiss={() => setUpdateDismissed(true)}
        />
      )}

      {/* Mobile & Tablet Segmented Control & Quick Tool Trigger (< 1024px) */}
      <div className="acv-chrome no-print flex items-center justify-between px-3 py-2 lg:hidden">
        <div className="inline-flex rounded-full border border-[var(--surface-border)] bg-black/5 p-0.5 text-[12px] dark:bg-white/10">
          <button
            type="button"
            onClick={() => setMobilePane('edit')}
            data-testid="mobile-tab-edit"
            className={`rounded-full px-3.5 py-1 font-medium ${
              mobilePane === 'edit' ? 'bg-[var(--surface-editor)] shadow-sm' : 'text-[var(--text-secondary)]'
            }`}
          >
            编辑
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('preview')}
            data-testid="mobile-tab-preview"
            className={`rounded-full px-3.5 py-1 font-medium ${
              mobilePane === 'preview' ? 'bg-[var(--surface-editor)] shadow-sm' : 'text-[var(--text-secondary)]'
            }`}
          >
            预览
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="acv-btn py-1 text-[12px]"
            onClick={() => setEditorMode((m) => (m === 'visual' ? 'md' : 'visual'))}
          >
            {editorMode === 'visual' ? '切 MD' : '切可视化'}
          </button>
          <button
            type="button"
            className="acv-btn py-1 text-[12px]"
            onClick={() => setMobileSheetOpen(true)}
            data-testid="mobile-sheet-trigger"
          >
            <SlidersHorizontal size={13} />
            <span>工具</span>
          </button>
        </div>
      </div>

      <AgentToast
        notice={agentNotice}
        onUndo={() => void handleUndoLatest()}
        onDismissNotice={() => setAgentNotice(null)}
        conflict={conflict}
        onAcceptLatest={() => {
          if (!conflict) return;
          setContent(conflict.currentContent);
          setRevision(conflict.currentRevision);
          setExternalRevKey(`accept-${conflict.currentRevision}`);
          setConflict(null);
          setStatusText('已同步最新磁盘版本');
        }}
        onForceSaveMine={() => void persistNow(contentRef.current, '覆盖保存本地版本', true)}
      />

      <main ref={mainRef} className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Pane: Dual-Mode Editor (Resizable 24%-62% & Collapsible on Desktop) */}
        {!editorCollapsed && (
          <section
            aria-label="简历编辑区"
            data-testid="editor-pane"
            className={`no-print flex min-h-0 shrink-0 flex-col bg-[var(--surface-editor)] ${
              mobilePane === 'edit' ? 'w-full lg:w-[var(--acv-split-pct)]' : 'hidden lg:flex lg:w-[var(--acv-split-pct)]'
            }`}
            style={{ ['--acv-split-pct' as string]: `${splitPct}%` }}
          >
            {editorMode === 'visual' ? (
              <VisualEditor
                rawMarkdown={content}
                revisionKey={externalRevKey}
                icons={iconRegistry}
                themeColor={parsedDoc.frontmatter.style.themeColor}
                iconScale={parsedDoc.frontmatter.style.iconScale}
                onChange={(next) => applyLocalMutation(next, '可视化编辑', false)}
                onRequestIconPicker={(onPick) => setIconPicker({ open: true, onPick })}
              />
            ) : (
              <MarkdownEditor
                value={content}
                icons={iconRegistry}
                onChange={(next) => applyLocalMutation(next, 'Markdown 源码编辑', false)}
                onRequestIconPicker={(onPick) => setIconPicker({ open: true, onPick })}
              />
            )}
          </section>
        )}

        {/* Draggable Apple Split Divider (Desktop >= 1024px) */}
        {!editorCollapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="拖动调整编辑区与预览区宽度，双击复位"
            data-testid="split-resizer"
            onPointerDown={handleSplitPointerDown}
            onDoubleClick={() => {
              setSplitPct(DEFAULT_SPLIT_PCT);
              try {
                localStorage.setItem(SPLIT_STORAGE_KEY, String(DEFAULT_SPLIT_PCT));
              } catch {
                // Ignore
              }
            }}
            className="no-print group relative z-20 hidden w-2 shrink-0 cursor-col-resize items-center justify-center border-l border-[var(--surface-border)] bg-[var(--surface-canvas)] transition-colors hover:bg-[var(--accent)]/12 lg:flex"
            style={{ touchAction: 'none' }}
            title="拖拽缩放左右宽度 · 双击复位"
          >
            <span className="h-10 w-1 rounded-full bg-black/15 transition-colors group-hover:bg-[var(--accent)] dark:bg-white/20" />
          </div>
        )}

        {/* Floating Expand Button when Left Editor is Collapsed */}
        {editorCollapsed && (
          <button
            type="button"
            onClick={() => setEditorCollapsed(false)}
            data-testid="btn-expand-editor-float"
            className="acv-btn no-print fixed top-16 left-4 z-20 shadow-md backdrop-blur-xl"
            title="展开左侧编辑区 (⌘\)"
          >
            <PanelLeftOpen size={14} />
            <span>展开编辑</span>
          </button>
        )}

        {/* Right Pane: Shared A4 Real-Time Preview */}
        <div className={`min-h-0 min-w-0 flex-1 ${mobilePane === 'preview' ? 'flex' : 'hidden lg:flex'}`}>
          <PreviewPane
            doc={parsedDoc}
            icons={iconRegistry}
            iconColorMode={iconColorMode}
            zoom={zoom}
            resolveAssetUrl={resolveAssetUrl}
            onMoveSection={handleMoveSection}
            onDeleteSection={handleDeleteSection}
            onUpdateOverlay={handleUpdateOverlay}
            onFitOnePage={() => void handleFitOnePage()}
            isFitting={isFitting}
          />
        </div>
      </main>

      <StylePopover
        open={styleOpen}
        activeSkinId={parsedDoc.frontmatter.template}
        onSelectSkin={handleSelectSkin}
        style={parsedDoc.frontmatter.style}
        iconColorMode={iconColorMode}
        onChangeIconColorMode={setIconColorMode}
        onPatchStyle={handlePatchStyle}
        onClose={() => setStyleOpen(false)}
      />

      <IconPickerModal
        open={iconPicker.open}
        icons={iconRegistry}
        colorMode={iconColorMode}
        onPick={(slug) => iconPicker.onPick?.(slug)}
        onUploadCustomIcon={handleUploadCustomIcon}
        onClose={() => setIconPicker({ open: false })}
      />

      <PhotoModal
        open={photoOpen}
        avatar={parsedDoc.frontmatter.avatar}
        schoolBadge={parsedDoc.frontmatter.schoolBadge}
        resolveAssetUrl={resolveAssetUrl}
        onUploadAsset={(file) => repoRef.current.uploadAsset(file)}
        onUpdateOverlay={handleUpdateOverlay}
        onClose={() => setPhotoOpen(false)}
      />

      <HistoryDrawer
        open={historyOpen}
        items={historyItems}
        onRestore={(id) => void handleRestoreSnapshot(id)}
        onClose={() => setHistoryOpen(false)}
      />

      <MobileSheet
        open={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        onOpenTemplates={() => navigateTo('templates')}
        onOpenStyle={() => setStyleOpen(true)}
        onOpenPhoto={() => setPhotoOpen(true)}
        onFitOnePage={() => void handleFitOnePage()}
      />

      {desktop && (
        <AgentConnectModal
          open={agentConnectOpen}
          desktop={desktop}
          onClose={() => setAgentConnectOpen(false)}
        />
      )}
    </div>
  );
}
