<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\InstructorResource;
use App\Models\Instructor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InstructorController extends Controller
{
    /** GET /api/dashboard/instructors */
    public function index(Request $request): JsonResponse
    {
        $instructors = Instructor::withCount('students')->orderBy('id')->get();

        return response()->json(['data' => InstructorResource::collection($instructors)->resolve($request)]);
    }

    /** GET /api/dashboard/instructors/{id} */
    public function show(Request $request, Instructor $instructor): JsonResponse
    {
        return response()->json(['data' => (new InstructorResource($instructor->loadCount('students')))->resolve($request)]);
    }
}
