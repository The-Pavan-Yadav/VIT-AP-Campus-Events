import {
  Body,
  Column,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components';
import React from 'react';
import { EMAIL_BRAND, EMAIL_COLORS, EMAIL_FONTS, normalizeBaseUrl } from './theme';

export interface EmailLayoutProps {
  previewText: string;
  eyebrow: string;
  heading: string;
  siteUrl?: string;
  logoUrl?: string;
  children: React.ReactNode;
}

const responsiveStyles = `
  :root {
    color-scheme: light only;
    supported-color-schemes: light;
  }

  body,
  table,
  td,
  a {
    -webkit-text-size-adjust: 100%;
    -ms-text-size-adjust: 100%;
  }

  table,
  td {
    mso-table-lspace: 0pt;
    mso-table-rspace: 0pt;
  }

  img {
    -ms-interpolation-mode: bicubic;
    border: 0;
    outline: none;
    text-decoration: none;
  }

  a[x-apple-data-detectors] {
    color: inherit !important;
    text-decoration: none !important;
    font-size: inherit !important;
    font-family: inherit !important;
    font-weight: inherit !important;
    line-height: inherit !important;
  }

  .email-cta:hover {
    background-color: ${EMAIL_COLORS.burgundyHover} !important;
  }

  @media only screen and (max-width: 600px) {
    .email-outer-pad {
      padding: 20px 12px 28px 12px !important;
    }

    .email-card-body {
      padding: 28px 22px 26px 22px !important;
    }

    .email-header-pad {
      padding: 22px 22px 18px 22px !important;
    }

    .email-heading {
      font-size: 22px !important;
      line-height: 29px !important;
    }

    .email-cta-table {
      width: 100% !important;
    }

    .email-cta-cell {
      width: 100% !important;
    }

    .email-cta {
      display: block !important;
      width: 100% !important;
      box-sizing: border-box !important;
      text-align: center !important;
      padding: 14px 20px !important;
    }

    .email-footer-pad {
      padding: 20px 12px 0 12px !important;
    }

    .email-footer-link {
      display: inline-block !important;
      padding: 2px 4px !important;
    }
  }
`;

export function EmailLayout({
  previewText,
  eyebrow,
  heading,
  siteUrl,
  logoUrl,
  children,
}: EmailLayoutProps) {
  const baseUrl = normalizeBaseUrl(siteUrl);
  const resolvedLogoUrl = logoUrl || `${baseUrl}/assets/brand-logo-v2.jpg`;
  const privacyUrl = `${baseUrl}/privacy-policy`;
  const termsUrl = `${baseUrl}/terms-and-conditions`;
  const contactUrl = `${baseUrl}/contact-us`;

  return (
    <Html lang="en" dir="ltr">
      <Head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="x-apple-disable-message-reformatting" />
        <meta name="color-scheme" content="light only" />
        <meta name="supported-color-schemes" content="light" />
        <title>{`${heading} · ${EMAIL_BRAND.name}`}</title>
        <style>{responsiveStyles}</style>
      </Head>

      <Preview>{previewText}</Preview>

      <Body style={styles.body}>
        <Section className="email-outer-pad" style={styles.outerSection}>
          <Container style={styles.container}>
            {/* Primary Card */}
            <Section style={styles.card}>
              {/* Header Lockup */}
              <Section className="email-header-pad" style={styles.headerSection}>
                <Row>
                  <Column style={styles.logoColumn}>
                    <Link href={baseUrl} style={styles.logoLink}>
                      <Img
                        src={resolvedLogoUrl}
                        width="48"
                        height="48"
                        alt={EMAIL_BRAND.name}
                        style={styles.logoImg}
                      />
                    </Link>
                  </Column>
                  <Column style={styles.brandTextColumn}>
                    <Link href={baseUrl} style={styles.brandTitleLink}>
                      <Text style={styles.brandTitle}>{EMAIL_BRAND.name}</Text>
                    </Link>
                    <Text style={styles.brandSubtitle}>{EMAIL_BRAND.location}</Text>
                  </Column>
                </Row>
              </Section>

              <Hr style={styles.headerRule} />

              {/* Body Content */}
              <Section className="email-card-body" style={styles.cardBody}>
                <Text style={styles.eyebrow}>{eyebrow}</Text>
                <Text className="email-heading" style={styles.heading}>
                  {heading}
                </Text>

                {children}
              </Section>
            </Section>

            {/* Minimal Professional Footer */}
            <Section className="email-footer-pad" style={styles.footerSection}>
              <Text style={styles.footerBrandLine}>
                {EMAIL_BRAND.name} &nbsp;&middot;&nbsp; Official Campus Portal
              </Text>
              <Text style={styles.footerLinks}>
                <Link href={baseUrl} className="email-footer-link" style={styles.footerLink}>
                  Visit Portal
                </Link>
                <span style={styles.footerDot}>&nbsp;&middot;&nbsp;</span>
                <Link href={privacyUrl} className="email-footer-link" style={styles.footerLink}>
                  Privacy Policy
                </Link>
                <span style={styles.footerDot}>&nbsp;&middot;&nbsp;</span>
                <Link href={termsUrl} className="email-footer-link" style={styles.footerLink}>
                  Terms
                </Link>
                <span style={styles.footerDot}>&nbsp;&middot;&nbsp;</span>
                <Link href={contactUrl} className="email-footer-link" style={styles.footerLink}>
                  Contact
                </Link>
              </Text>
              <Text style={styles.footerNotice}>
                This is an automated security notification regarding your account. Please do not
                reply directly to this message.
              </Text>
              <Text style={styles.footerCopyright}>
                &copy; {EMAIL_BRAND.year} {EMAIL_BRAND.name}. All rights reserved.
              </Text>
            </Section>
          </Container>
        </Section>
      </Body>
    </Html>
  );
}

const styles: Record<string, React.CSSProperties> = {
  body: {
    margin: 0,
    padding: 0,
    backgroundColor: EMAIL_COLORS.canvas,
    fontFamily: EMAIL_FONTS.sans,
    color: EMAIL_COLORS.ink,
    WebkitFontSmoothing: 'antialiased',
  },
  outerSection: {
    backgroundColor: EMAIL_COLORS.canvas,
    padding: '40px 20px 44px 20px',
    width: '100%',
  },
  container: {
    margin: '0 auto',
    maxWidth: '560px',
    width: '100%',
  },
  card: {
    backgroundColor: EMAIL_COLORS.surface,
    border: `1px solid ${EMAIL_COLORS.border}`,
    borderTop: `3px solid ${EMAIL_COLORS.burgundy}`,
    borderRadius: '10px',
    borderCollapse: 'separate',
    overflow: 'hidden',
    width: '100%',
    boxShadow: '0 1px 2px rgba(24, 24, 27, 0.04)',
  },
  headerSection: {
    padding: '24px 36px 20px 36px',
  },
  logoColumn: {
    width: '62px',
    verticalAlign: 'middle',
    paddingRight: '14px',
  },
  logoLink: {
    color: EMAIL_COLORS.ink,
    textDecoration: 'none',
    display: 'inline-block',
  },
  logoImg: {
    display: 'block',
    width: '48px',
    height: '48px',
    boxSizing: 'border-box',
    borderRadius: '9px',
    backgroundColor: EMAIL_COLORS.logoBg,
    border: `1px solid ${EMAIL_COLORS.borderLight}`,
    objectFit: 'contain',
  },
  brandTextColumn: {
    verticalAlign: 'middle',
  },
  brandTitleLink: {
    color: EMAIL_COLORS.ink,
    textDecoration: 'none',
  },
  brandTitle: {
    margin: 0,
    padding: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '15px',
    lineHeight: '20px',
    fontWeight: 600,
    letterSpacing: '-0.015em',
    color: EMAIL_COLORS.ink,
  },
  brandSubtitle: {
    margin: '2px 0 0 0',
    padding: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '12px',
    lineHeight: '16px',
    fontWeight: 400,
    color: EMAIL_COLORS.subtle,
  },
  headerRule: {
    margin: 0,
    border: 'none',
    borderTop: `1px solid ${EMAIL_COLORS.borderLight}`,
    width: '100%',
  },
  cardBody: {
    padding: '34px 36px 32px 36px',
  },
  eyebrow: {
    margin: '0 0 10px 0',
    padding: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '11px',
    lineHeight: '14px',
    fontWeight: 600,
    letterSpacing: '0.09em',
    textTransform: 'uppercase',
    color: EMAIL_COLORS.burgundy,
  },
  heading: {
    margin: '0 0 18px 0',
    padding: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '24px',
    lineHeight: '31px',
    fontWeight: 600,
    letterSpacing: '-0.02em',
    color: EMAIL_COLORS.ink,
  },
  footerSection: {
    padding: '24px 16px 0 16px',
    textAlign: 'center',
  },
  footerBrandLine: {
    margin: '0 0 8px 0',
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '12px',
    lineHeight: '18px',
    fontWeight: 500,
    color: EMAIL_COLORS.muted,
  },
  footerLinks: {
    margin: '0 0 12px 0',
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '12px',
    lineHeight: '18px',
    color: EMAIL_COLORS.subtle,
  },
  footerLink: {
    color: EMAIL_COLORS.muted,
    textDecoration: 'underline',
    textDecorationColor: EMAIL_COLORS.border,
  },
  footerDot: {
    color: EMAIL_COLORS.border,
  },
  footerNotice: {
    margin: '0 auto 8px auto',
    maxWidth: '420px',
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '11px',
    lineHeight: '17px',
    color: EMAIL_COLORS.subtle,
  },
  footerCopyright: {
    margin: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: '11px',
    lineHeight: '16px',
    color: EMAIL_COLORS.subtle,
  },
};
