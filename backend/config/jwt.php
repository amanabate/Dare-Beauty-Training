<?php

return [
    // Shared HS256 signing secret. Must be at least 32 characters.
    'secret' => env('JWT_SECRET'),

    // Token lifetime in seconds (7 days, as before).
    'ttl' => (int) env('JWT_TTL', 60 * 60 * 24 * 7),
];
