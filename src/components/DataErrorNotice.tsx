interface DataErrorNoticeProps {
  message: string;
  onRetry: () => void;
}

export function DataErrorNotice({ message, onRetry }: DataErrorNoticeProps) {
  return (
    <div
      role="alert"
      className="rounded-[4px] border border-[var(--line)] bg-[var(--bg)] p-4 space-y-3"
    >
      <p className="max-w-[75ch] text-sm text-[var(--muted)]">{message}</p>
      <div>
        <button type="button" onClick={onRetry} className="btn-secondary cursor-pointer">
          Try again
        </button>
      </div>
    </div>
  );
}
