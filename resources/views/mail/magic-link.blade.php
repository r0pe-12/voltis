@extends('mail.layout')

@section('title', 'Link za prijavu na Voltis')

@section('preheader', "Jedan klik i u nalogu si. Link važi {$minutes} minuta.")

@section('content')
                        <p class="v-eyebrow" style="margin:0 0 8px; font-size:12px; line-height:16px; font-weight:600; letter-spacing:1.2px; text-transform:uppercase; color:#8F5200;">Prijava</p>
                        <h1 class="v-h1" style="margin:0 0 12px; font-family:'Bricolage Grotesque', 'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:26px; line-height:32px; font-weight:600; letter-spacing:-0.3px; color:#0A1220;">Prijavi se na Voltis</h1>
                        <p class="v-text" style="margin:0 0 24px; font-size:16px; line-height:24px; color:#44526D;">Klikni na dugme i u svom si nalogu. Lozinka ti ne treba.</p>

                        <table role="presentation" class="v-gap" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;">
                            <tr>
                                <td align="center" style="border-radius:10px;">
                                    <!--[if mso]>
                                    <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="{{ $url }}" style="height:48px; v-text-anchor:middle; width:220px;" arcsize="21%" stroke="f" fillcolor="#F5A300">
                                    <w:anchorlock/>
                                    <center style="color:#0A1220; font-family:'Segoe UI', Arial, sans-serif; font-size:16px; font-weight:bold;">Prijavi se</center>
                                    </v:roundrect>
                                    <![endif]-->
                                    <!--[if !mso]><!-- -->
                                    <a href="{{ $url }}" target="_blank" class="v-button" style="display:inline-block; text-decoration:none; mso-hide:all;"><img src="{{ rtrim(config()->string('app.url'), '/') }}/mail/dugme-prijavi-se.png" width="220" height="48" alt="Prijavi se" class="v-button-img" style="display:block; width:220px; height:48px; border:0; border-radius:10px; background-color:#F5A300; background-image:linear-gradient(#F5A300, #F5A300); color:#0A1220; font-family:'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size:16px; font-weight:600; line-height:48px; text-align:center;"></a>
                                    <!--<![endif]-->
                                </td>
                            </tr>
                        </table>

                        <table role="presentation" class="v-gap" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%; margin:0 0 24px;">
                            <tr>
                                <td bgcolor="#F5A300" width="3" style="width:3px; background-color:#F5A300; background-image:linear-gradient(#F5A300, #F5A300); font-size:0; line-height:0;">&nbsp;</td>
                                <td class="v-note" bgcolor="#FFF3D6" style="background-color:#FFF3D6; padding:10px 14px; font-size:14px; line-height:21px; font-weight:500; color:#0A1220;">Link važi {{ $minutes }} minuta i može se iskoristiti jednom.</td>
                            </tr>
                        </table>

                        <p class="v-muted v-small" style="margin:0 0 4px; font-size:13px; line-height:20px; color:#5A6781;">Dugme ne radi? Kopiraj ovaj link u pregledač:</p>
                        <p class="v-gap v-url" style="margin:0 0 24px; font-family:'IBM Plex Mono', ui-monospace, Menlo, Consolas, 'Courier New', monospace; font-size:12px; line-height:18px; word-break:break-all; overflow-wrap:anywhere;"><a href="{{ $url }}" target="_blank" class="v-link" style="color:#8F5200; text-decoration:underline; word-break:break-all;">{{ $url }}</a></p>

                        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
                            <tr>
                                <td class="v-rule v-muted v-small" style="border-top:1px solid #D8DEE7; padding-top:18px; font-size:13px; line-height:20px; color:#5A6781;">Ako nisi tražio prijavu, ignoriši ovaj mail. Bez klika na link niko ne može ući u tvoj nalog.</td>
                            </tr>
                        </table>
@endsection

@section('reason', 'Ovaj mail je stigao jer je neko upisao tvoju adresu na stranici za prijavu.')
