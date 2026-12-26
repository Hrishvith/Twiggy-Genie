/**
 * Genie's clarifying question as buttons: tapping one sends it as the user's answer.
 * The options are read from the question's text (lib/ui/quick-replies.ts); none found, none shown.
 */
export function QuickReplies({
  options,
  disabled,
  onSend,
}: {
  options: string[];
  disabled: boolean;
  onSend: (text: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Quick answers">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          disabled={disabled}
          onClick={() => onSend(option)}
          className="min-h-11 rounded-full border border-primary/40 bg-card px-4 font-medium text-primary transition-colors hover:bg-secondary disabled:opacity-50"
        >
          {option}
        </button>
      ))}
    </div>
  );
}
