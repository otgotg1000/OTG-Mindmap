import React from 'react';
import { IconClose } from './Icons';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUT_GROUPS = [
  {
    title: 'Tree Editing',
    items: [
      { keys: 'Tab', desc: 'Create child node and focus' },
      { keys: 'Enter', desc: 'Create sibling node (or commit edit)' },
      { keys: 'Shift + Enter', desc: 'Insert line break while editing' },
      { keys: 'Space / F2', desc: 'Edit selected node inline' },
      { keys: 'Delete / Backspace', desc: 'Delete selected node(s) or link' },
      { keys: 'Ctrl/Cmd + D', desc: 'Duplicate selected node/subtree' },
      { keys: 'Ctrl/Cmd + V', desc: 'Paste indented list as child nodes' },
      { keys: 'Alt + Up / Down', desc: 'Reorder sibling node priority' },
      { keys: 'Ctrl/Cmd + /', desc: 'Collapse or expand branch' },
      { keys: '- [ ] item', desc: 'Interactive canvas checklist item' },
      { keys: '$E = mc^2$', desc: 'Inline offline LaTeX math formula' },
      { keys: 'Right-Click', desc: 'Open node or canvas context menu' },
    ],
  },
  {
    title: 'Navigation & View',
    items: [
      { keys: 'Arrow Keys', desc: 'Navigate across visible nodes' },
      { keys: 'Space + Drag / Middle Drag', desc: 'Pan infinite canvas' },
      { keys: 'Alt + Drag / Move Mode', desc: 'Pin & offset node position freely' },
      { keys: 'Draw Mode', desc: 'Sketch pen & highlighter ink on canvas' },
      { keys: 'Scroll / Pinch', desc: 'Zoom to exact cursor or touch midpoint' },
      { keys: 'Ctrl/Cmd + K or F', desc: 'Quick Search & Command Palette' },
      { keys: 'Ctrl/Cmd + H', desc: 'Batch Find & Replace across map' },
      { keys: 'F5', desc: 'Start Presentation Walkthrough' },
      { keys: 'F11 or Ctrl/Cmd + \\', desc: 'Toggle Focus / Zen Mode' },
      { keys: 'Shift + Click / Drag', desc: 'Multi-select nodes for batch actions or grouping' },
      { keys: 'Ctrl/Cmd + Z', desc: 'Undo last change' },
      { keys: 'Ctrl/Cmd + Shift + Z', desc: 'Redo change' },
      { keys: '?', desc: 'Toggle this Shortcuts Guide' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl hud-panel rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-panel)]">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Keyboard Shortcuts
          </h2>
          <button
            type="button"
            aria-label="Close Keyboard Shortcuts"
            onClick={onClose}
            className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <IconClose size={15} />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
                {group.title}
              </h3>
              <div className="space-y-2">
                {group.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="text-[var(--text-primary)]">
                      {item.desc}
                    </span>
                    <kbd className="px-2 py-0.5 rounded bg-[var(--bg-input)] border border-[var(--border-panel)] font-mono text-[11px] text-[var(--text-secondary)] whitespace-nowrap shrink-0">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
