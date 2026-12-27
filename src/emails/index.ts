import { render } from '@react-email/render';
import React from 'react';
import {
  PASSWORD_RESET_PREVIEW,
  PASSWORD_RESET_SUBJECT,
  PasswordResetTemplate,
  type PasswordResetTemplateProps,
} from './PasswordResetTemplate';
import {
  VERIFY_EMAIL_PREVIEW,
  VERIFY_EMAIL_SUBJECT,
  VerifyEmailTemplate,
  type VerifyEmailTemplateProps,
} from './VerifyEmailTemplate';

export { EMAIL_BRAND, EMAIL_COLORS, EMAIL_FONTS } from './theme';
export {
  VerifyEmailTemplate,
  VERIFY_EMAIL_SUBJECT,
  VERIFY_EMAIL_PREVIEW,
  type VerifyEmailTemplateProps,
} from './VerifyEmailTemplate';
export {
  PasswordResetTemplate,
  PASSWORD_RESET_SUBJECT,
  PASSWORD_RESET_PREVIEW,
  type PasswordResetTemplateProps,
} from './PasswordResetTemplate';

export interface RenderedEmail {
  subject: string;
  preview: string;
  html: string;
  text: string;
}

export async function renderVerifyEmailTemplate(
  props: VerifyEmailTemplateProps,
): Promise<RenderedEmail> {
  const element = React.createElement(VerifyEmailTemplate, props);
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);
  return {
    subject: VERIFY_EMAIL_SUBJECT,
    preview: VERIFY_EMAIL_PREVIEW,
    html,
    text,
  };
}

export async function renderPasswordResetTemplate(
  props: PasswordResetTemplateProps,
): Promise<RenderedEmail> {
  const element = React.createElement(PasswordResetTemplate, props);
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);
  return {
    subject: PASSWORD_RESET_SUBJECT,
    preview: PASSWORD_RESET_PREVIEW,
    html,
    text,
  };
}
