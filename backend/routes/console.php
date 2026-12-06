<?php

use App\Models\User;
use App\Services\StudentIdCards;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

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
    $user = User::looksLikePhone($login)
        ? User::where('phone_key', User::phoneKey($login))->first()
        : User::where('email', strtolower(trim($login)))->first();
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
})->purpose('Set a new password for an account');

/*
| Issue an ID card to every student who has none (normally each student gets one the moment they
| are registered; this catches any that failed). Runs every five minutes with `schedule:run`.
*/
Artisan::command('id-cards:ensure', function () {
    $issued = app(StudentIdCards::class)->ensureMissing();
    $this->info($issued ? "Issued {$issued} missing ID card(s)." : 'Every student has an ID card.');

    return 0;
})->purpose('Issue missing student ID cards');

Schedule::command('id-cards:ensure')->everyFiveMinutes()->withoutOverlapping();
