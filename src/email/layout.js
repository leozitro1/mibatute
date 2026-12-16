import { PUBLIC_OPERATOR as operator } from '../legal/publicOperator.js';
import { CONTACT_EMAIL } from '../config/availability.js';
import { OFFICIAL_SITE_ORIGIN } from '../seo/publicSite.js';

export const BRAND_SITE = new URL('/', OFFICIAL_SITE_ORIGIN).href;
export const SLOGAN = 'Compra, vende y dona sin comisiones.';
const LOGO = new URL('/mercaremate-192.png', BRAND_SITE).href;
export const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export const emailParagraph = value => `<p style="margin:0 0 18px;font-size:16px;line-height:1.6;overflow-wrap:anywhere">${escapeHTML(value)}</p>`;

export function emailButton(label, url) {
 return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td style="padding:0 0 16px"><a class="email-cta" href="${escapeHTML(url)}" style="display:inline-block;background:#176b40;border:1px solid #176b40;border-radius:8px;color:#fff;font-size:16px;line-height:22px;font-weight:bold;text-decoration:none;padding:13px 20px;mso-padding-alt:0;text-align:center"><!--[if mso]><i style="mso-font-width:125%;mso-text-raise:120%" hidden>&emsp;</i><![endif]--><span style="mso-text-raise:60%">${escapeHTML(label)}</span><!--[if mso]><i style="mso-font-width:125%" hidden>&emsp;&#8203;</i><![endif]--></a></td></tr></table>`;
}

export function emailCallout(title, copy) {
 return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px"><tr><td class="email-note" style="background:#edf5ee;border-left:3px solid #176b40;padding:14px 16px;font-size:14px;line-height:1.55"><strong>${escapeHTML(title)}</strong><br>${escapeHTML(copy)}</td></tr></table>`;
}

export function renderEmailLayout({ subject, title, preheader, label, body, footer }) {
 return `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${escapeHTML(subject)}</title>
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
@media screen and (max-width:600px){.email-pad{padding:23px 20px!important}.email-title{font-size:26px!important}.email-shell{padding:10px 8px!important}.email-cta{display:block!important}}
@media (prefers-color-scheme:dark){.email-bg{background:#14221c!important}.email-surface,.email-foot{background:#21352a!important;color:#eff8ef!important}.email-title,.email-brand{color:#eff8ef!important}.email-note{background:#2b4736!important;color:#eff8ef!important}.email-border{border-color:#486454!important}.email-link{color:#a8e4bc!important}}
[data-ogsc] .email-surface,[data-ogsc] .email-foot{background:#21352a!important;color:#eff8ef!important}[data-ogsc] .email-title,[data-ogsc] .email-brand{color:#eff8ef!important}[data-ogsc] .email-note{background:#2b4736!important;color:#eff8ef!important}[data-ogsc] .email-link{color:#a8e4bc!important}
</style></head>
<body class="email-bg" style="margin:0;padding:0;background:#eff4ef;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
${preheader ? `<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHTML(preheader)}</div>` : ''}
<table role="presentation" class="email-bg" width="100%" cellpadding="0" cellspacing="0" style="background:#eff4ef"><tr><td class="email-shell" align="center" style="padding:30px 16px">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" class="email-surface email-border" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border:1px solid #d6e4d8;border-top:4px solid #176b40;border-radius:14px;background:#fff;color:#26382d">
<tr><td class="email-pad email-border" style="padding:22px 32px;border-bottom:1px solid #d6e4d8">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="54" bgcolor="#ffffff" style="background:#fff;border-radius:9px;padding:4px"><img src="${LOGO}" width="46" height="46" alt="" style="display:block;border:0"></td><td style="padding-left:10px;font-size:13px;line-height:19px"><strong class="email-brand" style="color:#123d2b;font-size:23px;line-height:27px">Mercaremate</strong><br>${SLOGAN}</td></tr></table>
</td></tr>
<tr><td class="email-pad" style="padding:30px 32px">
${label ? `<p style="margin:0 0 8px;font-size:13px;line-height:19px;font-weight:bold">${escapeHTML(label)}</p>` : ''}
<h1 class="email-title" style="margin:0 0 16px;color:#123d2b;font-size:30px;line-height:1.18">${escapeHTML(title)}</h1>
${body}
</td></tr>
<tr><td class="email-pad email-foot email-border" style="padding:18px 32px;border-top:1px solid #d6e4d8;background:#f7faf7;color:#35493b;border-radius:0 0 14px 14px;font-size:13px;line-height:1.6">
${footer ? `<p style="margin:0 0 8px">${escapeHTML(footer)}</p>` : ''}
<p style="margin:0 0 6px">${escapeHTML(operator.name)} · NIT ${escapeHTML(operator.nit)}</p>
<a class="email-link" href="${BRAND_SITE}" style="color:#176b40">mercaremate.com</a> &nbsp;·&nbsp; <a class="email-link" href="mailto:${CONTACT_EMAIL}" style="color:#176b40">${CONTACT_EMAIL}</a>
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}
