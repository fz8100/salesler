'use client';

import { useState, useRef, useEffect } from 'react';
import { cn } from '@/lib/cn';
import Typography from '@/components/Typography';

interface InlineEditTextProps {
  value: string;
  onSave: (value: string) => void;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
  disabled?: boolean;
}

export function InlineEditText({
  value,
  onSave,
  className,
  inputClassName,
  placeholder,
  disabled,
}: InlineEditTextProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const handleSave = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== value) {
      onSave(trimmed);
    } else {
      setDraft(value);
    }
    setEditing(false);
  };

  const handleCancel = () => {
    setDraft(value);
    setEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSave();
    if (e.key === 'Escape') handleCancel();
  };

  if (disabled) {
    return <Typography variant="bodySm" className={className}>{value}</Typography>;
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={cn(
          'cursor-text rounded-full px-1 -mx-1 transition-colors duration-200 hover:bg-neutral-100 text-left',
          className,
        )}
        title="Click to edit"
      >
        {value || <Typography variant="bodySm" className="text-neutral-400">{placeholder ?? 'Click to edit'}</Typography>}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <input
        ref={inputRef}
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={handleSave}
        onKeyDown={handleKeyDown}
        className={cn(
          'rounded border-2 border-primary-300 bg-white px-2 py-0.5 text-sm outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500',
          inputClassName,
        )}
        placeholder={placeholder}
      />
    </div>
  );
}

interface InlineEditNumberProps {
  value: number;
  onSave: (value: number) => void;
  className?: string;
  prefix?: string;
  formatDisplay?: (value: number) => string;
  disabled?: boolean;
}

export function InlineEditNumber({
  value,
  onSave,
  className,
  prefix,
  formatDisplay,
  disabled,
}: InlineEditNumberProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const handleSave = () => {
    const num = Number(draft);
    if (!isNaN(num) && num !== value) {
      onSave(num);
    } else {
      setDraft(String(value));
    }
    setEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSave();
    if (e.key === 'Escape') {
      setDraft(String(value));
      setEditing(false);
    }
  };

  if (disabled) {
    return <Typography variant="bodySm" className={className}>{formatDisplay ? formatDisplay(value) : `${prefix ?? ''}${value}`}</Typography>;
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={cn(
          'cursor-text rounded-full px-1 -mx-1 transition-colors duration-200 hover:bg-neutral-100 text-left tabular-nums',
          className,
        )}
        title="Click to edit"
      >
        {formatDisplay ? formatDisplay(value) : `${prefix ?? ''}${value}`}
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      {prefix && <Typography variant="bodySm" className="text-neutral-500">{prefix}</Typography>}
      <input
        ref={inputRef}
        type="number"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={handleSave}
        onKeyDown={handleKeyDown}
        className="w-28 rounded border-2 border-primary-300 bg-white px-2 py-0.5 text-sm tabular-nums outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
      />
    </div>
  );
}

interface InlineEditSelectProps {
  value: string;
  options: { value: string; label: string }[];
  onSave: (value: string) => void;
  className?: string;
  displayValue?: string;
  disabled?: boolean;
}

export function InlineEditSelect({
  value,
  options,
  onSave,
  className,
  displayValue,
  disabled,
}: InlineEditSelectProps) {
  const [editing, setEditing] = useState(false);
  const selectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (editing && selectRef.current) {
      selectRef.current.focus();
    }
  }, [editing]);

  const handleChange = (newValue: string) => {
    if (newValue !== value) {
      onSave(newValue);
    }
    setEditing(false);
  };

  if (disabled) {
    return <Typography variant="bodySm" className={className}>{displayValue ?? value}</Typography>;
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={cn(
          'cursor-pointer rounded-full px-1 -mx-1 transition-colors duration-200 hover:bg-neutral-100 text-left',
          className,
        )}
        title="Click to change"
      >
        {displayValue ?? value}
      </button>
    );
  }

  return (
    <select
      ref={selectRef}
      value={value}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={() => setEditing(false)}
      className="rounded border-2 border-primary-300 bg-white px-2 py-0.5 text-sm outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
