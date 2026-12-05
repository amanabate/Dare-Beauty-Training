<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ProgramResource;
use App\Models\Program;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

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
            'image' => ['nullable', 'url:http,https', 'max:2048'],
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
