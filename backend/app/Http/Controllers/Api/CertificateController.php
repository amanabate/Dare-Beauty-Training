<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Certificate;
use App\Models\Student;
use App\Services\Certificates;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Completion certificates: the admin issues, revokes and reissues them; the student downloads
 * their own; anyone with the QR link can check that one is genuine.
 */
class CertificateController extends Controller
{
    public function __construct(private readonly Certificates $certificates) {}

    /** GET /api/dashboard/certificates — every certificate, and graduates still without one. */
    public function index(): JsonResponse
    {
        $certs = Certificate::with(['issuer:id,full_name', 'revoker:id,full_name'])
            ->orderByDesc('issued_at')->orderByDesc('id')->get();

        $eligible = Student::where('status', 'Graduated')->orderBy('name')->get()
            ->reject(fn (Student $s) => $this->certificates->activeFor($s) !== null)
            ->map(fn (Student $s) => [
                'id' => $s->id,
                'name' => $s->name,
                'program' => $s->course,
                'duration' => $s->duration,
                'competency' => $s->competency,
                'suggestedGrade' => Certificate::gradeFor($s->competency),
                'regDate' => $s->reg_date?->toDateString(),
            ])->values();

        return response()->json([
            'data' => $certs->map->toApi()->values(),
            'eligible' => $eligible,
            'grades' => Certificate::GRADES,
        ]);
    }

    /**
     * POST /api/dashboard/certificates — { studentIds: [...], completionDate, grade? }
     * Issues each student's certificate; a student who is not eligible is reported, not issued.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'studentIds' => ['required', 'array', 'min:1', 'max:200'],
            'studentIds.*' => ['required', 'string', 'distinct'],
            'completionDate' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'grade' => ['nullable', Rule::in(Certificate::GRADES)],
        ], ['completionDate.before_or_equal' => 'The completion date cannot be in the future.']);

        $issued = [];
        $skipped = [];
        $students = Student::whereIn('id', $data['studentIds'])->get()->keyBy('id');
        foreach ($data['studentIds'] as $id) {
            $student = $students[$id] ?? null;
            if (! $student) {
                $skipped[] = ['studentId' => $id, 'message' => 'Student not found.'];

                continue;
            }
            try {
                $issued[] = $this->certificates->issue($student, $request->user(), $data['completionDate'], $data['grade'] ?? null)
                    ->load('issuer:id,full_name')->toApi();
            } catch (ValidationException $e) {
                $skipped[] = ['studentId' => $id, 'message' => collect($e->errors())->flatten()->first()];
            }
        }

        if (! $issued) {
            return response()->json(['error' => $skipped[0]['message'] ?? 'Nothing was issued.', 'skipped' => $skipped], 400);
        }

        return response()->json([
            'message' => count($issued) === 1 ? 'Certificate issued.' : count($issued).' certificates issued.',
            'data' => $issued,
            'skipped' => $skipped,
        ], 201);
    }

    /** POST /api/dashboard/certificates/{certificate}/revoke — { reason } */
    public function revoke(Request $request, Certificate $certificate): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:255']]);
        $this->certificates->revoke($certificate, $request->user(), $data['reason']);

        return response()->json([
            'message' => 'Certificate revoked. Its QR code now shows it is not valid.',
            'data' => $certificate->fresh(['issuer', 'revoker'])->toApi(),
        ]);
    }

    /** POST /api/dashboard/certificates/{certificate}/reissue — { reason?, completionDate?, grade? } */
    public function reissue(Request $request, Certificate $certificate): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
            'completionDate' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
            'grade' => ['nullable', Rule::in(Certificate::GRADES)],
        ]);
        $new = $this->certificates->reissue($certificate, $request->user(), $data['reason'] ?? null, $data['completionDate'] ?? null, $data['grade'] ?? null);

        return response()->json([
            'message' => "Reissued as {$new->id}. The old certificate no longer verifies.",
            'data' => $new->load('issuer:id,full_name')->toApi(),
            'replaced' => $certificate->fresh(['issuer', 'revoker'])->toApi(),
        ], 201);
    }

    /** POST /api/dashboard/certificates/{certificate}/activity — { action: print|download } */
    public function activity(Request $request, Certificate $certificate): JsonResponse
    {
        $data = $request->validate(['action' => ['required', Rule::in(['print', 'download'])]]);
        $this->track($certificate, $data['action']);

        return response()->json(['message' => 'Recorded.']);
    }

    /** GET /api/student/certificates — the signed-in student's valid certificates. */
    public function mine(Request $request): JsonResponse
    {
        $student = Student::where('user_id', $request->user()->id)->first();
        $certs = $student
            ? Certificate::where('student_id', $student->id)->where('status', Certificate::ISSUED)->orderByDesc('issued_at')->get()
            : collect();

        return response()->json([
            'data' => $certs->map->toApi()->values(),
            'graduated' => $student?->status === 'Graduated',
        ]);
    }

    /** POST /api/student/certificates/{certificate}/activity — the holder printed or downloaded it. */
    public function myActivity(Request $request, Certificate $certificate): JsonResponse
    {
        $student = Student::where('user_id', $request->user()->id)->first();
        if (! $student || $certificate->student_id !== $student->id || ! $certificate->isValid()) {
            return response()->json(['error' => 'Certificate not found.'], 404);
        }
        $data = $request->validate(['action' => ['required', Rule::in(['print', 'download'])]]);
        $this->track($certificate, $data['action']);

        return response()->json(['message' => 'Recorded.']);
    }

    /**
     * GET /api/public/certificates/{token} — public verification (the QR code). Unknown tokens
     * and invalid certificates never look valid; nothing beyond the certificate itself is shown.
     */
    public function verify(string $token): JsonResponse
    {
        $certificate = strlen($token) === 40 && ctype_alnum($token)
            ? Certificate::where('verify_token', $token)->first()
            : null;
        if (! $certificate) {
            return response()->json(['status' => 'not_found', 'message' => 'No certificate matches this code.'], 404)
                ->header('Cache-Control', 'no-store');
        }

        return response()->json($certificate->toPublic())->header('Cache-Control', 'no-store');
    }

    private function track(Certificate $certificate, string $action): void
    {
        if ($action === 'print') {
            $certificate->increment('print_count', 1, ['last_printed_at' => now()]);
        } else {
            $certificate->increment('download_count');
        }
    }
}
