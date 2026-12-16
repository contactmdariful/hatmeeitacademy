<?php

namespace App\Support;

use App\Rpc\Comms;
use Illuminate\Support\Facades\DB;

/**
 * Branded, deliverability-friendly HTML wrapper for every outgoing email.
 * Table layout + inline CSS only (works in Gmail/Outlook/Yahoo), a plain-text twin is always sent alongside,
 * no scripts/forms/web-fonts, a single small logo and PNG icons hosted on the site.
 */
class MailLayout
{
    private const ORANGE = '#FF7A1A';
    private const DARK = '#14110F';

    public static function origin(): string
    {
        return rtrim((string) (config('hatmee.site_url') ?: config('app.url')), '/');
    }

    private static function abs(?string $u): ?string
    {
        if (! $u) {
            return null;
        }
        return preg_match('~^https?://~i', $u) ? $u : self::origin().'/'.ltrim($u, '/');
    }

    private static function e(string $s): string
    {
        return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    /** Escapes text, turns `[[Label|url]]` and lone-URL lines into buttons, auto-links the rest. */
    public static function bodyHtml(string $text): string
    {
        $out = [];
        foreach (preg_split('/\n{2,}/', trim(str_replace("\r", '', $text))) as $block) {
            $block = trim($block);
            if ($block === '') {
                continue;
            }
            if (preg_match('/^\[\[(.+?)\|(https?:\/\/[^\]\s]+)\]\]$/u', $block, $m)) {
                $out[] = self::button($m[1], $m[2]);
                continue;
            }
            if (preg_match('~^(https?://\S+)$~', $block, $m)) {
                $out[] = self::button('Open link', $m[1]);
                continue;
            }
            $greet = ! $out && mb_strlen($block) <= 70 && preg_match('/[,،]$/u', $block);
            $h = self::e($block);
            $h = preg_replace_callback('/\[\[(.+?)\|(https?:\/\/[^\]\s]+)\]\]/u', fn ($m) => self::button(html_entity_decode($m[1]), html_entity_decode($m[2]), true), $h);
            $h = preg_replace('~(?<!["\'>])(https?://[^\s<]+)~', '<a href="$1" style="color:'.self::ORANGE.';word-break:break-all;">$1</a>', $h);
            $out[] = $greet
                ? '<p style="margin:0 0 10px;font-size:22px;line-height:1.4;font-weight:800;color:#0f0d0b;">'.$h.'</p>'
                : '<p style="margin:0 0 18px;font-size:16px;line-height:1.75;color:#2a2622;">'.nl2br($h, false).'</p>';
        }
        return implode("\n", $out);
    }

    private static function button(string $label, string $url, bool $inline = false): string
    {
        $a = '<a href="'.self::e($url).'" target="_blank" style="display:inline-block;background-color:#FF7A1A;background-image:linear-gradient(90deg,#FF9A0A,#F94C0A);color:#ffffff;text-decoration:none;font-weight:700;font-size:17px;line-height:1;padding:18px 46px;border-radius:40px;box-shadow:0 8px 18px rgba(249,76,10,.28);">'.self::e($label).' &nbsp;&rarr;</a>';
        return $inline ? $a : '<table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:10px auto 26px;"><tr><td align="center">'.$a.'</td></tr></table>';
    }

    /** Full HTML document for one message. */
    public static function wrap(string $subject, string $bodyText): string
    {
        $s = DB::table('site_settings')->where('id', 1)->first(['site_name', 'logo_url', 'contact_email', 'contact_phone', 'address', 'social_links']);
        $name = $s->site_name ?? 'Hatmee IT Academy';
        $origin = self::origin();
        $logo = self::abs(Branding::emailLogo($s->logo_url ?? null));
        $logoHtml = ($logo && preg_match('~\.(png|jpe?g|gif)(\?|$)~i', $logo))
            ? '<img src="'.self::e($logo).'" alt="'.self::e($name).'" height="80" style="display:block;margin:0 auto;height:80px;width:auto;border:0;">'
            : '<span style="font-size:30px;font-weight:800;letter-spacing:.3px;color:#ffffff;">Hatmee<span style="color:'.self::ORANGE.';">IT</span> <span style="font-weight:500;font-size:16px;color:#d9d3cc;">Academy</span></span>';

        // WhatsApp is the main support channel: number from live-support settings, else the contact phone.
        $wa = Comms::normalizePhone((string) (DB::table('support_settings')->where('id', 1)->value('whatsapp_number') ?: ($s->contact_phone ?? '')));
        $waLocal = $wa ? '0'.substr($wa, 3) : null;
        $social = json_decode((string) ($s->social_links ?? '{}'), true) ?: [];
        if ($wa) {
            $social['whatsapp'] = 'https://wa.me/'.$wa;
        }
        $icons = '';
        foreach (['facebook', 'youtube', 'linkedin', 'instagram', 'tiktok', 'whatsapp'] as $k) {
            $u = $social[$k] ?? null;
            if (is_string($u) && preg_match('~^https://~', $u)) {
                $icons .= '<td style="padding:0 7px;"><a href="'.self::e($u).'" target="_blank"><img src="'.$origin.'/mail/'.$k.'.png?v=3" width="36" height="36" alt="'.ucfirst($k).'" style="border:0;display:block;border-radius:18px;"></a></td>';
            }
        }
        $iconRow = $icons ? '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;"><tr>'
            .'<td style="border-top:1px solid #e4dfd8;font-size:0;line-height:0;">&nbsp;</td><td width="1" style="white-space:nowrap;"><table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>'.$icons.'</tr></table></td>'
            .'<td style="border-top:1px solid #e4dfd8;font-size:0;line-height:0;">&nbsp;</td></tr></table>' : '';

        $lines = [];
        if ($wa) {
            $lines[] = 'সাপোর্টের জন্য <b>WhatsApp</b>-এ মেসেজ করুন: <a href="https://wa.me/'.$wa.'" style="color:#128C4A;font-weight:700;text-decoration:none;">'.self::e($waLocal).'</a>';
        }
        if (! empty($s->contact_email)) {
            $lines[] = 'ইমেইল: <a href="mailto:'.self::e($s->contact_email).'" style="color:#5b544d;">'.self::e($s->contact_email).'</a>';
        }
        if (! empty($s->address)) {
            $lines[] = self::e($s->address);
        }
        $contactHtml = $lines ? '<p style="margin:0 0 6px;font-size:14px;line-height:1.8;color:#6b645c;">'.implode('<br>', $lines).'</p>' : '';

        $pre = self::e(mb_substr(preg_replace('/\s+/', ' ', preg_replace('/\[\[(.+?)\|https?:\/\/[^\]\s]+\]\]/u', '$1', strip_tags($bodyText))), 0, 110));
        $font = "'Segoe UI',Roboto,Helvetica,Arial,'Noto Sans Bengali','Kalpurush',sans-serif";
        return '<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>'.self::e($subject).'</title></head>'
            .'<body style="margin:0;padding:0;background:#eeedf4;">'
            .'<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#eeedf4;">'.$pre.'</div>'
            .'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#eeedf4;"><tr><td align="center" style="padding:28px 12px;">'
            .'<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 14px 40px rgba(20,17,15,.14);font-family:'.$font.';">'
            // header: dark, orange waves, centred logo
            .'<tr><td align="center" bgcolor="#0C0B0A" background="'.$origin.'/mail/header-bg.png?v=3" style="background-color:#0C0B0A;background-image:url('.$origin.'/mail/header-bg.png?v=3);background-size:100% 100%;background-position:center;padding:40px 20px 40px;border-bottom:5px solid '.self::ORANGE.';">'.$logoHtml.'</td></tr>'
            // title + small orange bar
            .'<tr><td align="center" style="padding:38px 44px 6px;"><h1 style="margin:0;font-size:27px;line-height:1.35;font-weight:800;color:#0f0d0b;">'.self::e($subject).'</h1>'
            .'<table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:16px auto 0;"><tr><td width="64" height="4" bgcolor="'.self::ORANGE.'" style="width:64px;height:4px;border-radius:4px;font-size:0;line-height:0;">&nbsp;</td></tr></table></td></tr>'
            .'<tr><td style="padding:26px 48px 6px;">'.self::bodyHtml($bodyText).'</td></tr>'
            // soft wave + social + support
            .'<tr><td align="center" bgcolor="#ffffff" background="'.$origin.'/mail/wave.png?v=3" style="background-color:#ffffff;background-image:url('.$origin.'/mail/wave.png?v=3);background-repeat:no-repeat;background-position:bottom center;background-size:100% auto;padding:26px 36px 30px;">'
            .$iconRow.$contactHtml.'</td></tr>'
            .'<tr><td height="5" bgcolor="'.self::ORANGE.'" style="height:5px;font-size:0;line-height:0;">&nbsp;</td></tr>'
            .'<tr><td align="center" bgcolor="#0C0B0A" style="background:#0C0B0A;padding:14px 20px;font-size:12px;color:#a39c93;">&copy; '.date('Y').' '.self::e($name).' &middot; <a href="'.$origin.'" style="color:#d9d3cc;text-decoration:none;">'.self::e(preg_replace('~^https?://~', '', $origin)).'</a></td></tr>'
            .'</table></td></tr></table></body></html>';
    }
}
