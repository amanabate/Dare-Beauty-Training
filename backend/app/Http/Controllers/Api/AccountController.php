<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\User;
use Illuminate\Http\JsonResponse;

class AccountController extends Controller
{
    /**
     * GET /api/dashboard/accounts — people who created an account and are not students yet
     * (role Applicant), newest first, with whether they have sent an application.
     */
    public function applicants(): JsonResponse
    {
        $applications = Application::query()->get(['id', 'phone', 'email', 'status']);
        $byPhone = $applications->groupBy(fn ($a) => User::phoneKey($a->phone));
        $byEmail = $applications->filter(fn ($a) => $a->email)->groupBy(fn ($a) => strtolower($a->email));

        $users = User::where('role', User::ROLE_APPLICANT)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->get()
            ->map(function (User $u) use ($byPhone, $byEmail) {
                $app = ($u->phone_key ? $byPhone->get($u->phone_key)?->first() : null)
                    ?? ($u->email ? $byEmail->get(strtolower($u->email))?->first() : null);

                return [
                    'id' => $u->id,
                    'fullName' => $u->full_name,
                    'phone' => $u->phone,
                    'email' => $u->email,
                    'joinedDate' => $u->joined_date?->toDateString() ?? $u->created_at?->toDateString(),
                    'applicationId' => $app?->id,
                    'applicationStatus' => $app?->status,
                ];
            });

        return response()->json(['data' => $users->values()]);
    }
}
