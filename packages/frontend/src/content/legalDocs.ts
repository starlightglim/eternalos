/**
 * Plain-language legal policies for EternalOS.
 * Derived from design/10-privacy-tos.md and kept in sync with what EternalOS
 * actually collects, stores, and processes today.
 */

export const POLICY_VERSION = '2026-11-26';

export type LegalDocSlug = 'privacy' | 'terms' | 'acceptable-use' | 'dmca';

export interface LegalSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface LegalDocument {
  slug: LegalDocSlug;
  path: string;
  shortTitle: string;
  title: string;
  effectiveDate: string;
  version: string;
  intro: string;
  sections: LegalSection[];
}

export const LEGAL_DOCS: Record<LegalDocSlug, LegalDocument> = {
  privacy: {
    slug: 'privacy',
    path: '/privacy',
    shortTitle: 'Privacy Policy',
    title: 'EternalOS Privacy Policy',
    effectiveDate: POLICY_VERSION,
    version: POLICY_VERSION,
    intro:
      'EternalOS is a personal web desktop built on Cloudflare. This policy explains in plain language what data we collect, how we use it, and how you can export or delete everything.',
    sections: [
      {
        heading: 'What we collect',
        bullets: [
          'Account data: email address, chosen username, salted PBKDF2 password hash, hashed one-time recovery codes, signup consent timestamps, and (if you choose Google sign-in) your Google account ID and email.',
          'Desktop content: files, folders, notes, links, widgets, stickers, custom CSS, appearance tokens, wallpapers, cursors, sounds, app source/data, game cartridges, and Bazaar packs you upload or create.',
          'Operational data: IP address (for rate limiting and abuse prevention — not retained long-term), session tokens, and optional opt-in visitor view counts when you enable analytics.',
          'AI-derived data: image captions, tags, detected text, and dominant colors extracted from uploaded images, plus your Ask Eternal chat history and memories.',
        ],
      },
      {
        heading: 'What we do not collect',
        bullets: [
          'No precise geolocation, no phone numbers, no contact-book imports, no cross-site ad trackers, and no browser fingerprinting.',
          'We never sell your personal data.',
        ],
      },
      {
        heading: 'How we use your data',
        bullets: [
          'To operate your desktop, persist your files and appearance, and serve items you explicitly mark as public at /@username.',
          'To send transactional emails (account recovery, verification, username changes) when email delivery is configured.',
          'To run Ask Eternal, app generation, and image search features when you use them.',
          'To prevent abuse, enforce rate limits and quotas, and debug reliability issues.',
        ],
      },
      {
        heading: 'Sub-processors & infrastructure',
        bullets: [
          'Cloudflare, Inc. — edge compute (Workers, Durable Objects, Dynamic Workers), object storage (R2), key-value storage (KV), Workers AI, Pages hosting, Email Service, and optional Turnstile bot protection.',
          'Anthropic PBC (optional, if enabled by the operator) — assistant model inference.',
          'Resend, Inc. (optional fallback, if enabled) — transactional email delivery.',
          'Google LLC (optional) — OAuth sign-in if you choose "Sign in with Google".',
        ],
      },
      {
        heading: 'Public vs. private content',
        paragraphs: [
          'Desktop items default to private. Only items you explicitly mark as public (and that are not in the Trash) are exposed on your /@username desktop. Bazaar packs you publish and guestbook entries you submit are public.',
          'Permission-controlled file reads are served with Cache-Control: private, no-store and are excluded from service-worker caching. Note that files already downloaded by someone while public cannot be remotely recalled from their device.',
        ],
      },
      {
        heading: 'Browser storage & cookies',
        paragraphs: [
          'EternalOS does not use advertising or cross-site tracking cookies. Your browser stores session tokens, cached desktop state, and appearance/sound preferences in localStorage and sessionStorage so your desktop loads quickly and coordinates refreshes across tabs. Our service worker caches only the static application shell.',
        ],
      },
      {
        heading: 'Your rights, retention & deletion',
        bullets: [
          'Export: Download a full JSON export of your account and desktop data at any time from Settings → Account → Export Data.',
          'Delete: Initiate account deletion from Settings → Account. Your sessions are invalidated immediately, and after a 14-day grace period (during which you can cancel by signing in), our automated cleanup permanently purges your account, desktop state, R2 files, apps, chat threads, and published packs.',
          'Trash: Items moved to Trash are permanently removed after 30 days (or immediately when you click Empty Trash).',
          'EU, UK, and California users have rights of access, correction, erasure, portability, objection, and complaint under GDPR, UK-GDPR, and CCPA.',
        ],
      },
      {
        heading: 'Children',
        paragraphs: [
          'EternalOS is not intended for anyone under 13 years old. If we learn that an account belongs to someone under 13, we will suspend and delete it promptly. Parents or guardians may contact privacy@eternalos.app.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: ['Questions or privacy requests: privacy@eternalos.app.'],
      },
    ],
  },
  terms: {
    slug: 'terms',
    path: '/terms',
    shortTitle: 'Terms of Service',
    title: 'EternalOS Terms of Service',
    effectiveDate: POLICY_VERSION,
    version: POLICY_VERSION,
    intro:
      'By creating an account or using EternalOS, you agree to these Terms of Service and our Acceptable Use Policy.',
    sections: [
      {
        heading: 'Eligibility & account security',
        bullets: [
          'You must be at least 13 years old to create an account.',
          'You are responsible for keeping your password and recovery codes safe and for activity under your account.',
          'Do not impersonate other individuals or organizations or register reserved/misleading handles to deceive others.',
        ],
      },
      {
        heading: 'Your content',
        paragraphs: [
          'You retain ownership of the files, notes, apps, skins, themes, and games you create or upload to EternalOS. You grant us a limited, non-exclusive license to host, process, back up, and display your content solely to operate the service (and to display items you mark public). That license ends when you delete your content or account.',
        ],
      },
      {
        heading: 'Sandboxed apps & community packs',
        paragraphs: [
          'EternalOS lets you build, skin, and run apps inside sandboxed isolates and install community themes, cursors, sounds, and games from the Bazaar. Always review requested permissions before granting an app access to your files, profile, or outbound network hosts.',
        ],
      },
      {
        heading: 'Acceptable use & moderation',
        paragraphs: [
          'You agree to follow our Acceptable Use Policy. We may remove content or suspend/terminate accounts that violate these Terms, infringe copyrights, abuse infrastructure, or pose a safety risk to others.',
        ],
      },
      {
        heading: 'Availability & disclaimer',
        paragraphs: [
          'EternalOS is provided "as is" and "as available" without warranties of any kind. While we work hard to keep the service reliable, outages and data loss can happen — please keep local backups of important files (you can export your desktop at any time).',
        ],
      },
      {
        heading: 'Limitation of liability',
        paragraphs: [
          'To the maximum extent permitted by law, EternalOS and its operators are not liable for indirect, incidental, special, or consequential damages, and aggregate liability for any claim is limited to the amount you paid us in the preceding 12 months.',
        ],
      },
      {
        heading: 'Termination & changes',
        paragraphs: [
          'You may stop using EternalOS and delete your account at any time. We may update these Terms from time to time and will update the effective date above; material changes will be communicated clearly.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: ['Support and general inquiries: support@eternalos.app.'],
      },
    ],
  },
  'acceptable-use': {
    slug: 'acceptable-use',
    path: '/acceptable-use',
    shortTitle: 'Acceptable Use',
    title: 'EternalOS Acceptable Use Policy',
    effectiveDate: POLICY_VERSION,
    version: POLICY_VERSION,
    intro:
      'EternalOS is meant to be a creative, quiet personal space. The following activities and content are strictly prohibited.',
    sections: [
      {
        heading: 'Prohibited content & behavior',
        bullets: [
          'Child sexual abuse material (CSAM) or sexualized content involving minors. Zero tolerance; violations are terminated immediately and reported to NCMEC and relevant authorities.',
          'Credible threats of violence, incitement, or encouragement of self-harm.',
          'Targeted harassment, stalking, or doxxing (publishing private personal information without consent).',
          'Malware, phishing pages, credential harvesting, or attempts to escape the app/game sandbox or probe other users’ private data.',
          'Abuse of infrastructure, automated spam, rate-limit evasion, or excessive unapproved scraping.',
          'Unlawful content or infringement of others’ intellectual property rights.',
        ],
      },
      {
        heading: 'Reporting abuse',
        paragraphs: [
          'To report abuse, safety issues, or policy violations, email abuse@eternalos.app with the relevant /@username URL or Bazaar pack ID.',
        ],
      },
    ],
  },
  dmca: {
    slug: 'dmca',
    path: '/legal/dmca',
    shortTitle: 'DMCA',
    title: 'EternalOS Copyright & DMCA Policy',
    effectiveDate: POLICY_VERSION,
    version: POLICY_VERSION,
    intro:
      'EternalOS respects intellectual property rights and responds promptly to valid notices under the Digital Millennium Copyright Act (17 U.S.C. § 512).',
    sections: [
      {
        heading: 'Submitting a takedown notice',
        paragraphs: ['Send written DMCA notices to dmca@eternalos.app including all of the following:'],
        bullets: [
          'Identification of the copyrighted work claimed to have been infringed.',
          'Identification of the allegedly infringing material on EternalOS (including the exact URL, /@username path, or Bazaar pack ID).',
          'Your name, mailing address, telephone number, and email address.',
          'A statement that you have a good-faith belief that the disputed use is not authorized by the copyright owner, its agent, or the law.',
          'A statement, made under penalty of perjury, that the information in your notice is accurate and that you are the copyright owner or authorized to act on their behalf.',
          'Your physical or electronic signature.',
        ],
      },
      {
        heading: 'Counter-notices & repeat infringers',
        paragraphs: [
          'If your content was removed due to mistake or misidentification, you may submit a counter-notice to dmca@eternalos.app containing the elements required by 17 U.S.C. § 512(g)(3). Accounts subject to repeated valid copyright notices may be terminated under our repeat-infringer policy.',
        ],
      },
    ],
  },
};

export const LEGAL_DOC_LIST: LegalDocument[] = [
  LEGAL_DOCS.privacy,
  LEGAL_DOCS.terms,
  LEGAL_DOCS['acceptable-use'],
  LEGAL_DOCS.dmca,
];
