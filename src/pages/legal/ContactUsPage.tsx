import React, { useEffect, useState } from 'react';
import { PublicLayout } from '../../components/layouts/PublicLayout';
import { useAppState } from '../../context/AppStateContext';
import { useStudentAuth } from '../../context/StudentAuthContext';

export function ContactUsPage() {
  const { sendContactMessage } = useAppState();
  const { studentProfile } = useStudentAuth();
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [category, setCategory] = useState('Club Onboarding');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!senderName && studentProfile?.name) setSenderName(studentProfile.name);
    if (!senderEmail && studentProfile?.email) setSenderEmail(studentProfile.email);
  }, [studentProfile, senderName, senderEmail]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (senderName.trim().length < 2) {
      setErrorMsg('Please enter your name or club (at least 2 characters).');
      return;
    }
    if (subject.trim().length < 2) {
      setErrorMsg('Subject must be at least 2 characters.');
      return;
    }
    if (message.trim().length < 10) {
      setErrorMsg('Message must be at least 10 characters.');
      return;
    }
    setSending(true);
    try {
      await sendContactMessage({
        senderName: senderName.trim(),
        senderEmail: senderEmail.trim(),
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSent(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to send message right now. Please try again.',
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-3 md:px-gutter-lg py-4 md:py-gutter-xl flex flex-col gap-3.5 md:gap-gutter-lg">
        <div className="flex flex-col gap-0.5 md:gap-1 pb-3 md:pb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
          <span className="font-mono text-[10px] md:text-mono-sm uppercase tracking-wider text-light-primary dark:text-dark-primary">
            Student &amp; Club Support
          </span>
          <h1 className="font-headline text-[20px] leading-7 md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Contact Us
          </h1>
          <p className="font-body text-[13px] md:text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Reach out for club onboarding, partnership inquiries, or platform feedback.
          </p>
        </div>

        {sent ? (
          <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-xl flex flex-col items-start gap-gutter-md">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-light-success-container dark:bg-dark-success-container text-light-on-success-container dark:text-dark-on-success-container font-label text-label-md">
              <span className="material-symbols-outlined text-[16px]">mark_email_read</span>
              Message Delivered
            </span>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Your message is now available in the Admin Contact Messages inbox.
            </p>
            <button
              type="button"
              onClick={() => {
                setSent(false);
                setSubject('');
                setMessage('');
              }}
              className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            >
              Send Another Message
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-lg md:rounded-md p-3.5 sm:p-5 md:p-gutter-lg flex flex-col gap-3 md:gap-gutter-md"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Your Name / Club *</span>
                <input
                  required
                  type="text"
                  autoComplete="name"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Email Address *</span>
                <input
                  required
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Topic</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md"
                >
                  <option>Club Onboarding</option>
                  <option>Faculty Inquiry</option>
                  <option>Feedback</option>
                  <option>General Support</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md">Subject *</span>
                <input
                  required
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="min-h-[44px] md:min-h-0 scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md"
                />
              </label>
            </div>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md">Message *</span>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="scroll-mt-20 rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-[16px] md:text-body-md"
              />
            </label>

            {errorMsg && (
              <p className="font-body text-body-sm text-light-error dark:text-dark-error" role="alert">
                {errorMsg}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={sending}
                className="px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg disabled:opacity-50"
              >
                {sending ? 'Sending...' : 'Send Message'}
              </button>
            </div>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}
