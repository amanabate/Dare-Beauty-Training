<?php

use Illuminate\Support\Facades\Route;

// API-only backend: the UI is the Next.js app in ../frontend.
Route::get('/', fn () => response()->json([
    'service' => 'Dare Beauty Training Institute API',
    'health' => url('/api/health'),
]));
