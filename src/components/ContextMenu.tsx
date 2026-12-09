import React, { useEffect, useRef } from 'react';

export interface ContextMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  items,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const menuWidth = 224;
  const estHeight = items.length * 32 + 16;
  const clampedX =
    typeof window !== 'undefined'
      ? Math.min(x, window.innerWidth - menuWidth - 12)
      : x;
  const clampedY =
    typeof window !== 'undefined'
      ? Math.min(y, window.innerHeight - estHeight - 12)
      : y;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Context Menu"
      style={{
        left: `${Math.max(8, clampedX)}px`,
        top: `${Math.max(8, clampedY)}px`,
        width: `${menuWidth}px`,
      }}
      className="no-print fixed z-50 hud-panel rounded-xl p-1.5 shadow-2xl"
    >
      {items.map((item) => (
        <React.Fragment key={item.id}>
          {item.dividerBefore && (
            <div className="my-1 h-px bg-[var(--border-panel)]" />
          )}
          <button
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              if (item.disabled) return;
              item.onSelect();
              onClose();
            }}
            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left transition-colors disabled:opacity-35 ${
              item.danger
                ? 'text-rose-400 hover:bg-rose-500/15'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-panel-hover)]'
            }`}
          >
            <span className="truncate font-medium">{item.label}</span>
            {item.shortcut && (
              <kbd className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                {item.shortcut}
              </kbd>
            )}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
};
