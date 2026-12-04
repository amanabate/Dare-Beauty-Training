<?php

namespace App\Models\Concerns;

use Illuminate\Support\Facades\DB;

/**
 * Gives a model human-readable sequential string ids such as REG-2026-009 or APP-8804,
 * the formats the dashboards already display.
 *
 * The model must implement idPrefix() and may override idPadding() / idStart().
 * Callers that create records concurrently should do so inside a transaction;
 * the primary-key constraint is the final guard against duplicates.
 */
trait HasPrefixedSequentialId
{
    protected static function bootHasPrefixedSequentialId(): void
    {
        static::creating(function ($model) {
            if (! $model->getKey()) {
                $model->{$model->getKeyName()} = $model->nextSequentialId();
            }
        });
    }

    public function initializeHasPrefixedSequentialId(): void
    {
        $this->incrementing = false;
        $this->keyType = 'string';
    }

    abstract protected function idPrefix(): string;

    protected function idPadding(): int
    {
        return 3;
    }

    protected function idStart(): int
    {
        return 1;
    }

    public function nextSequentialId(): string
    {
        $prefix = $this->idPrefix();

        $last = DB::table($this->getTable())
            ->where($this->getKeyName(), 'like', $prefix.'%')
            ->lockForUpdate()
            ->pluck($this->getKeyName())
            ->map(fn (string $id) => (int) substr($id, strlen($prefix)))
            ->max();

        $next = $last ? $last + 1 : $this->idStart();

        return $prefix.str_pad((string) $next, $this->idPadding(), '0', STR_PAD_LEFT);
    }
}
