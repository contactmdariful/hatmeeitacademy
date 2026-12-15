<?php

namespace App\Console\Commands;

use App\Support\Backup;
use Illuminate\Console\Command;

class BackupDatabase extends Command
{
    protected $signature = 'hatmee:backup';

    protected $description = 'Gzipped dump of the app database into storage/app/private/backups (keeps the newest 14).';

    public function handle(): int
    {
        $r = Backup::create();
        $this->info("Backup {$r['name']} (".round($r['size'] / 1024)." KB)");
        return self::SUCCESS;
    }
}
