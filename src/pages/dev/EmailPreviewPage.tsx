import { useEffect, useMemo, useState } from 'react';
import { BrandLogo } from '../../components/common/BrandLogo';
import {
  EMAIL_BRAND,
  renderPasswordResetTemplate,
  renderVerifyEmailTemplate,
  type RenderedEmail,
} from '../../emails';

type TemplateId = 'verify-email' | 'password-reset';
type ViewportMode = 'side-by-side' | 'desktop' | 'mobile';
type ContentTab = 'preview' | 'text' | 'html';

const TEMPLATE_OPTIONS: Array<{
  id: TemplateId;
  label: string;
  eyebrow: string;
  defaultExpiry: string;
}> = [
  {
    id: 'verify-email',
    label: 'Email Address Verification',
    eyebrow: 'Template 1',
    defaultExpiry: '',
  },
  {
    id: 'password-reset',
    label: 'Password Reset',
    eyebrow: 'Template 2',
    defaultExpiry: '',
  },
];

function EmailFrame({
  title,
  html,
  width,
  height,
  label,
  badge,
}: {
  title: string;
  html: string;
  width: number;
  height: number;
  label: string;
  badge: string;
}) {
  return (
    <div className="flex flex-col gap-2.5 min-w-0">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
            {label}
          </span>
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant">
            {badge}
          </span>
        </div>
        <span className="font-mono text-[11px] text-light-outline dark:text-dark-outline">
          {width} &times; {height}
        </span>
      </div>

      <div
        className={`rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-[#FAF9F6] overflow-hidden shadow-sm ${
          width <= 420 ? 'mx-auto w-full max-w-[390px]' : 'w-full'
        }`}
      >
        {/* Minimal mail client chrome */}
        <div className="flex items-center gap-1.5 px-3 py-2 border-b border-[#E5E2DA] bg-[#F3F1EC]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D8D4CB]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#D8D4CB]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#D8D4CB]" />
          <span className="ml-2 font-mono text-[11px] text-[#71717A] truncate">
            {title}
          </span>
        </div>
        <iframe
          title={`${label} — ${title}`}
          srcDoc={html}
          sandbox="allow-same-origin"
          style={{ width: '100%', height: `${height}px`, border: 0, display: 'block', background: '#FAF9F6' }}
        />
      </div>
    </div>
  );
}

export function EmailPreviewPage() {
  const [selectedId, setSelectedId] = useState<TemplateId>('verify-email');
  const [viewport, setViewport] = useState<ViewportMode>('side-by-side');
  const [contentTab, setContentTab] = useState<ContentTab>('preview');
  const [recipientName, setRecipientName] = useState('Aarav Sharma');
  const [email, setEmail] = useState('aarav.sharma@example.com');
  const [expiryMap, setExpiryMap] = useState<Record<TemplateId, string>>({
    'verify-email': '',
    'password-reset': '',
  });
  const [copiedKey, setCopiedKey] = useState<'html' | 'text' | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [previewEmail, setPreviewEmail] = useState<RenderedEmail | null>(null);
  const [exportEmail, setExportEmail] = useState<RenderedEmail | null>(null);

  const localLogoUrl = useMemo(
    () => (typeof window !== 'undefined' ? `${window.location.origin}/assets/brand-logo-v2.jpg` : EMAIL_BRAND.logoUrl),
    [],
  );

  const activeMeta = TEMPLATE_OPTIONS.find((item) => item.id === selectedId) ?? TEMPLATE_OPTIONS[0];
  const expiresInText = expiryMap[selectedId];

  useEffect(() => {
    let active = true;
    setRenderError(null);

    const run = async () => {
      try {
        const previewPromise =
          selectedId === 'verify-email'
            ? renderVerifyEmailTemplate({
                recipientName,
                email,
                verificationUrl:
                  'https://vitap-campus-events.vercel.app/auth/action?mode=verifyEmail&oobCode=AbCdEfGhIjKlMnOpQrStUvWxYz1234567890&lang=en',
                expiresInText,
                siteUrl: EMAIL_BRAND.siteUrl,
                logoUrl: localLogoUrl,
              })
            : renderPasswordResetTemplate({
                recipientName,
                email,
                resetUrl:
                  'https://vitap-campus-events.vercel.app/auth/action?mode=resetPassword&oobCode=ZyXwVuTsRqPoNmLkJiHgFeDcBa0987654321&lang=en',
                expiresInText,
                siteUrl: EMAIL_BRAND.siteUrl,
                logoUrl: localLogoUrl,
              });

        const exportPromise =
          selectedId === 'verify-email'
            ? renderVerifyEmailTemplate({
                recipientName,
                email,
                verificationUrl:
                  'https://vitap-campus-events.vercel.app/auth/action?mode=verifyEmail&oobCode=AbCdEfGhIjKlMnOpQrStUvWxYz1234567890&lang=en',
                expiresInText,
                siteUrl: EMAIL_BRAND.siteUrl,
                logoUrl: EMAIL_BRAND.logoUrl,
              })
            : renderPasswordResetTemplate({
                recipientName,
                email,
                resetUrl:
                  'https://vitap-campus-events.vercel.app/auth/action?mode=resetPassword&oobCode=ZyXwVuTsRqPoNmLkJiHgFeDcBa0987654321&lang=en',
                expiresInText,
                siteUrl: EMAIL_BRAND.siteUrl,
                logoUrl: EMAIL_BRAND.logoUrl,
              });

        const [previewRes, exportRes] = await Promise.all([previewPromise, exportPromise]);
        if (!active) return;
        setPreviewEmail(previewRes);
        setExportEmail(exportRes);
      } catch (err) {
        if (!active) return;
        setRenderError(err instanceof Error ? err.message : 'Failed to render email template.');
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [email, expiresInText, localLogoUrl, recipientName, selectedId]);

  const handleCopy = async (kind: 'html' | 'text') => {
    const value = kind === 'html' ? exportEmail?.html : exportEmail?.text;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey((curr) => (curr === kind ? null : curr)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background">
      {/* Top Workbench Header */}
      <header className="sticky top-0 z-20 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-4 md:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="md" rounded="rounded-md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                  Email Templates
                </h1>
                <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary border border-light-primary/20 dark:border-dark-primary/20">
                  Dev Only
                </span>
              </div>
              <p className="hidden sm:block font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-tight">
                React Email &middot; No Resend integration yet
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy('text')}
              disabled={!exportEmail}
              className="h-8 px-3 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors disabled:opacity-50"
            >
              {copiedKey === 'text' ? 'Copied Text' : 'Copy Text'}
            </button>
            <button
              type="button"
              onClick={() => void handleCopy('html')}
              disabled={!exportEmail}
              className="h-8 px-3 rounded-md bg-burgundy hover:bg-burgundy-soft text-white text-label-md transition-colors disabled:opacity-50"
            >
              {copiedKey === 'html' ? 'Copied HTML' : 'Copy HTML'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 md:px-6 py-5 flex flex-col gap-5">
        {/* Controls Toolbar */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
          {/* Template Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            {TEMPLATE_OPTIONS.map((tpl) => {
              const active = tpl.id === selectedId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedId(tpl.id)}
                  className={`h-9 px-3.5 rounded-md font-label text-label-md transition-colors border ${
                    active
                      ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary border-light-primary/30 dark:border-dark-primary/30'
                      : 'bg-transparent border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Viewport Switcher */}
            {contentTab === 'preview' && (
              <div className="inline-flex rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container p-0.5">
                {(
                  [
                    ['side-by-side', 'Side by Side'],
                    ['desktop', 'Desktop'],
                    ['mobile', 'Mobile'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewport(mode)}
                    className={`h-7 px-2.5 rounded font-label text-[12px] transition-colors ${
                      viewport === mode
                        ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-sm'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {/* Output Tab Switcher */}
            <div className="inline-flex rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container p-0.5">
              {(
                [
                  ['preview', 'Preview'],
                  ['text', 'Plain Text'],
                  ['html', 'HTML'],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setContentTab(tab)}
                  className={`h-7 px-2.5 rounded font-label text-[12px] transition-colors ${
                    contentTab === tab
                      ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-sm'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Envelope Metadata & Live Sample Props */}
        <section className="grid grid-cols-1 xl:grid-cols-[1fr_auto] gap-4 p-4 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
            <div className="min-w-0">
              <span className="block font-mono text-[10px] uppercase tracking-wider text-light-outline dark:text-dark-outline mb-1">
                Subject Line
              </span>
              <p className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                {previewEmail?.subject ?? 'Rendering...'}
              </p>
            </div>
            <div className="min-w-0">
              <span className="block font-mono text-[10px] uppercase tracking-wider text-light-outline dark:text-dark-outline mb-1">
                Inbox Preheader
              </span>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {previewEmail?.preview ?? 'Rendering...'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 xl:w-[540px]">
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-light-outline dark:text-dark-outline">
                Recipient Name
              </span>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Optional name"
                className="h-8 px-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-burgundy"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-light-outline dark:text-dark-outline">
                Account Email
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-[13px] font-mono text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-burgundy"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-light-outline dark:text-dark-outline">
                Expires In
              </span>
              <input
                type="text"
                value={expiresInText}
                onChange={(e) =>
                  setExpiryMap((prev) => ({ ...prev, [selectedId]: e.target.value }))
                }
                placeholder="Optional (omit unverified)"
                className="h-8 px-2.5 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-1 focus:ring-burgundy"
              />
            </label>
          </div>
        </section>

        {/* Preview Stage */}
        {renderError ? (
          <div className="p-4 rounded-lg border border-light-error/30 bg-light-error-container text-light-on-error-container font-body text-body-md">
            Failed to render template: {renderError}
          </div>
        ) : !previewEmail ? (
          <div className="p-12 text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Rendering {activeMeta.label}...
          </div>
        ) : contentTab === 'preview' ? (
          <section
            className={
              viewport === 'side-by-side'
                ? 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_410px] gap-6 items-start'
                : 'max-w-[780px] mx-auto w-full'
            }
          >
            {(viewport === 'side-by-side' || viewport === 'desktop') && (
              <EmailFrame
                label="Desktop Preview"
                badge="680px"
                title={previewEmail.subject}
                html={previewEmail.html}
                width={680}
                height={860}
              />
            )}
            {(viewport === 'side-by-side' || viewport === 'mobile') && (
              <EmailFrame
                label="Mobile Preview"
                badge="390px"
                title={previewEmail.subject}
                html={previewEmail.html}
                width={390}
                height={960}
              />
            )}
          </section>
        ) : contentTab === 'text' ? (
          <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface overflow-hidden">
            <div className="px-4 py-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Plain-Text Multipart Fallback
              </span>
              <span className="font-mono text-[11px] text-light-outline dark:text-dark-outline">
                {exportEmail?.text.length ?? 0} chars
              </span>
            </div>
            <pre className="p-5 overflow-x-auto font-mono text-[12px] leading-relaxed text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap break-words">
              {exportEmail?.text}
            </pre>
          </section>
        ) : (
          <section className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface overflow-hidden">
            <div className="px-4 py-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Compiled Production HTML (with live HTTPS logo URL)
              </span>
              <span className="font-mono text-[11px] text-light-outline dark:text-dark-outline">
                {exportEmail?.html.length ?? 0} bytes
              </span>
            </div>
            <pre className="p-5 max-h-[700px] overflow-auto font-mono text-[11.5px] leading-relaxed text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap break-all">
              {exportEmail?.html}
            </pre>
          </section>
        )}
      </main>
    </div>
  );
}
