import { Button, Hr, Link, Section, Text } from '@react-email/components';
import React from 'react';
import { EMAIL_COLORS, EMAIL_FONTS } from './theme';

export function AccountEmailStrip({
  label = 'Account email',
  email,
}: {
  label?: string;
  email: string;
}) {
  return (
    <Section style={styles.accountStrip}>
      <Text style={styles.accountLabel}>{label}</Text>
      <Text style={styles.accountEmail}>{email}</Text>
    </Section>
  );
}

export function EmailActionButton({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <table
      role="presentation"
      className="email-cta-table"
      cellPadding="0"
      cellSpacing="0"
      border={0}
      style={styles.buttonTable}
    >
      <tbody>
        <tr>
          <td className="email-cta-cell" align="center" style={styles.buttonCell}>
            <Button href={href} className="email-cta" style={styles.button}>
              {label}
            </Button>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export function SecurityNoticeBox({
  title,
  body,
  tip,
  emphasize = false,
}: {
  title: string;
  body: string;
  tip?: string;
  emphasize?: boolean;
}) {
  return (
    <table
      role="presentation"
      width="100%"
      cellPadding="0"
      cellSpacing="0"
      border={0}
      style={styles.securityTable}
    >
      <tbody>
        <tr>
          <td
            style={{
              ...styles.securityCell,
              ...(emphasize ? styles.securityCellEmphasized : null),
            }}
          >
            <Text style={styles.securityTitle}>{title}</Text>
            <Text style={styles.securityBody}>{body}</Text>
            {tip ? <Text style={styles.securityTip}>{tip}</Text> : null}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export function FallbackLinkSection({ url }: { url: string }) {
  return (
    <Section style={styles.fallbackSection}>
      <Hr style={styles.divider} />
      <Text style={styles.fallbackLabel}>
        If the button above doesn&apos;t work, copy and paste this link into your browser:
      </Text>
      <Section style={styles.fallbackBox}>
        <Link href={url} style={styles.fallbackLink}>
          {url}
        </Link>
      </Section>
    </Section>
  );
}

const styles: Record<string, React.CSSProperties> = {
  accountStrip: {
    margin: '0 0 24px 0',
    padding: '13px 16px',
    backgroundColor: EMAIL_COLORS.surfaceSubtle,
    border: `1px solid ${EMAIL_COLORS.borderLight}`,
    borderRadius: '8px',
  },
  accountLabel: {
    margin: '0 0 3px 0',
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '11px',
    lineHeight: '14px',
    fontWeight: 600,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: EMAIL_COLORS.subtle,
  },
  accountEmail: {
    margin: 0,
    fontFamily: EMAIL_FONTS.mono,
    fontSize: '13px',
    lineHeight: '19px',
    fontWeight: 500,
    color: EMAIL_COLORS.ink,
    wordBreak: 'break-all',
    overflowWrap: 'anywhere',
  },
  buttonTable: {
    margin: '0 0 14px 0',
    borderCollapse: 'separate',
  },
  buttonCell: {
    borderRadius: '8px',
    backgroundColor: EMAIL_COLORS.burgundy,
  },
  button: {
    display: 'inline-block',
    backgroundColor: EMAIL_COLORS.burgundy,
    color: EMAIL_COLORS.white,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '14px',
    lineHeight: '20px',
    fontWeight: 600,
    letterSpacing: '-0.005em',
    textDecoration: 'none',
    padding: '13px 26px',
    borderRadius: '8px',
    border: `1px solid ${EMAIL_COLORS.burgundy}`,
    msoPaddingAlt: '0px',
  },
  securityTable: {
    margin: '26px 0 0 0',
    width: '100%',
    borderCollapse: 'collapse',
  },
  securityCell: {
    padding: '15px 16px',
    backgroundColor: EMAIL_COLORS.surfaceSubtle,
    border: `1px solid ${EMAIL_COLORS.borderLight}`,
    borderLeft: `3px solid ${EMAIL_COLORS.border}`,
  },
  securityCellEmphasized: {
    backgroundColor: EMAIL_COLORS.burgundyTint,
    border: `1px solid ${EMAIL_COLORS.burgundyBorder}`,
    borderLeft: `3px solid ${EMAIL_COLORS.burgundy}`,
  },
  securityTitle: {
    margin: '0 0 5px 0',
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '13px',
    lineHeight: '18px',
    fontWeight: 600,
    color: EMAIL_COLORS.ink,
  },
  securityBody: {
    margin: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '13px',
    lineHeight: '19px',
    fontWeight: 400,
    color: EMAIL_COLORS.body,
  },
  securityTip: {
    margin: '8px 0 0 0',
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '12px',
    lineHeight: '18px',
    fontWeight: 500,
    color: EMAIL_COLORS.muted,
  },
  fallbackSection: {
    margin: '24px 0 0 0',
  },
  divider: {
    margin: '0 0 20px 0',
    border: 'none',
    borderTop: `1px solid ${EMAIL_COLORS.borderLight}`,
    width: '100%',
  },
  fallbackLabel: {
    margin: '0 0 8px 0',
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '12px',
    lineHeight: '18px',
    color: EMAIL_COLORS.subtle,
  },
  fallbackBox: {
    margin: 0,
    padding: '11px 13px',
    backgroundColor: EMAIL_COLORS.surfaceCode,
    border: `1px solid ${EMAIL_COLORS.borderLight}`,
    borderRadius: '6px',
  },
  fallbackLink: {
    fontFamily: EMAIL_FONTS.mono,
    fontSize: '11px',
    lineHeight: '17px',
    color: EMAIL_COLORS.burgundy,
    textDecoration: 'underline',
    wordBreak: 'break-all',
    overflowWrap: 'anywhere',
  },
};
