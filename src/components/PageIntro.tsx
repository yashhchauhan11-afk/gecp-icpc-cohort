import { useEffect, type ReactNode } from 'react';

interface PageIntroProps {
  title: string;
  description: string;
  documentTitle?: string;
  children?: ReactNode;
}

export function PageIntro({ title, description, documentTitle, children }: PageIntroProps) {
  useEffect(() => {
    const pageName = (documentTitle ?? title).trim();
    document.title = pageName ? `${pageName} · GECP ICPC Club` : 'GECP ICPC Club';
  }, [documentTitle, title]);

  return (
    <section className="space-y-6">
      <header className="max-w-[75ch] space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">
          {title}
        </h1>
        <p className="text-base leading-relaxed text-[var(--muted)]">{description}</p>
      </header>
      {children}
    </section>
  );
}
