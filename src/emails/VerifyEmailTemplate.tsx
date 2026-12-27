import { Text } from '@react-email/components';
import React from 'react';
import { EmailLayout } from './EmailLayout';
import {
  AccountEmailStrip,
  EmailActionButton,
  FallbackLinkSection,
  SecurityNoticeBox,
} from './EmailPrimitives';
import { EMAIL_BRAND, EMAIL_COLORS, EMAIL_FONTS } from './theme';

export interface VerifyEmailTemplateProps {
  recipientName?: string;
  email: string;
  verificationUrl: string;
  expiresInText?: string;
  siteUrl?: string;
  logoUrl?: string;
}

export const VERIFY_EMAIL_SUBJECT = 'Verify your email address — VIT-AP Campus Events';
export const VERIFY_EMAIL_PREVIEW =
  'Confirm your email address to activate your VIT-AP Campus Events account.';

export function VerifyEmailTemplate({
  recipientName,
  email,
  verificationUrl,
  expiresInText,
  siteUrl = EMAIL_BRAND.siteUrl,
  logoUrl = EMAIL_BRAND.logoUrl,
}: VerifyEmailTemplateProps) {
  const safeName = recipientName?.trim();
  const safeExpiry = expiresInText?.trim();
  const greeting = safeName ? `Hi ${safeName},` : 'Hello,';

  return (
    <EmailLayout
      previewText={VERIFY_EMAIL_PREVIEW}
      eyebrow="Account Verification"
      heading="Verify your email address"
      siteUrl={siteUrl}
      logoUrl={logoUrl}
    >
      <Text style={styles.paragraph}>{greeting}</Text>

      <Text style={styles.paragraph}>
        Welcome to {EMAIL_BRAND.name}. Please confirm that this email address belongs to you so we
        can activate your account for saving events, viewing club recruitment updates, and tracking
        On Duty (OD) details.
      </Text>

      <AccountEmailStrip label="Email to verify" email={email} />

      <EmailActionButton href={verificationUrl} label="Verify Email Address" />

      <Text style={styles.expiryNote}>
        {safeExpiry ? (
          <>
            This verification link expires in <strong style={styles.strong}>{safeExpiry}</strong>{' '}
            and can only be used once.
          </>
        ) : (
          'This verification link is valid for a limited time and can only be used once. If it expires, request a new link from your account page.'
        )}
      </Text>

      <SecurityNoticeBox
        title="Didn't create this account?"
        body="If you did not register for VIT-AP Campus Events, you can safely ignore this email. Your address will not be activated without completing verification."
        tip="For your security, do not forward this verification link to anyone."
      />

      <FallbackLinkSection url={verificationUrl} />
    </EmailLayout>
  );
}

VerifyEmailTemplate.PreviewProps = {
  recipientName: 'Aarav Sharma',
  email: 'aarav.sharma@example.com',
  verificationUrl:
    'https://vitap-campus-events.vercel.app/auth/action?mode=verifyEmail&oobCode=AbCdEfGhIjKlMnOpQrStUvWxYz1234567890&lang=en',
  siteUrl: EMAIL_BRAND.siteUrl,
  logoUrl: EMAIL_BRAND.logoUrl,
} satisfies VerifyEmailTemplateProps;

const styles: Record<string, React.CSSProperties> = {
  paragraph: {
    margin: '0 0 16px 0',
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '15px',
    lineHeight: '24px',
    fontWeight: 400,
    color: EMAIL_COLORS.body,
  },
  expiryNote: {
    margin: '0 0 4px 0',
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '13px',
    lineHeight: '19px',
    color: EMAIL_COLORS.subtle,
  },
  strong: {
    fontWeight: 600,
    color: EMAIL_COLORS.muted,
  },
};

export default VerifyEmailTemplate;
