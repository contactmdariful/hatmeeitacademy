<?php

namespace App\Rpc;

use App\Rpc\Handlers\AccessHandlers;
use App\Rpc\Handlers\AuthHandlers;

/** Maps RPC ids (see inventory.php) to PHP callables fn(Ctx, mixed $data): mixed. */
class Registry
{
    /** @return array<string, callable> */
    public static function handlers(): array
    {
        static $map = null;
        return $map ??= array_merge(
            AuthHandlers::routes(),
            AccessHandlers::routes(),
        );
    }

    public static function inventory(): array
    {
        static $inv = null;
        return $inv ??= require __DIR__.'/inventory.php';
    }

    /** Ids from the old project that have no PHP handler yet. */
    public static function unported(): array
    {
        return array_values(array_diff(self::inventory()['all'], array_keys(self::handlers())));
    }
}
