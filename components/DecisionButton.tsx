'use client';

/** Submit button that records which choice was clicked in a hidden "decision" field. */
export function DecisionButton({ value, className, children }: { value: string; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      className={className}
      onClick={(e) => {
        const form = e.currentTarget.form;
        if (!form) return;
        let input = form.querySelector<HTMLInputElement>('input[name="decision"]');
        if (!input) {
          input = document.createElement('input');
          input.type = 'hidden';
          input.name = 'decision';
          form.appendChild(input);
        }
        input.value = value;
      }}
    >
      {children}
    </button>
  );
}
