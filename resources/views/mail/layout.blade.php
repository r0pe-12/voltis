{{--
    The branded shell for every Voltis email: tables and inline CSS for Gmail,
    Outlook and Apple Mail, colours from docs/design/tokens.json. The Gmail
    apps invert background and text colours in dark mode but leave images
    alone, so the dark header band (logo, sun line, rounded corners) is one
    hosted PNG and sun-coloured bars are gradients. Sections: preheader,
    content, reason.
--}}
@php
    $siteUrl = rtrim(config()->string('app.url'), '/');
    $siteHost = parse_url($siteUrl, PHP_URL_HOST) ?: $siteUrl;
    $fontSans = "'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
@endphp
<!DOCTYPE html>
<html lang="sr-Latn-ME" dir="ltr" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>@yield('title', 'Voltis')</title>
<!--[if mso]>
<noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<style>table, td, a, p, h1 { font-family: 'Segoe UI', Arial, sans-serif !important; }</style>
<![endif]-->
<style>
    :root { color-scheme: light dark; supported-color-schemes: light dark; }
    body { margin: 0; padding: 0; width: 100% !important; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { border: 0; outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
    a { text-decoration: none; }

    @media only screen and (max-width: 480px) {
        .v-outer { padding: 12px 8px 20px !important; }
        .v-pad { padding-left: 20px !important; padding-right: 20px !important; }
        .v-body { padding-top: 22px !important; padding-bottom: 22px !important; }
        .v-eyebrow { font-size: 11px !important; margin-bottom: 6px !important; }
        .v-h1 { font-size: 21px !important; line-height: 26px !important; margin-bottom: 8px !important; }
        .v-text { font-size: 15px !important; line-height: 22px !important; margin-bottom: 18px !important; }
        .v-gap { margin-bottom: 18px !important; }
        .v-button-img { width: 196px !important; height: 43px !important; line-height: 43px !important; }
        .v-note { font-size: 13px !important; line-height: 19px !important; padding: 9px 12px !important; }
        .v-small { font-size: 12px !important; line-height: 18px !important; }
        .v-url { font-size: 11px !important; line-height: 16px !important; }
        .v-rule { padding-top: 14px !important; }
        .v-foot { font-size: 12px !important; line-height: 18px !important; padding-top: 14px !important; }
    }

    @media (prefers-color-scheme: dark) {
        .v-page, .v-outer { background-color: #0A1220 !important; }
        .v-card { background-color: #111B2E !important; border-color: #2C3A55 !important; }
        .v-h1 { color: #FFFFFF !important; }
        .v-text { color: #D8DEE7 !important; }
        .v-eyebrow { color: #FFBE3D !important; }
        .v-note { background-color: #1B2740 !important; color: #EDF0F5 !important; }
        .v-muted, .v-muted a { color: #8691A6 !important; }
        .v-rule { border-color: #2C3A55 !important; }
        .v-link { color: #FFBE3D !important; }
        .v-foot, .v-foot a { color: #8691A6 !important; }
        .v-foot-strong { color: #B5BDCB !important; }
    }

    [data-ogsc] .v-h1 { color: #FFFFFF !important; }
    [data-ogsc] .v-text { color: #D8DEE7 !important; }
    [data-ogsc] .v-eyebrow, [data-ogsc] .v-link { color: #FFBE3D !important; }
    [data-ogsc] .v-muted, [data-ogsc] .v-foot { color: #8691A6 !important; }
</style>
</head>
<body class="v-page" style="margin:0; padding:0; background-color:#F5F7FA;">
<div style="display:none; max-height:0; max-width:0; overflow:hidden; opacity:0; font-size:1px; line-height:1px; color:#F5F7FA; mso-hide:all;">@yield('preheader')&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="v-page" bgcolor="#F5F7FA" style="width:100%; background-color:#F5F7FA;">
<tr>
<td align="center" class="v-outer" style="padding:28px 16px 36px; background-color:#F5F7FA;">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:600px; margin:0 auto; border-collapse:separate;">
    <tr>
        <td class="v-card" bgcolor="#FFFFFF" style="background-color:#FFFFFF; border:1px solid #D8DEE7; border-radius:14px; overflow:hidden;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
                <tr>
                    <td style="font-size:0; line-height:0; border-radius:13px 13px 0 0;">
                        <a href="{{ $siteUrl }}" style="text-decoration:none;"><img src="{{ $siteUrl }}/mail/voltis-zaglavlje.png" width="598" height="96" alt="Voltis" style="display:block; width:100%; max-width:598px; height:auto; border:0; border-radius:13px 13px 0 0; background-color:#0A1220; color:#FFFFFF; font-family:{{ $fontSans }}; font-size:22px; font-weight:600; line-height:64px; text-indent:24px;"></a>
                    </td>
                </tr>
                <tr>
                    <td class="v-pad v-body" style="padding:32px 40px 32px; font-family:{{ $fontSans }};">
@yield('content')
                    </td>
                </tr>
            </table>
        </td>
    </tr>
    <tr>
        <td class="v-pad v-foot" align="left" style="padding:20px 40px 0; font-family:{{ $fontSans }}; font-size:13px; line-height:20px; color:#5A6781;">
            <span class="v-foot-strong" style="color:#2C3A55; font-weight:600;">Voltis</span> pokazuje koliko struje može dati tvoj krov.<br>
            <a href="{{ $siteUrl }}" class="v-foot" style="color:#5A6781; text-decoration:underline;">{{ $siteHost }}</a>
@hasSection('reason')
            <br><br>@yield('reason')
@endif
        </td>
    </tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td>
</tr>
</table>
</body>
</html>
