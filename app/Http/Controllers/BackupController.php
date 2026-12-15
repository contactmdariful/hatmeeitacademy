<?php

namespace App\Http\Controllers;

use App\Rpc\Ctx;
use App\Support\Backup;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/** Download of a database backup: super admins only, file name strictly validated. */
class BackupController extends Controller
{
    public function __invoke(string $name)
    {
        $uid = Auth::id();
        if (! $uid || ! in_array('super_admin', (new Ctx($uid))->roles(), true) || ! Backup::safeName($name)) {
            abort(404);
        }
        $path = Backup::dir().'/'.$name;
        if (! is_file($path)) {
            abort(404);
        }
        try {
            DB::table('audit_logs')->insert(['actor_id' => $uid, 'action' => 'security.backup_downloaded', 'entity_type' => 'security', 'entity_id' => $name, 'details' => '{}', 'created_at' => now()]);
        } catch (\Throwable) {
        }
        return response()->download($path, $name, ['Content-Type' => 'application/gzip', 'Cache-Control' => 'no-store']);
    }
}
