import { ReactNode } from 'react';

interface PageShellProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function PageShell({ title, description, actions, children, className = '' }: PageShellProps) {
  return (
    <section className={`page-shell ${className}`}>
      <header className="page-shell__header">
        <div className="min-w-0">
          <h1 className="page-shell__title">{title}</h1>
          {description && <p className="page-shell__description">{description}</p>}
        </div>
        {actions && <div className="page-shell__actions">{actions}</div>}
      </header>
      {children}
    </section>
  );
}
