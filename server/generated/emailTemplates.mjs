// Generated from src/emails/index.ts by scripts/build-email-templates.mjs. Do not edit manually.

// src/emails/index.ts
import { render } from "@react-email/render";
import React from "react";

// src/emails/PasswordResetTemplate.tsx
import { Text as Text3 } from "@react-email/components";

// src/emails/EmailLayout.tsx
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
  Text
} from "@react-email/components";

// src/emails/theme.ts
var EMAIL_BRAND = {
  name: "VIT-AP Campus Events",
  shortName: "VIT-AP",
  subtitle: "Campus Events",
  location: "Amaravati, Andhra Pradesh",
  /**
   * Verified live deployment URL (HTTP 200 for /assets/brand-logo-v2.jpg).
   * Override via the `siteUrl` / `logoUrl` template props if a custom domain is attached later.
   */
  siteUrl: "https://vitap-campus-events.vercel.app",
  logoUrl: "https://vitap-campus-events.vercel.app/assets/brand-logo-v2.jpg",
  supportUrl: "https://vitap-campus-events.vercel.app/contact-us",
  privacyUrl: "https://vitap-campus-events.vercel.app/privacy-policy",
  termsUrl: "https://vitap-campus-events.vercel.app/terms-and-conditions",
  year: 2026
};
var EMAIL_COLORS = {
  // Primary brand burgundy
  burgundy: "#7C1D2E",
  burgundyHover: "#651624",
  burgundyTint: "#FDF2F4",
  burgundyBorder: "#F1D4DA",
  // Surfaces & warm paper neutrals
  canvas: "#FAF9F6",
  surface: "#FFFFFF",
  surfaceSubtle: "#F6F4EF",
  surfaceCode: "#F3F1EC",
  logoBg: "#F8F7F4",
  // Hairline borders
  border: "#E5E2DA",
  borderLight: "#ECE9E2",
  // Ink hierarchy
  ink: "#18181B",
  body: "#3F3F46",
  muted: "#52525B",
  subtle: "#71717A",
  white: "#FFFFFF"
};
var EMAIL_FONTS = {
  sans: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace"
};
function normalizeBaseUrl(rawUrl) {
  const candidate = (rawUrl || EMAIL_BRAND.siteUrl).trim();
  return candidate.replace(/\/+$/, "");
}

// src/emails/EmailLayout.tsx
import { jsx, jsxs } from "react/jsx-runtime";
var responsiveStyles = `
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
function EmailLayout({
  previewText,
  eyebrow,
  heading,
  siteUrl,
  logoUrl,
  children
}) {
  const baseUrl = normalizeBaseUrl(siteUrl);
  const resolvedLogoUrl = logoUrl || `${baseUrl}/assets/brand-logo-v2.jpg`;
  const privacyUrl = `${baseUrl}/privacy-policy`;
  const termsUrl = `${baseUrl}/terms-and-conditions`;
  const contactUrl = `${baseUrl}/contact-us`;
  return /* @__PURE__ */ jsxs(Html, { lang: "en", dir: "ltr", children: [
    /* @__PURE__ */ jsxs(Head, { children: [
      /* @__PURE__ */ jsx("meta", { charSet: "UTF-8" }),
      /* @__PURE__ */ jsx("meta", { name: "viewport", content: "width=device-width, initial-scale=1.0" }),
      /* @__PURE__ */ jsx("meta", { name: "x-apple-disable-message-reformatting" }),
      /* @__PURE__ */ jsx("meta", { name: "color-scheme", content: "light only" }),
      /* @__PURE__ */ jsx("meta", { name: "supported-color-schemes", content: "light" }),
      /* @__PURE__ */ jsx("title", { children: `${heading} \xB7 ${EMAIL_BRAND.name}` }),
      /* @__PURE__ */ jsx("style", { children: responsiveStyles })
    ] }),
    /* @__PURE__ */ jsx(Preview, { children: previewText }),
    /* @__PURE__ */ jsx(Body, { style: styles.body, children: /* @__PURE__ */ jsx(Section, { className: "email-outer-pad", style: styles.outerSection, children: /* @__PURE__ */ jsxs(Container, { style: styles.container, children: [
      /* @__PURE__ */ jsxs(Section, { style: styles.card, children: [
        /* @__PURE__ */ jsx(Section, { className: "email-header-pad", style: styles.headerSection, children: /* @__PURE__ */ jsxs(Row, { children: [
          /* @__PURE__ */ jsx(Column, { style: styles.logoColumn, children: /* @__PURE__ */ jsx(Link, { href: baseUrl, style: styles.logoLink, children: /* @__PURE__ */ jsx(
            Img,
            {
              src: resolvedLogoUrl,
              width: "48",
              height: "48",
              alt: EMAIL_BRAND.name,
              style: styles.logoImg
            }
          ) }) }),
          /* @__PURE__ */ jsxs(Column, { style: styles.brandTextColumn, children: [
            /* @__PURE__ */ jsx(Link, { href: baseUrl, style: styles.brandTitleLink, children: /* @__PURE__ */ jsx(Text, { style: styles.brandTitle, children: EMAIL_BRAND.name }) }),
            /* @__PURE__ */ jsx(Text, { style: styles.brandSubtitle, children: EMAIL_BRAND.location })
          ] })
        ] }) }),
        /* @__PURE__ */ jsx(Hr, { style: styles.headerRule }),
        /* @__PURE__ */ jsxs(Section, { className: "email-card-body", style: styles.cardBody, children: [
          /* @__PURE__ */ jsx(Text, { style: styles.eyebrow, children: eyebrow }),
          /* @__PURE__ */ jsx(Text, { className: "email-heading", style: styles.heading, children: heading }),
          children
        ] })
      ] }),
      /* @__PURE__ */ jsxs(Section, { className: "email-footer-pad", style: styles.footerSection, children: [
        /* @__PURE__ */ jsxs(Text, { style: styles.footerBrandLine, children: [
          EMAIL_BRAND.name,
          " \xA0\xB7\xA0 Official Campus Portal"
        ] }),
        /* @__PURE__ */ jsxs(Text, { style: styles.footerLinks, children: [
          /* @__PURE__ */ jsx(Link, { href: baseUrl, className: "email-footer-link", style: styles.footerLink, children: "Visit Portal" }),
          /* @__PURE__ */ jsx("span", { style: styles.footerDot, children: "\xA0\xB7\xA0" }),
          /* @__PURE__ */ jsx(Link, { href: privacyUrl, className: "email-footer-link", style: styles.footerLink, children: "Privacy Policy" }),
          /* @__PURE__ */ jsx("span", { style: styles.footerDot, children: "\xA0\xB7\xA0" }),
          /* @__PURE__ */ jsx(Link, { href: termsUrl, className: "email-footer-link", style: styles.footerLink, children: "Terms" }),
          /* @__PURE__ */ jsx("span", { style: styles.footerDot, children: "\xA0\xB7\xA0" }),
          /* @__PURE__ */ jsx(Link, { href: contactUrl, className: "email-footer-link", style: styles.footerLink, children: "Contact" })
        ] }),
        /* @__PURE__ */ jsx(Text, { style: styles.footerNotice, children: "This is an automated security notification regarding your account. Please do not reply directly to this message." }),
        /* @__PURE__ */ jsxs(Text, { style: styles.footerCopyright, children: [
          "\xA9 ",
          EMAIL_BRAND.year,
          " ",
          EMAIL_BRAND.name,
          ". All rights reserved."
        ] })
      ] })
    ] }) }) })
  ] });
}
var styles = {
  body: {
    margin: 0,
    padding: 0,
    backgroundColor: EMAIL_COLORS.canvas,
    fontFamily: EMAIL_FONTS.sans,
    color: EMAIL_COLORS.ink,
    WebkitFontSmoothing: "antialiased"
  },
  outerSection: {
    backgroundColor: EMAIL_COLORS.canvas,
    padding: "40px 20px 44px 20px",
    width: "100%"
  },
  container: {
    margin: "0 auto",
    maxWidth: "560px",
    width: "100%"
  },
  card: {
    backgroundColor: EMAIL_COLORS.surface,
    border: `1px solid ${EMAIL_COLORS.border}`,
    borderTop: `3px solid ${EMAIL_COLORS.burgundy}`,
    borderRadius: "10px",
    borderCollapse: "separate",
    overflow: "hidden",
    width: "100%",
    boxShadow: "0 1px 2px rgba(24, 24, 27, 0.04)"
  },
  headerSection: {
    padding: "24px 36px 20px 36px"
  },
  logoColumn: {
    width: "62px",
    verticalAlign: "middle",
    paddingRight: "14px"
  },
  logoLink: {
    color: EMAIL_COLORS.ink,
    textDecoration: "none",
    display: "inline-block"
  },
  logoImg: {
    display: "block",
    width: "48px",
    height: "48px",
    boxSizing: "border-box",
    borderRadius: "9px",
    backgroundColor: EMAIL_COLORS.logoBg,
    border: `1px solid ${EMAIL_COLORS.borderLight}`,
    objectFit: "contain"
  },
  brandTextColumn: {
    verticalAlign: "middle"
  },
  brandTitleLink: {
    color: EMAIL_COLORS.ink,
    textDecoration: "none"
  },
  brandTitle: {
    margin: 0,
    padding: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "15px",
    lineHeight: "20px",
    fontWeight: 600,
    letterSpacing: "-0.015em",
    color: EMAIL_COLORS.ink
  },
  brandSubtitle: {
    margin: "2px 0 0 0",
    padding: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "12px",
    lineHeight: "16px",
    fontWeight: 400,
    color: EMAIL_COLORS.subtle
  },
  headerRule: {
    margin: 0,
    border: "none",
    borderTop: `1px solid ${EMAIL_COLORS.borderLight}`,
    width: "100%"
  },
  cardBody: {
    padding: "34px 36px 32px 36px"
  },
  eyebrow: {
    margin: "0 0 10px 0",
    padding: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "11px",
    lineHeight: "14px",
    fontWeight: 600,
    letterSpacing: "0.09em",
    textTransform: "uppercase",
    color: EMAIL_COLORS.burgundy
  },
  heading: {
    margin: "0 0 18px 0",
    padding: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "24px",
    lineHeight: "31px",
    fontWeight: 600,
    letterSpacing: "-0.02em",
    color: EMAIL_COLORS.ink
  },
  footerSection: {
    padding: "24px 16px 0 16px",
    textAlign: "center"
  },
  footerBrandLine: {
    margin: "0 0 8px 0",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "12px",
    lineHeight: "18px",
    fontWeight: 500,
    color: EMAIL_COLORS.muted
  },
  footerLinks: {
    margin: "0 0 12px 0",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "12px",
    lineHeight: "18px",
    color: EMAIL_COLORS.subtle
  },
  footerLink: {
    color: EMAIL_COLORS.muted,
    textDecoration: "underline",
    textDecorationColor: EMAIL_COLORS.border
  },
  footerDot: {
    color: EMAIL_COLORS.border
  },
  footerNotice: {
    margin: "0 auto 8px auto",
    maxWidth: "420px",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "11px",
    lineHeight: "17px",
    color: EMAIL_COLORS.subtle
  },
  footerCopyright: {
    margin: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "11px",
    lineHeight: "16px",
    color: EMAIL_COLORS.subtle
  }
};

// src/emails/EmailPrimitives.tsx
import { Button, Hr as Hr2, Link as Link2, Section as Section2, Text as Text2 } from "@react-email/components";
import { jsx as jsx2, jsxs as jsxs2 } from "react/jsx-runtime";
function AccountEmailStrip({
  label = "Account email",
  email
}) {
  return /* @__PURE__ */ jsxs2(Section2, { style: styles2.accountStrip, children: [
    /* @__PURE__ */ jsx2(Text2, { style: styles2.accountLabel, children: label }),
    /* @__PURE__ */ jsx2(Text2, { style: styles2.accountEmail, children: email })
  ] });
}
function EmailActionButton({
  href,
  label
}) {
  return /* @__PURE__ */ jsx2(
    "table",
    {
      role: "presentation",
      className: "email-cta-table",
      cellPadding: "0",
      cellSpacing: "0",
      border: 0,
      style: styles2.buttonTable,
      children: /* @__PURE__ */ jsx2("tbody", { children: /* @__PURE__ */ jsx2("tr", { children: /* @__PURE__ */ jsx2("td", { className: "email-cta-cell", align: "center", style: styles2.buttonCell, children: /* @__PURE__ */ jsx2(Button, { href, className: "email-cta", style: styles2.button, children: label }) }) }) })
    }
  );
}
function SecurityNoticeBox({
  title,
  body,
  tip,
  emphasize = false
}) {
  return /* @__PURE__ */ jsx2(
    "table",
    {
      role: "presentation",
      width: "100%",
      cellPadding: "0",
      cellSpacing: "0",
      border: 0,
      style: styles2.securityTable,
      children: /* @__PURE__ */ jsx2("tbody", { children: /* @__PURE__ */ jsx2("tr", { children: /* @__PURE__ */ jsxs2(
        "td",
        {
          style: {
            ...styles2.securityCell,
            ...emphasize ? styles2.securityCellEmphasized : null
          },
          children: [
            /* @__PURE__ */ jsx2(Text2, { style: styles2.securityTitle, children: title }),
            /* @__PURE__ */ jsx2(Text2, { style: styles2.securityBody, children: body }),
            tip ? /* @__PURE__ */ jsx2(Text2, { style: styles2.securityTip, children: tip }) : null
          ]
        }
      ) }) })
    }
  );
}
function FallbackLinkSection({ url }) {
  return /* @__PURE__ */ jsxs2(Section2, { style: styles2.fallbackSection, children: [
    /* @__PURE__ */ jsx2(Hr2, { style: styles2.divider }),
    /* @__PURE__ */ jsx2(Text2, { style: styles2.fallbackLabel, children: "If the button above doesn't work, copy and paste this link into your browser:" }),
    /* @__PURE__ */ jsx2(Section2, { style: styles2.fallbackBox, children: /* @__PURE__ */ jsx2(Link2, { href: url, style: styles2.fallbackLink, children: url }) })
  ] });
}
var styles2 = {
  accountStrip: {
    margin: "0 0 24px 0",
    padding: "13px 16px",
    backgroundColor: EMAIL_COLORS.surfaceSubtle,
    border: `1px solid ${EMAIL_COLORS.borderLight}`,
    borderRadius: "8px"
  },
  accountLabel: {
    margin: "0 0 3px 0",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "11px",
    lineHeight: "14px",
    fontWeight: 600,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: EMAIL_COLORS.subtle
  },
  accountEmail: {
    margin: 0,
    fontFamily: EMAIL_FONTS.mono,
    fontSize: "13px",
    lineHeight: "19px",
    fontWeight: 500,
    color: EMAIL_COLORS.ink,
    wordBreak: "break-all",
    overflowWrap: "anywhere"
  },
  buttonTable: {
    margin: "0 0 14px 0",
    borderCollapse: "separate"
  },
  buttonCell: {
    borderRadius: "8px",
    backgroundColor: EMAIL_COLORS.burgundy
  },
  button: {
    display: "inline-block",
    backgroundColor: EMAIL_COLORS.burgundy,
    color: EMAIL_COLORS.white,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "14px",
    lineHeight: "20px",
    fontWeight: 600,
    letterSpacing: "-0.005em",
    textDecoration: "none",
    padding: "13px 26px",
    borderRadius: "8px",
    border: `1px solid ${EMAIL_COLORS.burgundy}`,
    msoPaddingAlt: "0px"
  },
  securityTable: {
    margin: "26px 0 0 0",
    width: "100%",
    borderCollapse: "collapse"
  },
  securityCell: {
    padding: "15px 16px",
    backgroundColor: EMAIL_COLORS.surfaceSubtle,
    border: `1px solid ${EMAIL_COLORS.borderLight}`,
    borderLeft: `3px solid ${EMAIL_COLORS.border}`
  },
  securityCellEmphasized: {
    backgroundColor: EMAIL_COLORS.burgundyTint,
    border: `1px solid ${EMAIL_COLORS.burgundyBorder}`,
    borderLeft: `3px solid ${EMAIL_COLORS.burgundy}`
  },
  securityTitle: {
    margin: "0 0 5px 0",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 600,
    color: EMAIL_COLORS.ink
  },
  securityBody: {
    margin: 0,
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "13px",
    lineHeight: "19px",
    fontWeight: 400,
    color: EMAIL_COLORS.body
  },
  securityTip: {
    margin: "8px 0 0 0",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "12px",
    lineHeight: "18px",
    fontWeight: 500,
    color: EMAIL_COLORS.muted
  },
  fallbackSection: {
    margin: "24px 0 0 0"
  },
  divider: {
    margin: "0 0 20px 0",
    border: "none",
    borderTop: `1px solid ${EMAIL_COLORS.borderLight}`,
    width: "100%"
  },
  fallbackLabel: {
    margin: "0 0 8px 0",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "12px",
    lineHeight: "18px",
    color: EMAIL_COLORS.subtle
  },
  fallbackBox: {
    margin: 0,
    padding: "11px 13px",
    backgroundColor: EMAIL_COLORS.surfaceCode,
    border: `1px solid ${EMAIL_COLORS.borderLight}`,
    borderRadius: "6px"
  },
  fallbackLink: {
    fontFamily: EMAIL_FONTS.mono,
    fontSize: "11px",
    lineHeight: "17px",
    color: EMAIL_COLORS.burgundy,
    textDecoration: "underline",
    wordBreak: "break-all",
    overflowWrap: "anywhere"
  }
};

// src/emails/PasswordResetTemplate.tsx
import { Fragment, jsx as jsx3, jsxs as jsxs3 } from "react/jsx-runtime";
var PASSWORD_RESET_SUBJECT = "Reset your password \u2014 VIT-AP Campus Events";
var PASSWORD_RESET_PREVIEW = "Use this secure link to set a new password for your VIT-AP Campus Events account.";
function PasswordResetTemplate({
  recipientName,
  email,
  resetUrl,
  expiresInText,
  siteUrl = EMAIL_BRAND.siteUrl,
  logoUrl = EMAIL_BRAND.logoUrl
}) {
  const safeName = recipientName?.trim();
  const safeExpiry = expiresInText?.trim();
  const greeting = safeName ? `Hi ${safeName},` : "Hello,";
  return /* @__PURE__ */ jsxs3(
    EmailLayout,
    {
      previewText: PASSWORD_RESET_PREVIEW,
      eyebrow: "Password Reset",
      heading: "Reset your password",
      siteUrl,
      logoUrl,
      children: [
        /* @__PURE__ */ jsx3(Text3, { style: styles3.paragraph, children: greeting }),
        /* @__PURE__ */ jsxs3(Text3, { style: styles3.paragraph, children: [
          "We received a request to reset the password for your ",
          EMAIL_BRAND.name,
          " account. Select the button below to choose a new password."
        ] }),
        /* @__PURE__ */ jsx3(AccountEmailStrip, { label: "Account email", email }),
        /* @__PURE__ */ jsx3(EmailActionButton, { href: resetUrl, label: "Reset Password" }),
        /* @__PURE__ */ jsx3(Text3, { style: styles3.expiryNote, children: safeExpiry ? /* @__PURE__ */ jsxs3(Fragment, { children: [
          "For your protection, this link expires in",
          " ",
          /* @__PURE__ */ jsx3("strong", { style: styles3.strong, children: safeExpiry }),
          " and can only be used once."
        ] }) : "For your protection, this link is valid for a limited time and can only be used once. If it expires, request a new password reset link." }),
        /* @__PURE__ */ jsx3(
          SecurityNoticeBox,
          {
            emphasize: true,
            title: "Didn't request a password reset?",
            body: "You can safely ignore this email \u2014 your current password will remain unchanged and no changes have been made to your account.",
            tip: "Never share this link. VIT-AP Campus Events staff will never ask for your password or reset link."
          }
        ),
        /* @__PURE__ */ jsx3(FallbackLinkSection, { url: resetUrl })
      ]
    }
  );
}
PasswordResetTemplate.PreviewProps = {
  recipientName: "Aarav Sharma",
  email: "aarav.sharma@example.com",
  resetUrl: "https://vitap-campus-events.vercel.app/auth/action?mode=resetPassword&oobCode=ZyXwVuTsRqPoNmLkJiHgFeDcBa0987654321&lang=en",
  siteUrl: EMAIL_BRAND.siteUrl,
  logoUrl: EMAIL_BRAND.logoUrl
};
var styles3 = {
  paragraph: {
    margin: "0 0 16px 0",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "15px",
    lineHeight: "24px",
    fontWeight: 400,
    color: EMAIL_COLORS.body
  },
  expiryNote: {
    margin: "0 0 4px 0",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "13px",
    lineHeight: "19px",
    color: EMAIL_COLORS.subtle
  },
  strong: {
    fontWeight: 600,
    color: EMAIL_COLORS.muted
  }
};

// src/emails/VerifyEmailTemplate.tsx
import { Text as Text4 } from "@react-email/components";
import { Fragment as Fragment2, jsx as jsx4, jsxs as jsxs4 } from "react/jsx-runtime";
var VERIFY_EMAIL_SUBJECT = "Verify your email address \u2014 VIT-AP Campus Events";
var VERIFY_EMAIL_PREVIEW = "Confirm your email address to activate your VIT-AP Campus Events account.";
function VerifyEmailTemplate({
  recipientName,
  email,
  verificationUrl,
  expiresInText,
  siteUrl = EMAIL_BRAND.siteUrl,
  logoUrl = EMAIL_BRAND.logoUrl
}) {
  const safeName = recipientName?.trim();
  const safeExpiry = expiresInText?.trim();
  const greeting = safeName ? `Hi ${safeName},` : "Hello,";
  return /* @__PURE__ */ jsxs4(
    EmailLayout,
    {
      previewText: VERIFY_EMAIL_PREVIEW,
      eyebrow: "Account Verification",
      heading: "Verify your email address",
      siteUrl,
      logoUrl,
      children: [
        /* @__PURE__ */ jsx4(Text4, { style: styles4.paragraph, children: greeting }),
        /* @__PURE__ */ jsxs4(Text4, { style: styles4.paragraph, children: [
          "Welcome to ",
          EMAIL_BRAND.name,
          ". Please confirm that this email address belongs to you so we can activate your account for saving events, viewing club recruitment updates, and tracking On Duty (OD) details."
        ] }),
        /* @__PURE__ */ jsx4(AccountEmailStrip, { label: "Email to verify", email }),
        /* @__PURE__ */ jsx4(EmailActionButton, { href: verificationUrl, label: "Verify Email Address" }),
        /* @__PURE__ */ jsx4(Text4, { style: styles4.expiryNote, children: safeExpiry ? /* @__PURE__ */ jsxs4(Fragment2, { children: [
          "This verification link expires in ",
          /* @__PURE__ */ jsx4("strong", { style: styles4.strong, children: safeExpiry }),
          " ",
          "and can only be used once."
        ] }) : "This verification link is valid for a limited time and can only be used once. If it expires, request a new link from your account page." }),
        /* @__PURE__ */ jsx4(
          SecurityNoticeBox,
          {
            title: "Didn't create this account?",
            body: "If you did not register for VIT-AP Campus Events, you can safely ignore this email. Your address will not be activated without completing verification.",
            tip: "For your security, do not forward this verification link to anyone."
          }
        ),
        /* @__PURE__ */ jsx4(FallbackLinkSection, { url: verificationUrl })
      ]
    }
  );
}
VerifyEmailTemplate.PreviewProps = {
  recipientName: "Aarav Sharma",
  email: "aarav.sharma@example.com",
  verificationUrl: "https://vitap-campus-events.vercel.app/auth/action?mode=verifyEmail&oobCode=AbCdEfGhIjKlMnOpQrStUvWxYz1234567890&lang=en",
  siteUrl: EMAIL_BRAND.siteUrl,
  logoUrl: EMAIL_BRAND.logoUrl
};
var styles4 = {
  paragraph: {
    margin: "0 0 16px 0",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "15px",
    lineHeight: "24px",
    fontWeight: 400,
    color: EMAIL_COLORS.body
  },
  expiryNote: {
    margin: "0 0 4px 0",
    fontFamily: EMAIL_FONTS.sans,
    fontSize: "13px",
    lineHeight: "19px",
    color: EMAIL_COLORS.subtle
  },
  strong: {
    fontWeight: 600,
    color: EMAIL_COLORS.muted
  }
};

// src/emails/index.ts
async function renderVerifyEmailTemplate(props) {
  const element = React.createElement(VerifyEmailTemplate, props);
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true })
  ]);
  return {
    subject: VERIFY_EMAIL_SUBJECT,
    preview: VERIFY_EMAIL_PREVIEW,
    html,
    text
  };
}
async function renderPasswordResetTemplate(props) {
  const element = React.createElement(PasswordResetTemplate, props);
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true })
  ]);
  return {
    subject: PASSWORD_RESET_SUBJECT,
    preview: PASSWORD_RESET_PREVIEW,
    html,
    text
  };
}
export {
  EMAIL_BRAND,
  EMAIL_COLORS,
  EMAIL_FONTS,
  PASSWORD_RESET_PREVIEW,
  PASSWORD_RESET_SUBJECT,
  PasswordResetTemplate,
  VERIFY_EMAIL_PREVIEW,
  VERIFY_EMAIL_SUBJECT,
  VerifyEmailTemplate,
  renderPasswordResetTemplate,
  renderVerifyEmailTemplate
};
