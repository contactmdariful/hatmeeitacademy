<?php

namespace App\Support;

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
            $h = self::e($block);
            $h = preg_replace_callback('/\[\[(.+?)\|(https?:\/\/[^\]\s]+)\]\]/u', fn ($m) => self::button(html_entity_decode($m[1]), html_entity_decode($m[2]), true), $h);
            $h = preg_replace('~(?<!["\'>])(https?://[^\s<]+)~', '<a href="$1" style="color:'.self::ORANGE.';word-break:break-all;">$1</a>', $h);
            $out[] = '<p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#2a2622;">'.nl2br($h, false).'</p>';
        }
        return implode("\n", $out);
    }

    private static function button(string $label, string $url, bool $inline = false): string
    {
        $a = '<a href="'.self::e($url).'" target="_blank" style="display:inline-block;background:'.self::ORANGE.';color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:13px 28px;border-radius:10px;">'.self::e($label).'</a>';
        return $inline ? $a : '<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 22px;"><tr><td>'.$a.'</td></tr></table>';
    }

    /** Full HTML document for one message. */
    public static function wrap(string $subject, string $bodyText): string
    {
        $s = DB::table('site_settings')->where('id', 1)->first(['site_name', 'logo_url', 'contact_email', 'contact_phone', 'address', 'social_links']);
        $name = $s->site_name ?? 'Hatmee IT Academy';
        $origin = self::origin();
        $logo = self::abs($s->logo_url ?? null);
        $logoHtml = ($logo && preg_match('~\.(png|jpe?g|gif)(\?|$)~i', $logo))
            ? '<img src="'.self::e($logo).'" alt="'.self::e($name).'" height="44" style="display:block;height:44px;width:auto;border:0;">'
            : '<span style="font-size:24px;font-weight:800;letter-spacing:.3px;color:#ffffff;">Hatmee<span style="color:'.self::ORANGE.';">IT</span> <span style="font-weight:500;font-size:15px;color:#d9d3cc;">Academy</span></span>';

        $social = json_decode((string) ($s->social_links ?? '{}'), true) ?: [];
        $icons = '';
        foreach (['facebook', 'instagram', 'youtube', 'tiktok', 'whatsapp'] as $k) {
            $u = $social[$k] ?? null;
            if (is_string($u) && preg_match('~^https://~', $u)) {
                $icons .= '<a href="'.self::e($u).'" target="_blank" style="display:inline-block;margin:0 5px;"><img src="'.$origin.'/mail/'.$k.'.png" width="32" height="32" alt="'.ucfirst($k).'" style="border:0;display:block;"></a>';
            }
        }
        $contact = array_filter([$s->contact_email ?? null, $s->contact_phone ?? null, $s->address ?? null]);
        $contactHtml = $contact ? '<p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#8c857d;">'.self::e(implode('  ·  ', $contact)).'</p>' : '';

        $pre = self::e(mb_substr(preg_replace('/\s+/', ' ', preg_replace('/\[\[(.+?)\|https?:\/\/[^\]\s]+\]\]/u', '$1', strip_tags($bodyText))), 0, 110));
        return '<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>'.self::e($subject).'</title></head>'
            .'<body style="margin:0;padding:0;background:#f3efe9;">'
            .'<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f3efe9;">'.$pre.'</div>'
            .'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3efe9;"><tr><td align="center" style="padding:24px 12px;">'
            .'<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;font-family:\'Segoe UI\',Roboto,Helvetica,Arial,\'Noto Sans Bengali\',\'Kalpurush\',sans-serif;">'
            .'<tr><td style="background:'.self::DARK.';padding:22px 28px;border-bottom:4px solid '.self::ORANGE.';">'.$logoHtml.'</td></tr>'
            .'<tr><td style="padding:30px 28px 14px;"><h1 style="margin:0 0 18px;font-size:22px;line-height:1.4;color:#14110F;">'.self::e($subject).'</h1>'.self::bodyHtml($bodyText).'</td></tr>'
            .'<tr><td style="padding:8px 28px 28px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td style="border-top:1px solid #ece6de;padding-top:20px;" align="center">'
            .($icons ? '<div style="margin:0 0 12px;">'.$icons.'</div>' : '').$contactHtml
            .'<p style="margin:0;font-size:12px;line-height:1.6;color:#a39c93;">'.self::e($name).' · <a href="'.$origin.'" style="color:#a39c93;">'.self::e(preg_replace('~^https?://~', '', $origin)).'</a></p>'
            .'</td></tr></table></td></tr></table></td></tr></table></body></html>';
    }
}
