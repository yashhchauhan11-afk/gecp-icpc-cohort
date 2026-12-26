import { MarkdownContent } from '../components/MarkdownContent';
import { PageIntro } from '../components/PageIntro';
import { StatusCheck } from '../components/StatusCheck';
import { SEASON_CONFIG } from '../lib/data';
import { useRegisteredMember } from '../lib/useRegisteredMember';
import { getStartDocument } from '../lib/start';
import { isSafeHttpUrl, isWhatsAppUrl } from '../lib/url';

export function StartPage() {
  const doc = getStartDocument();
  const { isRegisteredHere } = useRegisteredMember();
  const reportUrl = SEASON_CONFIG.forms?.report?.trim() ?? '';
  const showReport = isSafeHttpUrl(reportUrl);
  const whatsappUrl = SEASON_CONFIG.links?.whatsapp?.trim() ?? '';
  const showWhatsApp = isWhatsAppUrl(whatsappUrl);
  const visibleSections = isRegisteredHere
    ? doc.sections.filter((section) => section.id !== 'not-on-the-board-yet')
    : doc.sections;

  return (
    <PageIntro
      title={doc.title}
      description="Quick start guide after joining the GECP ICPC practice cohort."
    >
      <div className="space-y-6">
        {visibleSections.map((section) => (
          <section
            key={section.id}
            id={section.id}
            aria-labelledby={`heading-${section.id}`}
            className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-4"
          >
            <h2
              id={`heading-${section.id}`}
              className="font-heading text-xl font-semibold text-[var(--text)]"
            >
              {section.heading}
            </h2>

            {section.body && <MarkdownContent markdown={section.body} />}

            {section.id === 'not-on-the-board-yet' && (
              <div className="border-t border-[var(--line)] pt-4 space-y-2">
                <h3 className="font-heading text-base font-semibold text-[var(--text)]">
                  Check my status
                </h3>
                <StatusCheck showStartLink={false} />
              </div>
            )}
          </section>
        ))}

        {showReport && (
          <section
            id="stuck"
            aria-labelledby="heading-stuck"
            className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3"
          >
            <h2 id="heading-stuck" className="font-heading text-xl font-semibold text-[var(--text)]">
              Stuck?
            </h2>
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              Send a note to the organisers if something looks wrong.
            </p>
            <div>
              <a
                href={reportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
              >
                Open report form<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          </section>
        )}

        {showWhatsApp && (
          <section
            id="stay-in-the-loop"
            aria-labelledby="heading-stay-in-the-loop"
            className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3"
          >
            <h2
              id="heading-stay-in-the-loop"
              className="font-heading text-xl font-semibold text-[var(--text)]"
            >
              Stay in the loop
            </h2>
            <p className="max-w-[75ch] text-sm text-[var(--muted)]">
              Get round reminders and club updates on WhatsApp.
            </p>
            <div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary"
              >
                Join WhatsApp updates<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </div>
          </section>
        )}
      </div>
    </PageIntro>
  );
}
