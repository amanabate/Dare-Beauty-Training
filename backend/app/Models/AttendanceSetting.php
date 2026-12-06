<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/** The institute's QR attendance settings (a single row). */
class AttendanceSetting extends Model
{
    protected $fillable = [
        'latitude', 'longitude', 'radius_m', 'max_accuracy_m', 'max_location_age_s', 'timezone',
        'check_in_opens', 'check_in_closes', 'late_after', 'check_in_days', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'radius_m' => 'integer',
            'max_accuracy_m' => 'integer',
            'max_location_age_s' => 'integer',
            'check_in_days' => 'array',
        ];
    }

    public static function current(): self
    {
        return static::firstOrCreate(['id' => 1], ['check_in_days' => [1, 2, 3, 4, 5, 6]]);
    }

    /** The admin has set the institute's GPS point. */
    public function isConfigured(): bool
    {
        return $this->latitude !== null && $this->longitude !== null;
    }

    /** Now, in the institute's time zone. */
    public function localNow(): Carbon
    {
        return now()->setTimezone($this->timezone ?: 'Africa/Addis_Ababa');
    }

    /** Whether check-in is open at $at (institute time): an allowed weekday, between the opening and closing times. */
    public function isOpenAt(Carbon $at): bool
    {
        $days = $this->check_in_days ?: [1, 2, 3, 4, 5, 6, 7];
        if (! in_array($at->isoWeekday(), $days, true)) {
            return false;
        }
        $time = $at->format('H:i');

        return $time >= $this->check_in_opens && $time <= $this->check_in_closes;
    }

    public function isLateAt(Carbon $at): bool
    {
        return $this->late_after !== null && $at->format('H:i') > $this->late_after;
    }

    public function toApi(): array
    {
        return [
            'latitude' => $this->latitude,
            'longitude' => $this->longitude,
            'radiusM' => $this->radius_m,
            'maxAccuracyM' => $this->max_accuracy_m,
            'maxLocationAgeS' => $this->max_location_age_s,
            'timezone' => $this->timezone,
            'checkInOpens' => $this->check_in_opens,
            'checkInCloses' => $this->check_in_closes,
            'lateAfter' => $this->late_after,
            'checkInDays' => $this->check_in_days ?: [],
            'configured' => $this->isConfigured(),
            'updatedAt' => $this->updated_at?->toIso8601String(),
        ];
    }
}
