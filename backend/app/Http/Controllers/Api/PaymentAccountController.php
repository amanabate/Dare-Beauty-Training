<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentAccountResource;
use App\Models\PaymentAccount;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PaymentAccountController extends Controller
{
    /** Request key → column. */
    private const FIELDS = [
        'name' => 'name',
        'shortName' => 'short_name',
        'type' => 'type',
        'color' => 'color',
        'logo' => 'logo',
        'accountName' => 'account_name',
        'accountNumber' => 'account_number',
        'status' => 'status',
        'sortOrder' => 'sort_order',
    ];

    /**
     * A logo is a file in the app (/images/...), an https URL, or an uploaded PNG, JPEG or WebP
     * as a data URL (the admin page shrinks uploads to 128px, so they stay small). No SVG:
     * it can carry script.
     */
    private const LOGO_PATTERN = '#^(/images/[A-Za-z0-9_\-/.]+|https://\S+|data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$#';

    /** GET /api/payment-accounts — public: the options shown on the application form. */
    public function index(Request $request): JsonResponse
    {
        $accounts = PaymentAccount::visible()->ordered()->get();

        return response()->json(['data' => PaymentAccountResource::collection($accounts)->resolve($request)]);
    }

    /** GET /api/dashboard/payment-accounts — admin: every account, hidden ones included. */
    public function adminIndex(Request $request): JsonResponse
    {
        $accounts = PaymentAccount::ordered()->get();

        return response()->json(['data' => PaymentAccountResource::collection($accounts)->resolve($request)]);
    }

    /** POST /api/dashboard/payment-accounts */
    public function store(Request $request): JsonResponse
    {
        $data = $this->toColumns($request->validate($this->rules(), $this->messages()));
        $data['id'] = PaymentAccount::uniqueIdFor($data['name']);
        $data['sort_order'] ??= (int) PaymentAccount::max('sort_order') + 10;

        $account = PaymentAccount::create($data);

        return response()->json([
            'data' => (new PaymentAccountResource($account->refresh()))->resolve($request),
            'message' => 'Payment option added.',
        ], 201);
    }

    /** PATCH /api/dashboard/payment-accounts/{id} */
    public function update(Request $request, PaymentAccount $paymentAccount): JsonResponse
    {
        $paymentAccount->update($this->toColumns($request->validate($this->rules($paymentAccount), $this->messages())));

        return response()->json([
            'data' => (new PaymentAccountResource($paymentAccount->refresh()))->resolve($request),
            'message' => 'Payment option updated.',
        ]);
    }

    /** DELETE /api/dashboard/payment-accounts/{id} */
    public function destroy(PaymentAccount $paymentAccount): JsonResponse
    {
        $paymentAccount->delete();

        return response()->json(['id' => $paymentAccount->id, 'message' => 'Payment option deleted.']);
    }

    private function rules(?PaymentAccount $account = null): array
    {
        $required = $account ? 'sometimes' : 'required';

        return [
            'name' => [$required, 'string', 'max:120', Rule::unique('payment_accounts', 'name')->ignore($account?->id)],
            'shortName' => [$required, 'string', 'max:40'],
            'type' => [$required, Rule::in(['bank', 'mobile'])],
            'color' => ['sometimes', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'logo' => ['nullable', 'string', 'max:300000', 'regex:'.self::LOGO_PATTERN],
            'accountName' => [$required, 'string', 'max:255'],
            'accountNumber' => [$required, 'string', 'max:60', 'regex:/^[0-9][0-9 \-]*[0-9]$/'],
            'status' => ['sometimes', Rule::in(['Active', 'Hidden'])],
            'sortOrder' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ];
    }

    private function messages(): array
    {
        return [
            'name.unique' => 'There is already a payment option with this name.',
            'accountNumber.regex' => 'The account number can only contain digits, spaces and dashes.',
            'color.regex' => 'The colour must look like #1B3F8B.',
            'logo.regex' => 'The logo must be a PNG, JPEG or WebP image.',
            'logo.max' => 'The logo image is too large.',
        ];
    }

    private function toColumns(array $validated): array
    {
        $columns = [];
        foreach ($validated as $key => $value) {
            if (array_key_exists($key, self::FIELDS)) {
                $columns[self::FIELDS[$key]] = $value;
            }
        }

        return $columns;
    }
}
