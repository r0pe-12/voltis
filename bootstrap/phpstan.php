<?php

/*
|--------------------------------------------------------------------------
| PHPStan Memory Limit
|--------------------------------------------------------------------------
|
| PHPStan runs every parallel worker with the PHP CLI memory limit, which is
| 128M on Herd, and a cold analysis (empty result cache, as in a fresh
| worktree) needs more. This file is a PHPStan bootstrap file, so it runs in
| the main process and in every worker; it only ever raises the limit.
|
*/

$minimumMemoryLimit = '1G';
$currentMemoryLimit = (string) ini_get('memory_limit');

if ($currentMemoryLimit !== '-1' && ini_parse_quantity($currentMemoryLimit) < ini_parse_quantity($minimumMemoryLimit)) {
    ini_set('memory_limit', $minimumMemoryLimit);
}
