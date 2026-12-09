import React, { useMemo } from 'react';
import { MindMapDocument } from '../types/mindmap';
import { computeMapInsights } from '../engine/treeOps';
import { IconChart, IconClose } from './Icons';

interface InsightsModalProps {
  doc: MindMapDocument;
  onJumpToNode: (nodeId: string) => void;
  onClose: () => void;
}

export const InsightsModal: React.FC<InsightsModalProps> = ({
  doc,
  onJumpToNode,
  onClose,
}) => {
  const insights = useMemo(() => computeMapInsights(doc), [doc]);

  const trackedTasks =
    insights.progressCounts.done +
    insights.progressCounts.inProgress +
    insights.progressCounts.todo;
  const completionPct =
    trackedTasks > 0
      ? Math.round((insights.progressCounts.done / trackedTasks) * 100)
      : 0;

  const maxBranchNodes = Math.max(
    1,
    ...insights.branches.map((b) => b.nodeCount)
  );

  // Donut SVG geometry
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const doneLen =
    trackedTasks > 0
      ? (insights.progressCounts.done / trackedTasks) * circumference
      : 0;
  const activeLen =
    trackedTasks > 0
      ? (insights.progressCounts.inProgress / trackedTasks) * circumference
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Map Insights Dashboard"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl hud-panel rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[86vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-panel)]">
          <div className="flex items-center gap-2 min-w-0">
            <IconChart size={16} className="text-[var(--accent-primary)] shrink-0" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">
              Map Insights — {doc.title}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close Map Insights"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <IconClose size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto otg-scroll p-5 space-y-5">
          {/* Primary Metric Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl border border-[var(--border-panel)] bg-[var(--bg-input)]">
              <div className="text-[11px] text-[var(--text-muted)]">
                Total Topics
              </div>
              <div className="mt-1 text-xl font-bold text-[var(--text-primary)] tabular-nums">
                {insights.totalNodes}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-[var(--border-panel)] bg-[var(--bg-input)]">
              <div className="text-[11px] text-[var(--text-muted)]">
                Max Branch Depth
              </div>
              <div className="mt-1 text-xl font-bold text-[var(--text-primary)] tabular-nums">
                {insights.maxDepth}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-[var(--border-panel)] bg-[var(--bg-input)]">
              <div className="text-[11px] text-[var(--text-muted)]">
                Notes & Images
              </div>
              <div className="mt-1 text-xl font-bold text-[var(--text-primary)] tabular-nums">
                {insights.notesCount + insights.imagesCount}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-[var(--border-panel)] bg-[var(--bg-input)]">
              <div className="text-[11px] text-[var(--text-muted)]">
                Stickies & Inbox
              </div>
              <div className="mt-1 text-xl font-bold text-[var(--text-primary)] tabular-nums">
                {insights.stickyCount + insights.inboxCount}
              </div>
            </div>
          </div>

          {/* Task Completion + Priority Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Donut Progress */}
            <div className="p-4 rounded-xl border border-[var(--border-panel)] bg-[var(--bg-input)] flex items-center gap-4">
              <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.14"
                    strokeWidth="9"
                  />
                  {trackedTasks > 0 && (
                    <>
                      <circle
                        cx="48"
                        cy="48"
                        r={radius}
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth="9"
                        strokeDasharray={`${activeLen + doneLen} ${circumference}`}
                        strokeLinecap="round"
                        transform="rotate(-90 48 48)"
                      />
                      <circle
                        cx="48"
                        cy="48"
                        r={radius}
                        fill="none"
                        stroke="#10B981"
                        strokeWidth="9"
                        strokeDasharray={`${doneLen} ${circumference}`}
                        strokeLinecap="round"
                        transform="rotate(-90 48 48)"
                      />
                    </>
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-base font-bold text-[var(--text-primary)] tabular-nums">
                    {completionPct}%
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    Done
                  </span>
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-1.5 text-xs">
                <div className="font-semibold text-[var(--text-primary)] mb-1">
                  Task Progress
                </div>
                <div className="flex items-center justify-between text-[var(--text-secondary)]">
                  <span>Completed</span>
                  <span className="font-semibold text-emerald-400 tabular-nums">
                    {insights.progressCounts.done}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[var(--text-secondary)]">
                  <span>In Progress</span>
                  <span className="font-semibold text-sky-400 tabular-nums">
                    {insights.progressCounts.inProgress}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[var(--text-secondary)]">
                  <span>To Do (0%)</span>
                  <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {insights.progressCounts.todo}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[var(--text-muted)]">
                  <span>Untracked Nodes</span>
                  <span className="tabular-nums">
                    {insights.progressCounts.untracked}
                  </span>
                </div>
              </div>
            </div>

            {/* Priority & Attachment Breakdown */}
            <div className="p-4 rounded-xl border border-[var(--border-panel)] bg-[var(--bg-input)] flex flex-col justify-between space-y-3">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Priority & Connections
              </div>

              <div className="space-y-2 text-xs">
                {[
                  {
                    label: 'P1 Urgent',
                    count: insights.priorityCounts.p1,
                    color: '#F43F5E',
                  },
                  {
                    label: 'P2 High',
                    count: insights.priorityCounts.p2,
                    color: '#F59E0B',
                  },
                  {
                    label: 'P3 Normal',
                    count: insights.priorityCounts.p3,
                    color: '#38BDF8',
                  },
                ].map((row) => {
                  const pct =
                    insights.totalNodes > 0
                      ? Math.round((row.count / insights.totalNodes) * 100)
                      : 0;
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[var(--text-secondary)]">
                          {row.label}
                        </span>
                        <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                          {row.count}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${row.count > 0 ? Math.max(6, pct) : 0}%`,
                            backgroundColor: row.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[var(--border-panel)] flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                <span>Cross-links: {insights.crossLinksCount}</span>
                <span>URL & Map links: {insights.linksCount}</span>
              </div>
            </div>
          </div>

          {/* Branch Breakdown */}
          <div className="p-4 rounded-xl border border-[var(--border-panel)] bg-[var(--bg-input)] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                Top-Level Branch Distribution
              </h3>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {insights.branches.length} branches
              </span>
            </div>

            {insights.branches.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-2">
                Add child branches from the root topic to inspect branch balance.
              </p>
            ) : (
              <div className="space-y-2">
                {insights.branches.map((branch) => {
                  const pct = Math.round((branch.nodeCount / maxBranchNodes) * 100);
                  return (
                    <button
                      key={branch.id}
                      type="button"
                      onClick={() => onJumpToNode(branch.id)}
                      className="w-full text-left group p-1.5 -mx-1.5 rounded-lg hover:bg-[var(--bg-panel-hover)] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: branch.color }}
                          />
                          <span className="font-medium text-[var(--text-primary)] truncate group-hover:text-[var(--accent-primary)]">
                            {branch.label}
                          </span>
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)] tabular-nums shrink-0">
                          {branch.nodeCount} node{branch.nodeCount === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.max(5, pct)}%`,
                            backgroundColor: branch.color,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
