import React from 'react';
import { useEscapeKey } from '../../lib/useEscapeKey.js';

const DOCUMENTS = {
  privacy: {
    title: 'Privacy notice',
    intro:
      'Nevrossa is a trial workspace seeded with synthetic sample data. Do not enter real patient information.',
    sections: [
      {
        heading: 'What we store',
        body: 'Your account name, work email, practice name and a scrypt password hash. Clinical screens read and write only the seeded sample records.',
      },
      {
        heading: 'Session cookie',
        body: 'Sign-in uses a signed, httpOnly session cookie. It is not readable by page scripts and is cleared when you sign out or when the session expires.',
      },
      {
        heading: 'Audit log',
        body: 'Opening records writes an audit entry with identifiers such as the resource type, actor and timestamp. Chat text, SOAP notes and patient identifiers are never written to the audit log.',
      },
      {
        heading: 'Your controls',
        body: 'Sign out from the profile menu to end the session. Ask an administrator to suspend an account if access should stop immediately.',
      },
    ],
  },
  terms: {
    title: 'Terms of use',
    intro:
      'By using this trial workspace you agree to use sample data only and to treat the output as a demonstration.',
    sections: [
      {
        heading: 'Trial, not production',
        body: 'This environment is a product preview. It has no uptime commitment, no backup guarantee and may be reset without notice.',
      },
      {
        heading: 'Not medical advice',
        body: 'AI triage, SOAP notes, coding suggestions and appeal drafts are drafts for a licensed professional to review. They are not a diagnosis, a treatment plan or a coverage decision.',
      },
      {
        heading: 'No real patient data',
        body: 'Do not upload, paste or type protected health information. Records marked sample are synthetic and are not valid clinical documents.',
      },
      {
        heading: 'Acceptable use',
        body: 'Do not attempt to access another account, bypass role checks, disrupt the service or use the workspace to build a competing dataset.',
      },
    ],
  },
};

export default function LegalDialog({ document, onClose }) {
  useEscapeKey(onClose, Boolean(document));

  if (!document) return null;
  const doc = DOCUMENTS[document] || DOCUMENTS.privacy;

  return (
    <div className="auth-legal-overlay" onClick={onClose}>
      <div
        className="auth-legal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="auth-legal__head">
          <div>
            <span className="auth-legal__eyebrow">Nevrossa · Trial workspace</span>
            <h2 id="legal-title" className="auth-legal__title">
              {doc.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="auth-legal__close"
            aria-label={`Close ${doc.title}`}
          >
            <i className="fa-solid fa-xmark" aria-hidden="true" />
          </button>
        </div>

        <p className="auth-legal__intro">{doc.intro}</p>

        <div className="auth-legal__body">
          {doc.sections.map((section) => (
            <section key={section.heading}>
              <h3>{section.heading}</h3>
              <p>{section.body}</p>
            </section>
          ))}
        </div>

        <div className="auth-legal__foot">
          <span>Last updated December 4, 2026</span>
          <button type="button" onClick={onClose} className="auth-submit auth-submit--compact">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
