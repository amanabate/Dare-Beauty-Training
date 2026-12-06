<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

/*
| Change an account's password (e.g. after a password was exposed):
|   php artisan user:password admin@darebeauty.edu.et
| The login is an email address or phone number; the new password is asked for, never typed
| on the command line, so it does not end up in shell history.
*/
Artisan::command('user:password {login : Email address or phone number}', function (string $login) {
    $user = \App\Models\User::looksLikePhone($login)
        ? \App\Models\User::where('phone_key', \App\Models\User::phoneKey($login))->first()
        : \App\Models\User::where('email', strtolower(trim($login)))->first();
    if (! $user) {
        $this->error("No account found for {$login}.");

        return 1;
    }

    $password = (string) $this->secret("New password for {$user->full_name} ({$user->role})");
    if (strlen($password) < 8) {
        $this->error('Use at least 8 characters.');

        return 1;
    }
    if ($password !== (string) $this->secret('Type it again')) {
        $this->error('The passwords do not match.');

        return 1;
    }

    $user->update(['password' => $password]);
    $this->info("Password changed for {$user->full_name}.");

    return 0;
})->purpose("Set a new password for an account");
