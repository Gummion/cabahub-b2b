'use client';

/** Formulaire GET qui se soumet dès qu’un filtre change (recherche, tri, cases). */
export function AutoSubmit({ children, className, action }: { children: React.ReactNode; className?: string; action: string }) {
  return (
    <form
      action={action}
      method="get"
      className={className}
      onChange={(e) => {
        const t = e.target as HTMLElement;
        if (t.tagName === 'SELECT' || (t as HTMLInputElement).type === 'checkbox' || (t as HTMLInputElement).type === 'radio') (e.currentTarget as HTMLFormElement).requestSubmit();
      }}
    >
      {children}
    </form>
  );
}
