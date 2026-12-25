import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FolderOpen,
  Plug,
  Terminal,
  X,
} from 'lucide-react';
import type {
  AgentCvDesktopBridge,
  DetectedMcpHost,
  McpHostId,
} from '../desktop-bridge';

export interface AgentConnectModalProps {
  open: boolean;
  desktop: AgentCvDesktopBridge;
  onClose: () => void;
}

const HOST_DESCRIPTIONS: Record<McpHostId, string> = {
  claude: '~/.claude.json',
  cursor: '~/.cursor/mcp.json',
  codex: '~/.codex/config.toml',
  agy: '~/.gemini/config/mcp_config.json',
};

export function AgentConnectModal({
  open,
  desktop,
  onClose,
}: AgentConnectModalProps) {
  const [hosts, setHosts] = useState<DetectedMcpHost[]>([]);
  const [workspaceDir, setWorkspaceDir] = useState('');
  const [snippetJson, setSnippetJson] = useState('');
  const [installSkills, setInstallSkills] = useState(true);
  const [loading, setLoading] = useState(false);
  const [busyHost, setBusyHost] = useState<McpHostId | null>(null);
  const [feedback, setFeedback] = useState<{
    host?: McpHostId;
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'workspace' | 'snippet' | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const status = await desktop.getMcpStatus();
      setHosts(status.hosts);
      setWorkspaceDir(status.workspaceDir);
      setSnippetJson(status.snippetJson);
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : '读取 MCP 状态失败',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    void loadStatus();
  }, [open]);

  if (!open) return null;

  const handleSetup = async (host: McpHostId) => {
    setBusyHost(host);
    setFeedback(null);
    try {
      const res = await desktop.setupMcp({ host, installSkills });
      const hostRes = res.hosts[0];
      const skillNote =
        res.skills.length > 0
          ? `，并同步 ${res.skills.length} 个 Skill`
          : '';
      setFeedback({
        host,
        kind: 'success',
        text: `已配置 ${hostRes?.label ?? host}（${hostRes?.configPath ?? ''}）${skillNote}`,
      });
      await loadStatus();
    } catch (err) {
      setFeedback({
        host,
        kind: 'error',
        text: err instanceof Error ? err.message : '配置失败',
      });
    } finally {
      setBusyHost(null);
    }
  };

  const copyText = async (text: string, key: 'workspace' | 'snippet') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      setFeedback({ kind: 'error', text: '无法访问剪贴板，请手动复制' });
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="agent-connect-modal"
    >
      <div className="acv-modal flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[var(--surface-border)] bg-[var(--surface-elevated)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--surface-border)] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)]/12 text-[var(--accent)]">
              <Plug size={18} />
            </span>
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.02em]">
                接入外部 AI Agent
              </h2>
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                通过本地 MCP 服务与 Skill 让外部 AI 直接协作修改当前简历目录
              </p>
            </div>
          </div>
          <button
            type="button"
            className="acv-icon-btn"
            onClick={onClose}
            aria-label="关闭弹窗"
            data-testid="agent-connect-close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {/* Active Workspace */}
          <div className="rounded-2xl border border-[var(--surface-border)] bg-black/[0.025] p-3.5 dark:bg-white/[0.04]">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                当前协同工作区
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  className="acv-btn py-1 text-[11.5px]"
                  onClick={() => void copyText(workspaceDir, 'workspace')}
                >
                  {copiedKey === 'workspace' ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedKey === 'workspace' ? '已复制' : '复制路径'}</span>
                </button>
                <button
                  type="button"
                  className="acv-btn py-1 text-[11.5px]"
                  onClick={() => void desktop.revealInFolder(workspaceDir)}
                >
                  <FolderOpen size={12} />
                  <span>打开目录</span>
                </button>
              </div>
            </div>
            <div
              className="truncate font-mono text-[12px] text-[var(--text-primary)]"
              title={workspaceDir}
              data-testid="agent-connect-workspace"
            >
              {workspaceDir || '读取中…'}
            </div>
          </div>

          {/* Skills toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[var(--surface-border)] px-4 py-3">
            <div>
              <div className="text-[13px] font-medium">同步安装 AgentCV Skills</div>
              <div className="text-[11.5px] text-[var(--text-secondary)]">
                写入 agentcv 与 agentcv-coach 工作流指引，帮助 AI 遵守单文件真相与智能一页规则
              </div>
            </div>
            <input
              type="checkbox"
              checked={installSkills}
              onChange={(e) => setInstallSkills(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-[var(--accent)]"
              data-testid="agent-connect-install-skills"
            />
          </label>

          {/* Host list */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                选择 AI 客户端（非破坏式合并，不影响其他 MCP）
              </h3>
              {loading && (
                <span className="text-[11.5px] text-[var(--text-secondary)]">
                  扫描中…
                </span>
              )}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {hosts.map((host) => {
                const isBusy = busyHost === host.host;
                return (
                  <div
                    key={host.host}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--surface-border)] bg-[var(--surface-editor)] p-3.5"
                    data-testid={`mcp-host-card-${host.host}`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold tracking-[-0.01em]">
                          {host.label}
                        </span>
                        <div className="flex items-center gap-1">
                          {host.configured ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/14 px-2 py-0.5 text-[10.5px] font-medium text-emerald-600 dark:text-emerald-400"
                              data-testid={`mcp-host-badge-${host.host}`}
                            >
                              <CheckCircle2 size={10} />
                              <span>已配置</span>
                            </span>
                          ) : host.detected ? (
                            <span className="rounded-full bg-[var(--accent)]/12 px-2 py-0.5 text-[10.5px] font-medium text-[var(--accent)]">
                              已检测
                            </span>
                          ) : (
                            <span className="rounded-full bg-black/6 px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] dark:bg-white/10">
                              未检测
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-[11.5px] text-[var(--text-secondary)]">
                        {HOST_DESCRIPTIONS[host.host]}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSetup(host.host)}
                      data-testid={`mcp-setup-btn-${host.host}`}
                      className={`acv-btn w-full justify-center py-1.5 text-[12px] ${
                        host.configured ? '' : 'acv-btn-primary'
                      }`}
                    >
                      {isBusy
                        ? '配置中…'
                        : host.configured
                          ? '更新 MCP + Skill'
                          : '一键配置 MCP + Skill'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {feedback && (
            <div
              className={`rounded-2xl border px-3.5 py-2.5 text-[12px] ${
                feedback.kind === 'success'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300'
              }`}
              data-testid="agent-connect-feedback"
            >
              {feedback.text}
            </div>
          )}

          {/* Copyable JSON fallback */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--text-secondary)]">
                <Terminal size={13} />
                <span>手动配置 JSON（通用 MCP 客户端）</span>
              </div>
              <button
                type="button"
                className="acv-btn py-1 text-[11.5px]"
                onClick={() => void copyText(snippetJson, 'snippet')}
                data-testid="agent-connect-copy-json"
              >
                {copiedKey === 'snippet' ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedKey === 'snippet' ? '已复制 JSON' : '复制 JSON'}</span>
              </button>
            </div>
            <pre className="overflow-x-auto rounded-2xl border border-[var(--surface-border)] bg-black/[0.03] p-3.5 font-mono text-[11.5px] leading-relaxed text-[var(--text-primary)] dark:bg-black/30">
              {snippetJson || '{\n  "mcpServers": {}\n}'}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
