<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        RateLimiter::for('auth', fn (Request $request) => Limit::perMinute(10)->by($request->ip()));
        RateLimiter::for('applications', fn (Request $request) => Limit::perMinute(5)->by($request->ip()));
        RateLimiter::for('fee-receipts', fn (Request $request) => Limit::perMinute(10)->by($request->user()?->id ?: $request->ip()));
        // QR check-in: a few tries a minute per student (retrying after a bad GPS fix is normal).
        RateLimiter::for('check-in', fn (Request $request) => Limit::perMinute(6)->by($request->user()?->id ?: $request->ip()));
        RateLimiter::for('token-refresh', fn (Request $request) => Limit::perMinute(10)->by(($t = $request->bearerToken()) ? sha1($t) : $request->ip()));
        RateLimiter::for('invites', fn (Request $request) => Limit::perMinute(20)->by($request->ip()));
        RateLimiter::for('certificate-verify', fn (Request $request) => Limit::perMinute(30)->by($request->ip()));
        RateLimiter::for('photo-uploads', fn (Request $request) => Limit::perMinute(10)->by($request->user()?->id ?: $request->ip()));
        RateLimiter::for('chat', fn (Request $request) => Limit::perMinute(20)->by($request->ip()));
    }
}
