<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** Same shape as the frontend's PaymentAccount type. */
class PaymentAccountResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'shortName' => $this->short_name,
            'type' => $this->type,
            'color' => $this->color,
            'logo' => $this->logo,
            'accountName' => $this->account_name,
            'accountNumber' => $this->account_number,
            'status' => $this->status,
            'sortOrder' => $this->sort_order,
        ];
    }
}
