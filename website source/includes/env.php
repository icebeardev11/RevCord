<?php

/**
 * Lightweight .env loader for RevCord PHP website.
 */
function rc_load_env(): array
{
    static $loaded = null;
    if ($loaded !== null) {
        return $loaded;
    }

    $loaded = [];
    $candidates = [
        dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . '.env',
        dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env',
    ];

    foreach ($candidates as $envFile) {
        if (!is_file($envFile) || !is_readable($envFile)) {
            continue;
        }
        $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if ($lines === false) {
            continue;
        }
        foreach ($lines as $line) {
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '#')) {
                continue;
            }
            $pos = strpos($trimmed, '=');
            if ($pos === false) {
                continue;
            }
            $key = trim(substr($trimmed, 0, $pos));
            $val = trim(substr($trimmed, $pos + 1));
            if (
                (str_starts_with($val, '"') && str_ends_with($val, '"')) ||
                (str_starts_with($val, "'") && str_ends_with($val, "'"))
            ) {
                $val = substr($val, 1, -1);
            }
            if ($key !== '') {
                $loaded[$key] = $val;
            }
        }
        break;
    }

    return $loaded;
}

function env_get(string $key, ?string $default = null): ?string
{
    $env = rc_load_env();
    if (array_key_exists($key, $env)) {
        return $env[$key];
    }
    $sys = getenv($key);
    if ($sys !== false) {
        return (string) $sys;
    }
    return $default;
}

function env_bool(string $key, bool $default = false): bool
{
    $val = env_get($key);
    if ($val === null || $val === '') {
        return $default;
    }
    return in_array(strtolower(trim($val)), ['1', 'true', 'yes', 'on'], true);
}
