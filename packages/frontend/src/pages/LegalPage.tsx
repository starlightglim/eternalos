import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LEGAL_DOCS, LEGAL_DOC_LIST, type LegalDocSlug } from '../content/legalDocs';
import styles from './LegalPage.module.css';

interface LegalPageProps {
  doc: LegalDocSlug;
}

export function LegalPage({ doc }: LegalPageProps) {
  const current = LEGAL_DOCS[doc];

  useEffect(() => {
    document.title = `${current.shortTitle} | EternalOS`;
    return () => {
      document.title = 'EternalOS';
    };
  }, [current.shortTitle]);

  return (
    <div className={styles.container}>
      <main className={styles.window}>
        <div className={styles.titleBar}>
          <span className={styles.titleText}>{current.title}</span>
          <span className={styles.versionTag}>v{current.version}</span>
        </div>

        <nav className={styles.nav} aria-label="Legal documents">
          <div className={styles.tabs}>
            {LEGAL_DOC_LIST.map((item) => (
              <Link
                key={item.slug}
                to={item.path}
                className={item.slug === doc ? `${styles.tab} ${styles.tabActive}` : styles.tab}
                aria-current={item.slug === doc ? 'page' : undefined}
              >
                {item.shortTitle}
              </Link>
            ))}
          </div>
          <Link to="/" className={styles.backLink}>
            Back to EternalOS
          </Link>
        </nav>

        <article className={styles.content}>
          <header className={styles.header}>
            <h1 className={styles.heading}>{current.title}</h1>
            <p className={styles.meta}>Effective {current.effectiveDate}</p>
            <p className={styles.intro}>{current.intro}</p>
          </header>

          {current.sections.map((section) => (
            <section key={section.heading} className={styles.section}>
              <h2 className={styles.sectionHeading}>{section.heading}</h2>
              {section.paragraphs?.map((text, idx) => (
                <p key={idx} className={styles.paragraph}>
                  {text}
                </p>
              ))}
              {section.bullets && (
                <ul className={styles.list}>
                  {section.bullets.map((bullet, idx) => (
                    <li key={idx} className={styles.listItem}>
                      {bullet}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </article>
      </main>
    </div>
  );
}
