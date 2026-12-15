<?php

namespace App\Rpc\Handlers;

use App\Rpc\Ctx;
use App\Rpc\RpcException;
use Illuminate\Support\Facades\DB;

/** Certificate look: organisation name, wording, colour, signer and logo. */
class CertHandlers
{
    public const DEFAULTS = [
        'org_name' => 'Hatmee IT Academy', 'heading' => 'Certificate of completion', 'intro' => 'This certifies that', 'middle' => 'has successfully completed',
        'accent' => '#F26B1D', 'signer_name' => '', 'signer_title' => '', 'logo_url' => '', 'footer_note' => '', 'show_qr' => true,
    ];

    public static function routes(): array
    {
        return ['lib/certificate.functions:certificateDesign' => [self::class, 'certificateDesign'], 'lib/certificate.functions:saveCertificateDesign' => [self::class, 'saveCertificateDesign']];
    }

    public static function certificateDesign(Ctx $c, $d): array
    {
        $cfg = json_decode((string) DB::table('app_settings')->where('section', 'certificate')->value('config'), true) ?: [];
        return array_merge(self::DEFAULTS, array_intersect_key($cfg, self::DEFAULTS));
    }

    public static function saveCertificateDesign(Ctx $c, $d): array
    {
        if (! $c->userId || ! $c->can('settings.manage')) {
            throw new RpcException('You do not have permission for this action.', 403);
        }
        $t = fn ($k, $max) => mb_substr(trim((string) ($d[$k] ?? self::DEFAULTS[$k])), 0, $max);
        $accent = trim((string) ($d['accent'] ?? ''));
        $logo = trim((string) ($d['logo_url'] ?? ''));
        if (! preg_match('/^#[0-9a-fA-F]{6}$/', $accent)) {
            throw new RpcException('Pick a valid colour', 422);
        }
        if ($logo !== '' && ! preg_match('#^(https://|/)#', $logo)) {
            throw new RpcException('Logo must be an https link or an uploaded file', 422);
        }
        $cfg = ['org_name' => $t('org_name', 80), 'heading' => $t('heading', 80), 'intro' => $t('intro', 80), 'middle' => $t('middle', 80), 'accent' => $accent,
            'signer_name' => $t('signer_name', 80), 'signer_title' => $t('signer_title', 80), 'logo_url' => mb_substr($logo, 0, 500), 'footer_note' => $t('footer_note', 200), 'show_qr' => (bool) ($d['show_qr'] ?? true)];
        DB::table('app_settings')->updateOrInsert(['section' => 'certificate'], ['config' => json_encode($cfg, JSON_UNESCAPED_UNICODE), 'updated_by' => $c->uid()]);
        LmsHandlers::audit($c->uid(), 'settings.certificate', 'app_settings', null, []);
        return $cfg;
    }
}
