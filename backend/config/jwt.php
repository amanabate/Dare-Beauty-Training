<?php

return [
    // Shared HS256 signing secret. Must be at least 32 characters.
    'secret' => env('JWT_SECRET'),

    // Token lifetime in seconds (7 days, as before).
    'ttl' => (int) env('JWT_TTL', 60 * 60 * 24 * 7),

    // How long after a token expires it can still be swapped for a fresh one (POST /api/auth/refresh).
    // 0 = no limit: everyone stays signed in until they log out (or their account is removed).
    'refresh_ttl' => (int) env('JWT_REFRESH_TTL', 0),
];
