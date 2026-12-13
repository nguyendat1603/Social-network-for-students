import React, { useEffect, useRef, useState } from 'react';

const QUICK_EMOJIS = [
  '😀', '😂', '😍', '🥰', '🤔', '😅',
  '😭', '🔥', '👍', '👏', '❤️', '🎉',
  '💯', '📚', '💻', '☕', '🙏', '✨',
];

interface EmojiPickerButtonProps {
  onSelect: (emoji: string) => void;
  disabled?: boolean;
  label?: string;
  align?: 'left' | 'right';
}

export const EmojiPickerButton: React.FC<EmojiPickerButtonProps> = ({
  onSelect,
  disabled = false,
  label = 'Chèn emoji',
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-expanded={open}
        title={label}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: 38,
          height: 38,
          padding: '0 10px',
          borderRadius: 9,
          border: '1px solid var(--border-color)',
          background: open ? 'var(--bg-secondary)' : '#ffffff',
          fontSize: 16,
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.55 : 1,
        }}
      >
        😊
      </button>

      {open && !disabled && (
        <div
          role="menu"
          aria-label="Chọn emoji"
          style={{
            position: 'absolute',
            bottom: 'calc(100% + 6px)',
            [align]: 0,
            zIndex: 60,
            background: '#ffffff',
            border: '1px solid var(--border-color)',
            borderRadius: 12,
            padding: 8,
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
            display: 'grid',
            gridTemplateColumns: 'repeat(6, 34px)',
            gap: 4,
          }}
        >
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              role="menuitem"
              onClick={() => {
                onSelect(emoji);
                setOpen(false);
              }}
              style={{
                width: 34,
                height: 34,
                minHeight: 34,
                padding: 0,
                border: 'none',
                borderRadius: 8,
                background: 'transparent',
                fontSize: 18,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
