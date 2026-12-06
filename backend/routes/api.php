<?php

use App\Http\Controllers\Api\ApplicationController;
use App\Http\Controllers\Api\AssessmentController;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\AttendanceMatrixController;
use App\Http\Controllers\Api\CertificateController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ChatController;
use App\Http\Controllers\Api\FeeController;
use App\Http\Controllers\Api\InstructorController;
use App\Http\Controllers\Api\InviteController;
use App\Http\Controllers\Api\PaymentAccountController;
use App\Http\Controllers\Api\ProgramController;
use App\Http\Controllers\Api\QrAttendanceController;
use App\Http\Controllers\Api\StudentController;
use App\Http\Controllers\Api\StudentIdCardController;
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
    Route::get('me', [AuthController::class, 'me'])->middleware('jwt');
    // Not behind "jwt": it also accepts a recently expired token. Limited per token, not per IP,
    // because many students share the institute's Wi-Fi.
    Route::post('refresh', [AuthController::class, 'refresh'])->middleware('throttle:token-refresh');
    Route::patch('me', [AuthController::class, 'updateAccount'])->middleware('jwt');
});

// ── Sign-in links (public: the link's secret is the proof) ─────────────────────────
// Public certificate verification (the QR code on every certificate).
Route::get('public/certificates/{token}', [CertificateController::class, 'verify'])->middleware('throttle:certificate-verify');

Route::prefix('invites/{token}')->middleware('throttle:invites')->group(function () {
    Route::get('/', [InviteController::class, 'show']);
    Route::post('accept', [InviteController::class, 'accept']);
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

        // Instructors, and the one-time link that lets them create their password
        Route::post('instructors', [InstructorController::class, 'store']);
        Route::patch('instructors/{instructor}', [InstructorController::class, 'update']);
        Route::delete('instructors/{instructor}', [InstructorController::class, 'destroy']);
        Route::post('instructors/{instructor}/invite', [InstructorController::class, 'invite']);

        // Student ID cards (issued automatically at registration) and the photos on them
        Route::get('id-cards', [StudentIdCardController::class, 'index']);
        Route::post('id-cards/generate-missing', [StudentIdCardController::class, 'generateMissing']);
        Route::post('id-cards/activity', [StudentIdCardController::class, 'activity']);
        Route::get('id-cards/{student}/history', [StudentIdCardController::class, 'history']);
        Route::post('id-cards/{student}/regenerate', [StudentIdCardController::class, 'regenerate']);
        Route::get('certificates', [CertificateController::class, 'index']);
        Route::post('certificates', [CertificateController::class, 'store']);
        Route::post('certificates/{certificate}/revoke', [CertificateController::class, 'revoke']);
        Route::post('certificates/{certificate}/reissue', [CertificateController::class, 'reissue']);
        Route::post('certificates/{certificate}/activity', [CertificateController::class, 'activity']);
        Route::get('students/{student}/photo', [StudentIdCardController::class, 'photo']);
        Route::post('students/{student}/photo', [StudentIdCardController::class, 'uploadPhoto']);
        Route::delete('students/{student}/photo', [StudentIdCardController::class, 'deletePhoto']);

        Route::get('programs', [ProgramController::class, 'adminIndex']);
        Route::post('programs', [ProgramController::class, 'store']);
        Route::patch('programs/{program}', [ProgramController::class, 'update']);
        Route::delete('programs/{program}', [ProgramController::class, 'destroy']);
        Route::post('program-images', [ProgramController::class, 'uploadImage']);

        // Monthly fees
        Route::get('fee-plans', [FeeController::class, 'plans']);
        Route::put('fee-plans/{program}', [FeeController::class, 'savePlan']);
        Route::get('fee-payments', [FeeController::class, 'payments']);
        Route::patch('fee-payments/{feePayment}/approve', [FeeController::class, 'approve']);
        Route::patch('fee-payments/{feePayment}/reject', [FeeController::class, 'reject']);
        Route::patch('fee-payments/{feePayment}/restore', [FeeController::class, 'restore']);
        Route::get('fee-payments/{feePayment}/receipt', [FeeController::class, 'receipt']);
        Route::get('fee-students', [FeeController::class, 'students']);


        // Institute-wide QR attendance (one code for everyone, GPS-verified)
        Route::get('attendance-qr', [QrAttendanceController::class, 'show']);
        Route::post('attendance-qr', [QrAttendanceController::class, 'generate']);
        Route::post('attendance-qr/deactivate', [QrAttendanceController::class, 'deactivate']);
        Route::put('attendance-settings', [QrAttendanceController::class, 'updateSettings']);
        Route::get('attendance-check-ins', [QrAttendanceController::class, 'checkIns']);

        Route::get('payment-accounts', [PaymentAccountController::class, 'adminIndex']);
        Route::post('payment-accounts', [PaymentAccountController::class, 'store']);
        Route::patch('payment-accounts/{paymentAccount}', [PaymentAccountController::class, 'update']);
        Route::delete('payment-accounts/{paymentAccount}', [PaymentAccountController::class, 'destroy']);
    });

    // Students see only their own records (enforced in the controller).
    Route::get('attendance', [AttendanceController::class, 'index'])->middleware('jwt:Admin,Instructor,Student');
});

// ── Practical assessments: instructors grade their students ─────────────────────
Route::prefix('instructor')->middleware('jwt:Admin,Instructor')->group(function () {
    Route::get('students', [AssessmentController::class, 'roster']);
    Route::get('assessments', [AssessmentController::class, 'index']);
    Route::post('assessments', [AssessmentController::class, 'store']);
    Route::patch('assessments/{assessment}', [AssessmentController::class, 'update']);
    Route::delete('assessments/{assessment}', [AssessmentController::class, 'destroy']);
});
Route::get('student/assessments', [AssessmentController::class, 'mine'])->middleware('jwt:Student');

// ── Student: own photo (also the photo on their ID card) ─────────────────────────
Route::prefix('student/photo')->middleware('jwt:Student')->group(function () {
    Route::get('/', [StudentIdCardController::class, 'myPhoto']);
    Route::post('/', [StudentIdCardController::class, 'uploadMyPhoto'])->middleware('throttle:photo-uploads');
    Route::delete('/', [StudentIdCardController::class, 'deleteMyPhoto']);
});

// ── Student: own completion certificates ─────────────────────────────────────────
Route::prefix('student/certificates')->middleware('jwt:Student')->group(function () {
    Route::get('/', [CertificateController::class, 'mine']);
    Route::post('{certificate}/activity', [CertificateController::class, 'myActivity']);
});

// ── Student: own record ──────────────────────────────────────────────────────────
Route::get('student/me', [StudentController::class, 'mine'])->middleware('jwt:Student');

// ── Student: QR check-in ─────────────────────────────────────────────────────────
Route::prefix('student/attendance')->middleware('jwt:Student')->group(function () {
    Route::get('today', [QrAttendanceController::class, 'today']);
    Route::post('check-in', [QrAttendanceController::class, 'checkIn'])->middleware('throttle:check-in');
});

// ── Attendance Activity Matrix: real records (QR check-ins + staff marks) ───────
Route::get('attendance/matrix', [AttendanceMatrixController::class, 'index'])->middleware('jwt:Admin,Instructor,Student');
Route::post('attendance/matrix/mark', [AttendanceMatrixController::class, 'mark'])->middleware('jwt:Admin,Instructor');

// ── Student: own monthly fees ────────────────────────────────────────────────────
Route::prefix('student/fees')->middleware('jwt:Student')->group(function () {
    Route::get('/', [FeeController::class, 'mine']);
    Route::post('/', [FeeController::class, 'submit'])->middleware('throttle:fee-receipts');
    Route::get('{feePayment}/receipt', [FeeController::class, 'myReceipt']);
});

// ── Programs (public: the landing page and application form read this) ─────────
Route::get('programs', [ProgramController::class, 'index']);
Route::get('program-images/{file}', [ProgramController::class, 'showImage']);

// ── Payment accounts (public: the application form shows where to pay) ─────────
Route::get('payment-accounts', [PaymentAccountController::class, 'index']);

// ── Applications ──────────────────────────────────────────────────────────────
Route::prefix('applications')->group(function () {
    Route::post('/', [ApplicationController::class, 'store'])->middleware('throttle:applications');

    Route::middleware('jwt:Admin')->group(function () {
        Route::get('/', [ApplicationController::class, 'index']);
        Route::patch('{application}/approve', [ApplicationController::class, 'approve']);
        Route::patch('{application}/reject', [ApplicationController::class, 'reject']);
        Route::patch('{application}/reopen', [ApplicationController::class, 'reopen']);
        Route::get('{application}/receipt', [ApplicationController::class, 'receipt']);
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
        'GET    /api/auth/me',
        'POST   /api/auth/refresh',
        'PATCH  /api/auth/me',
        'GET    /api/dashboard/students',
        'GET    /api/dashboard/students/:id',
        'POST   /api/dashboard/students',
        'PATCH  /api/dashboard/students/:id',
        'DELETE /api/dashboard/students/:id',
        'GET    /api/dashboard/id-cards',
        'POST   /api/dashboard/id-cards/generate-missing',
        'POST   /api/dashboard/id-cards/activity',
        'GET    /api/dashboard/id-cards/:studentId/history',
        'POST   /api/dashboard/id-cards/:studentId/regenerate',
        'GET    /api/dashboard/students/:id/photo',
        'POST   /api/dashboard/students/:id/photo',
        'DELETE /api/dashboard/students/:id/photo',
        'GET    /api/dashboard/attendance',
        'POST   /api/dashboard/attendance',
        'GET    /api/applications',
        'POST   /api/applications',
        'PATCH  /api/applications/:id/approve',
        'PATCH  /api/applications/:id/reject',
        'PATCH  /api/applications/:id/reopen',
        'GET    /api/applications/:id/receipt',
        'GET    /api/dashboard/instructors',
        'GET    /api/dashboard/instructors/:id',
        'POST   /api/dashboard/instructors',
        'PATCH  /api/dashboard/instructors/:id',
        'DELETE /api/dashboard/instructors/:id',
        'POST   /api/dashboard/instructors/:id/invite',
        'GET    /api/invites/:token',
        'POST   /api/invites/:token/accept',
        'GET    /api/programs',
        'GET    /api/dashboard/programs',
        'POST   /api/dashboard/programs',
        'PATCH  /api/dashboard/programs/:id',
        'DELETE /api/dashboard/programs/:id',
        'POST   /api/dashboard/program-images',
        'GET    /api/program-images/:file',
        'GET    /api/dashboard/fee-plans',
        'PUT    /api/dashboard/fee-plans/:programId',
        'GET    /api/dashboard/fee-payments',
        'PATCH  /api/dashboard/fee-payments/:id/approve',
        'PATCH  /api/dashboard/fee-payments/:id/reject',
        'PATCH  /api/dashboard/fee-payments/:id/restore',
        'GET    /api/dashboard/fee-payments/:id/receipt',
        'GET    /api/dashboard/fee-students',
        'GET    /api/dashboard/attendance-qr',
        'POST   /api/dashboard/attendance-qr',
        'POST   /api/dashboard/attendance-qr/deactivate',
        'PUT    /api/dashboard/attendance-settings',
        'GET    /api/dashboard/attendance-check-ins',
        'GET    /api/student/attendance/today',
        'POST   /api/student/attendance/check-in',
        'GET    /api/attendance/matrix',
        'GET    /api/dashboard/certificates',
        'POST   /api/dashboard/certificates',
        'POST   /api/dashboard/certificates/:number/revoke',
        'POST   /api/dashboard/certificates/:number/reissue',
        'POST   /api/dashboard/certificates/:number/activity',
        'GET    /api/student/certificates',
        'POST   /api/student/certificates/:number/activity',
        'GET    /api/public/certificates/:token',
        'POST   /api/attendance/matrix/mark',
        'GET    /api/student/me',
        'GET    /api/student/assessments',
        'GET    /api/student/photo',
        'POST   /api/student/photo',
        'DELETE /api/student/photo',
        'GET    /api/instructor/students',
        'GET    /api/instructor/assessments',
        'POST   /api/instructor/assessments',
        'PATCH  /api/instructor/assessments/:id',
        'DELETE /api/instructor/assessments/:id',
        'GET    /api/student/fees',
        'POST   /api/student/fees',
        'GET    /api/student/fees/:id/receipt',
        'GET    /api/payment-accounts',
        'GET    /api/dashboard/payment-accounts',
        'POST   /api/dashboard/payment-accounts',
        'PATCH  /api/dashboard/payment-accounts/:id',
        'DELETE /api/dashboard/payment-accounts/:id',
        'POST   /api/chat',
        'POST   /api/chat/stream',
    ],
]));
