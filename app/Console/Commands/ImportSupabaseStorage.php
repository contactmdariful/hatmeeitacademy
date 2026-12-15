<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;

class ImportSupabaseStorage extends Command
{
    protected $signature = 'hatmee:import-storage {--bucket=media}';
    protected $description = 'Download every object of the old Supabase Storage bucket into storage/app/private/<bucket>/ and verify sizes.';

    public function handle(): int
    {
        $base = rtrim(getenv('SUPABASE_URL') ?: config('services.supabase.url'), '/');
        $key = getenv('SUPABASE_SERVICE_ROLE_KEY') ?: config('services.supabase.service_key');
        $bucket = $this->option('bucket');
        $http = Http::withHeaders(['apikey' => $key, 'Authorization' => 'Bearer '.$key])->timeout(120)->retry(3, 500);
        $disk = Storage::disk('local');
        $files = [];
        $this->walk($http, $base, $bucket, '', $files);
        $bad = 0;
        foreach ($files as $path => $size) {
            $res = $http->get($base.'/storage/v1/object/authenticated/'.$bucket.'/'.implode('/', array_map('rawurlencode', explode('/', $path))));
            if (! $res->ok()) {
                $this->error("  FAIL $path HTTP ".$res->status());
                $bad++;
                continue;
            }
            $disk->put($bucket.'/'.$path, $res->body());
            $got = $disk->size($bucket.'/'.$path);
            $this->line(sprintf('  %-60s %8d bytes %s', $path, $got, $got === $size ? 'OK' : "SIZE MISMATCH (expected $size)"));
            $bad += $got === $size ? 0 : 1;
        }
        $this->line(count($files).' objects, '.$bad.' problems');

        return $bad ? self::FAILURE : self::SUCCESS;
    }

    private function walk($http, string $base, string $bucket, string $prefix, array &$files): void
    {
        $offset = 0;
        do {
            $res = $http->post($base.'/storage/v1/object/list/'.$bucket, ['prefix' => $prefix, 'limit' => 100, 'offset' => $offset, 'sortBy' => ['column' => 'name', 'order' => 'asc']]);
            $items = $res->json() ?? [];
            foreach ($items as $it) {
                $p = ltrim($prefix.'/'.$it['name'], '/');
                if (($it['id'] ?? null) === null) {
                    $this->walk($http, $base, $bucket, $p, $files);
                } else {
                    $files[$p] = (int) ($it['metadata']['size'] ?? 0);
                }
            }
            $offset += 100;
        } while (count($items) === 100);
    }
}
