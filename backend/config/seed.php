<?php

/*
| Passwords for the accounts `php artisan db:seed` creates (admin, instructor, student).
| Never write real passwords in code: set them in .env. When one is empty, the seeder makes a
| random password and prints it once; re-seeding keeps an existing account's password.
*/
return [
    'passwords' => [
        'admin' => env('SEED_ADMIN_PASSWORD'),
        'instructor' => env('SEED_INSTRUCTOR_PASSWORD'),
        'student' => env('SEED_STUDENT_PASSWORD'),
    ],
];
