<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\StudentIdCard;
use App\Services\StudentIdCards;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Student ID cards in the admin Students section: every student's active card, card history,
 * regeneration, print / download tracking, and the student photos printed on the cards.
 * The card itself is drawn in the browser from these records.
 */
class StudentIdCardController extends Controller
{
    /** Student photos are private (local disk): only staff can see them. */
    private const PHOTO_DIR = 'student-photos';

    public function __construct(private StudentIdCards $cards) {}

    /** GET /api/dashboard/id-cards — every student with their active card. */
    public function index(Request $request): JsonResponse
    {
        // Students whose card failed to generate (or who predate ID cards) get one now.
        try {
            $this->cards->ensureMissing();
        } catch (\Throwable $e) {
            Log::warning('Missing ID cards could not be issued; will retry.', ['error' => $e->getMessage()]);
        }

        $students = Student::with(['activeIdCard.issuer', 'program'])->withCount('idCards')->orderBy('id')->get();

        return response()->json([
            'data' => $students->map(fn (Student $s) => $this->row($s))->values(),
            'summary' => [
                'students' => $students->count(),
                'issued' => $students->filter(fn (Student $s) => $s->activeIdCard)->count(),
                'missing' => $students->filter(fn (Student $s) => ! $s->activeIdCard)->count(),
                'printed' => $students->filter(fn (Student $s) => ($s->activeIdCard?->print_count ?? 0) > 0)->count(),
                'outdated' => $students->filter(fn (Student $s) => $s->activeIdCard?->isOutdatedFor($s))->count(),
            ],
        ]);
    }

    /** GET /api/dashboard/id-cards/{student}/history — every card the student was issued. */
    public function history(Student $student): JsonResponse
    {
        $cards = $student->idCards()->with(['issuer', 'replacer'])->orderByDesc('version')->get();

        return response()->json(['data' => $cards->map(fn (StudentIdCard $c) => $c->toApi($student))->values()]);
    }

    /** POST /api/dashboard/id-cards/{student}/regenerate — optional "reason". */
    public function regenerate(Request $request, Student $student): JsonResponse
    {
        $data = $request->validate(['reason' => ['nullable', 'string', 'max:255']]);
        $card = $this->cards->regenerate($student, $request->user(), $data['reason'] ?? null);

        return response()->json([
            'message' => "New ID card {$card->id} issued to {$student->name}. The previous card is no longer valid.",
            'data' => $this->row($student->refresh()->load(['activeIdCard.issuer', 'program'])->loadCount('idCards')),
        ]);
    }

    /** POST /api/dashboard/id-cards/generate-missing — retry every missing card now. */
    public function generateMissing(): JsonResponse
    {
        $issued = $this->cards->ensureMissing();

        return response()->json([
            'issued' => $issued,
            'message' => $issued ? "Issued {$issued} missing ID card(s)." : 'Every student already has an ID card.',
        ]);
    }

    /** POST /api/dashboard/id-cards/activity — { cards: [card numbers], action: print|download }. */
    public function activity(Request $request): JsonResponse
    {
        $data = $request->validate([
            'cards' => ['required', 'array', 'min:1', 'max:500'],
            'cards.*' => ['string', 'max:24'],
            'action' => ['required', 'in:print,download'],
        ]);
        [$count, $at] = $data['action'] === 'print' ? ['print_count', 'last_printed_at'] : ['download_count', 'last_downloaded_at'];

        $updated = StudentIdCard::whereIn('id', array_unique($data['cards']))
            ->where('status', StudentIdCard::STATUS_ACTIVE)
            ->get()
            ->each(fn (StudentIdCard $c) => $c->forceFill([$count => $c->{$count} + 1, $at => now()])->save())
            ->count();

        return response()->json(['updated' => $updated]);
    }

    /** POST /api/dashboard/students/{student}/photo — multipart "photo" (JPG/PNG/WebP, ≤ 3 MB). */
    public function uploadPhoto(Request $request, Student $student): JsonResponse
    {
        $this->storePhoto($request, $student);

        return response()->json(['message' => 'Photo saved. It now shows on the ID card.', 'hasPhoto' => true]);
    }

    /** POST /api/student/photo — the student's own profile photo, which is also the photo on their ID card. */
    public function uploadMyPhoto(Request $request): JsonResponse
    {
        $this->storePhoto($request, $student = $this->ownStudent($request));

        return response()->json(['message' => 'Your photo is saved. It is also the photo on your student ID card.', 'hasPhoto' => (bool) $student->photo_path]);
    }

    /** GET /api/student/photo */
    public function myPhoto(Request $request): StreamedResponse|JsonResponse
    {
        return $this->photo($this->ownStudent($request));
    }

    /** DELETE /api/student/photo */
    public function deleteMyPhoto(Request $request): JsonResponse
    {
        return $this->deletePhoto($this->ownStudent($request));
    }

    private function ownStudent(Request $request): Student
    {
        $student = Student::where('user_id', $request->user()->id)->first();
        if (! $student) {
            abort(response()->json(['error' => 'Your account is not linked to a student record yet. Please contact the office.'], 404));
        }

        return $student;
    }

    /** Validates and saves the uploaded "photo", replacing the student's previous one. */
    private function storePhoto(Request $request, Student $student): void
    {
        $request->validate([
            'photo' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:3072'],
        ], [
            'photo.required' => 'Choose a photo to upload.',
            'photo.image' => 'The file must be a photo (JPG, PNG or WebP).',
            'photo.mimes' => 'The file must be a photo (JPG, PNG or WebP).',
            'photo.max' => 'The photo must be 3 MB or smaller.',
        ]);

        $file = $request->file('photo');
        $path = $file->storeAs(self::PHOTO_DIR, $student->id.'-'.Str::random(12).'.'.$file->extension(), 'local');
        $old = $student->photo_path;
        $student->update(['photo_path' => $path]);
        if ($old && $old !== $path) {
            Storage::disk('local')->delete($old);
        }
    }

    /** DELETE /api/dashboard/students/{student}/photo */
    public function deletePhoto(Student $student): JsonResponse
    {
        if ($student->photo_path) {
            Storage::disk('local')->delete($student->photo_path);
            $student->update(['photo_path' => null]);
        }

        return response()->json(['message' => 'Photo removed.', 'hasPhoto' => false]);
    }

    /** GET /api/dashboard/students/{student}/photo */
    public function photo(Student $student): StreamedResponse|JsonResponse
    {
        if (! $student->photo_path || ! Storage::disk('local')->exists($student->photo_path)) {
            return response()->json(['error' => 'This student has no photo.'], 404);
        }

        return Storage::disk('local')->response($student->photo_path, null, [
            'Cache-Control' => 'private, max-age=3600',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function row(Student $s): array
    {
        $card = $s->activeIdCard;

        return [
            'student' => [
                'id' => $s->id,
                'name' => $s->name,
                'gender' => $s->gender,
                'program' => $s->program?->name ?? $s->course,
                'duration' => $s->duration,
                'status' => $s->status,
                'phone' => $s->phone,
                'regDate' => $s->reg_date?->toDateString(),
                'hasPhoto' => (bool) $s->photo_path,
                // Changes whenever the photo is replaced, so the admin's screen fetches the new one.
                'photoKey' => $s->photo_path ? substr(sha1($s->photo_path), 0, 12) : null,
            ],
            'card' => $card?->toApi($s),
            'cardsIssued' => (int) ($s->id_cards_count ?? 0),
        ];
    }
}
