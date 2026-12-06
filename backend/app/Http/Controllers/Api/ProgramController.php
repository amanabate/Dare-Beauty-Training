<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProgramResource;
use App\Models\Program;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ProgramController extends Controller
{
    /** Request key → column. */
    private const FIELDS = [
        'name' => 'name',
        'amharicName' => 'amharic_name',
        'oromoName' => 'oromo_name',
        'category' => 'category',
        'duration' => 'duration',
        'durationOptions' => 'duration_options',
        'description' => 'description',
        'amharicDescription' => 'amharic_description',
        'oromoDescription' => 'oromo_description',
        'image' => 'image',
        'skills' => 'skills',
        'amharicSkills' => 'amharic_skills',
        'oromoSkills' => 'oromo_skills',
        'trainingUnits' => 'training_units',
        'certification' => 'certification',
        'fee' => 'fee',
        'instructor' => 'instructor',
        'popular' => 'popular',
        'status' => 'status',
        'sortOrder' => 'sort_order',
    ];

    /** Where uploaded program photos are kept (public disk) and the URL they are served from. */
    private const IMAGE_DIR = 'program-images';

    private const IMAGE_URL = '/api/program-images/';

    public const CATEGORIES = ['hair', 'barber', 'makeup', 'nails', 'therapy', 'lashes', 'waxing'];

    /** GET /api/programs — public: what the landing page and application form show. */
    public function index(Request $request): JsonResponse
    {
        $programs = Program::visible()->ordered()->get();

        return response()->json(['data' => ProgramResource::collection($programs)->resolve($request)]);
    }

    /** GET /api/dashboard/programs — admin: every program, hidden ones included. */
    public function adminIndex(Request $request): JsonResponse
    {
        $programs = Program::ordered()->get();

        return response()->json(['data' => ProgramResource::collection($programs)->resolve($request)]);
    }

    /** POST /api/dashboard/programs */
    public function store(Request $request): JsonResponse
    {
        $data = $this->toColumns($request->validate($this->rules()));
        $data['id'] = Program::uniqueIdFor($data['name']);
        $data['sort_order'] ??= (int) Program::max('sort_order') + 10;

        $program = Program::create($data);

        return response()->json([
            'data' => (new ProgramResource($program->refresh()))->resolve($request),
            'message' => 'Program created.',
        ], 201);
    }

    /** PATCH /api/dashboard/programs/{id} */
    public function update(Request $request, Program $program): JsonResponse
    {
        $program->update($this->toColumns($request->validate($this->rules($program))));

        return response()->json([
            'data' => (new ProgramResource($program->refresh()))->resolve($request),
            'message' => 'Program updated.',
        ]);
    }

    /** DELETE /api/dashboard/programs/{id} */
    public function destroy(Program $program): JsonResponse
    {
        $program->delete();

        return response()->json(['id' => $program->id, 'message' => 'Program deleted.']);
    }

    /** POST /api/dashboard/program-images — admin uploads a program photo (≤ 5 MB) → { url }. */
    public function uploadImage(Request $request): JsonResponse
    {
        $request->validate([
            'image' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ], [
            'image.required' => 'Choose a photo to upload.',
            'image.image' => 'The file must be a photo (JPG, PNG or WebP).',
            'image.mimes' => 'The file must be a photo (JPG, PNG or WebP).',
            'image.max' => 'The photo must be 5 MB or smaller.',
        ]);

        $file = $request->file('image');
        $name = now()->format('Ymd').'-'.Str::lower(Str::random(16)).'.'.$file->extension();
        $file->storeAs(self::IMAGE_DIR, $name, 'public');

        return response()->json(['url' => self::IMAGE_URL.$name], 201);
    }

    /** GET /api/program-images/{file} — public: the website shows these photos. */
    public function showImage(string $file): StreamedResponse|JsonResponse
    {
        $path = self::IMAGE_DIR.'/'.$file;
        if (! preg_match('/^[A-Za-z0-9._-]+$/', $file) || ! Storage::disk('public')->exists($path)) {
            return response()->json(['error' => 'Image not found.'], 404);
        }

        return Storage::disk('public')->response($path, null, ['Cache-Control' => 'public, max-age=31536000, immutable']);
    }

    private function rules(?Program $program = null): array
    {
        $required = $program ? 'sometimes' : 'required';
        $list = fn () => ['sometimes', 'array', 'max:30'];

        return [
            'name' => [$required, 'string', 'max:255', Rule::unique('programs', 'name')->ignore($program?->id)],
            'amharicName' => ['nullable', 'string', 'max:255'],
            'oromoName' => ['nullable', 'string', 'max:255'],
            'category' => [$required, Rule::in(self::CATEGORIES)],
            'duration' => [$required, 'string', 'max:60'],
            'durationOptions' => $list(),
            'durationOptions.*' => ['string', 'max:120'],
            'description' => [$required, 'string', 'max:5000'],
            'amharicDescription' => ['nullable', 'string', 'max:5000'],
            'oromoDescription' => ['nullable', 'string', 'max:5000'],
            // A web link, or a photo uploaded with POST /api/dashboard/program-images.
            'image' => ['nullable', 'string', 'max:2048', function (string $attribute, mixed $value, \Closure $fail) {
                $value = (string) $value;
                $uploaded = preg_match('#^'.preg_quote(self::IMAGE_URL, '#').'[A-Za-z0-9._-]+$#', $value) === 1;
                $webLink = filter_var($value, FILTER_VALIDATE_URL) && preg_match('#^https?://#i', $value);
                if (! $uploaded && ! $webLink) {
                    $fail('The image must be an uploaded photo or a web link (http or https).');
                }
            }],
            'skills' => $list(),
            'skills.*' => ['string', 'max:255'],
            'amharicSkills' => $list(),
            'amharicSkills.*' => ['string', 'max:255'],
            'oromoSkills' => $list(),
            'oromoSkills.*' => ['string', 'max:255'],
            'trainingUnits' => $list(),
            'trainingUnits.*' => ['string', 'max:255'],
            'certification' => ['nullable', 'string', 'max:255'],
            'fee' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'instructor' => ['nullable', 'string', 'max:255'],
            'popular' => ['sometimes', 'boolean'],
            'status' => ['sometimes', Rule::in(['Active', 'Hidden'])],
            'sortOrder' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ];
    }

    private function toColumns(array $validated): array
    {
        $columns = [];
        foreach ($validated as $key => $value) {
            if (isset(self::FIELDS[$key])) {
                $columns[self::FIELDS[$key]] = $value;
            }
        }

        return $columns;
    }
}
