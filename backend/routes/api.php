<?php

use App\Http\Controllers\Api\ApplicationController;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ChatController;
use App\Http\Controllers\Api\InstructorController;
use App\Http\Controllers\Api\ProgramController;
use App\Http\Controllers\Api\StudentController;
use Illuminate\Support\Facades\Route;

/*
| All routes are prefixed with /api. Paths, methods and response shapes match the
| former Express API, so the Next.js frontend works unchanged.
|
| "jwt" = valid Bearer token required; "jwt:Admin,Instructor" = and one of these roles.
*/

// ── Auth ──────────────────────────────────────────────────────────────────────
Route::prefix('auth')->group(function () {
    Route::post('signin', [AuthController::class, 'signin'])->middleware('throttle:auth');
    Route::post('signup', [AuthController::class, 'signup'])->middleware('throttle:auth');
    Route::get('me', [AuthController::class, 'me'])->middleware('jwt');
    Route::patch('me', [AuthController::class, 'updateAccount'])->middleware('jwt');
});

// ── Dashboard ─────────────────────────────────────────────────────────────────
Route::prefix('dashboard')->group(function () {
    Route::middleware('jwt:Admin,Instructor')->group(function () {
        Route::get('students', [StudentController::class, 'index']);
        Route::get('students/{student}', [StudentController::class, 'show']);
        Route::get('instructors', [InstructorController::class, 'index']);
        Route::get('instructors/{instructor}', [InstructorController::class, 'show']);
        Route::post('attendance', [AttendanceController::class, 'store']);
    });

    Route::middleware('jwt:Admin')->group(function () {
        Route::post('students', [StudentController::class, 'store']);
        Route::patch('students/{student}', [StudentController::class, 'update']);
        Route::delete('students/{student}', [StudentController::class, 'destroy']);

        Route::get('programs', [ProgramController::class, 'adminIndex']);
        Route::post('programs', [ProgramController::class, 'store']);
        Route::patch('programs/{program}', [ProgramController::class, 'update']);
        Route::delete('programs/{program}', [ProgramController::class, 'destroy']);
    });

    // Students see only their own records (enforced in the controller).
    Route::get('attendance', [AttendanceController::class, 'index'])->middleware('jwt:Admin,Instructor,Student');
});

// ── Programs (public: the landing page and application form read this) ─────────
Route::get('programs', [ProgramController::class, 'index']);

// ── Applications ──────────────────────────────────────────────────────────────
Route::prefix('applications')->group(function () {
    Route::post('/', [ApplicationController::class, 'store'])->middleware('throttle:applications');

    Route::middleware('jwt:Admin')->group(function () {
        Route::get('/', [ApplicationController::class, 'index']);
        Route::patch('{application}/approve', [ApplicationController::class, 'approve']);
        Route::patch('{application}/reject', [ApplicationController::class, 'reject']);
    });
});

// ── AI Chat ───────────────────────────────────────────────────────────────────
Route::prefix('chat')->middleware('throttle:chat')->group(function () {
    Route::post('/', [ChatController::class, 'reply']);
    Route::post('stream', [ChatController::class, 'stream']);
});

// ── Health ────────────────────────────────────────────────────────────────────
Route::get('health', fn () => response()->json([
    'status' => 'ok',
    'service' => 'Dare Beauty Training Institute API',
    'timestamp' => now()->toIso8601ZuluString('millisecond'),
    'routes' => [
        'POST   /api/auth/signin',
        'POST   /api/auth/signup',
        'GET    /api/auth/me',
        'PATCH  /api/auth/me',
        'GET    /api/dashboard/students',
        'GET    /api/dashboard/students/:id',
        'POST   /api/dashboard/students',
        'PATCH  /api/dashboard/students/:id',
        'DELETE /api/dashboard/students/:id',
        'GET    /api/dashboard/attendance',
        'POST   /api/dashboard/attendance',
        'GET    /api/applications',
        'POST   /api/applications',
        'PATCH  /api/applications/:id/approve',
        'PATCH  /api/applications/:id/reject',
        'GET    /api/dashboard/instructors',
        'GET    /api/dashboard/instructors/:id',
        'GET    /api/programs',
        'GET    /api/dashboard/programs',
        'POST   /api/dashboard/programs',
        'PATCH  /api/dashboard/programs/:id',
        'DELETE /api/dashboard/programs/:id',
        'POST   /api/chat',
        'POST   /api/chat/stream',
    ],
]));
