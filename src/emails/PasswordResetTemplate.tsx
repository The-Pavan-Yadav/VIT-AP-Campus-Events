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

export interface PasswordResetTemplateProps {
  recipientName?: string;
  email: string;
  resetUrl: string;
  expiresInText?: string;
  siteUrl?: string;
  logoUrl?: string;
}

export const PASSWORD_RESET_SUBJECT = 'Reset your password — VIT-AP Campus Events';
export const PASSWORD_RESET_PREVIEW =
  'Use this secure link to set a new password for your VIT-AP Campus Events account.';

export function PasswordResetTemplate({
  recipientName,
  email,
  resetUrl,
  expiresInText,
  siteUrl = EMAIL_BRAND.siteUrl,
  logoUrl = EMAIL_BRAND.logoUrl,
}: PasswordResetTemplateProps) {
  const safeName = recipientName?.trim();
  const safeExpiry = expiresInText?.trim();
  const greeting = safeName ? `Hi ${safeName},` : 'Hello,';

  return (
    <EmailLayout
      previewText={PASSWORD_RESET_PREVIEW}
      eyebrow="Password Reset"
      heading="Reset your password"
      siteUrl={siteUrl}
      logoUrl={logoUrl}
    >
      <Text style={styles.paragraph}>{greeting}</Text>

      <Text style={styles.paragraph}>
        We received a request to reset the password for your {EMAIL_BRAND.name} account. Select the
        button below to choose a new password.
      </Text>

      <AccountEmailStrip label="Account email" email={email} />

      <EmailActionButton href={resetUrl} label="Reset Password" />

      <Text style={styles.expiryNote}>
        {safeExpiry ? (
          <>
            For your protection, this link expires in{' '}
            <strong style={styles.strong}>{safeExpiry}</strong> and can only be used once.
          </>
        ) : (
          'For your protection, this link is valid for a limited time and can only be used once. If it expires, request a new password reset link.'
        )}
      </Text>

      <SecurityNoticeBox
        emphasize
        title="Didn't request a password reset?"
        body="You can safely ignore this email — your current password will remain unchanged and no changes have been made to your account."
        tip="Never share this link. VIT-AP Campus Events staff will never ask for your password or reset link."
      />

      <FallbackLinkSection url={resetUrl} />
    </EmailLayout>
  );
}

PasswordResetTemplate.PreviewProps = {
  recipientName: 'Aarav Sharma',
  email: 'aarav.sharma@example.com',
  resetUrl:
    'https://vitap-campus-events.vercel.app/auth/action?mode=resetPassword&oobCode=ZyXwVuTsRqPoNmLkJiHgFeDcBa0987654321&lang=en',
  siteUrl: EMAIL_BRAND.siteUrl,
  logoUrl: EMAIL_BRAND.logoUrl,
} satisfies PasswordResetTemplateProps;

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

export default PasswordResetTemplate;
