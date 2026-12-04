<?php

namespace App\Services;

use RuntimeException;

class GroqException extends RuntimeException
{
    public function __construct(string $message, public readonly int $status)
    {
        parent::__construct($message);
    }

    /** The message shown to users, as before. */
    public function userMessage(): string
    {
        return match (true) {
            $this->status === 401 => 'AI service authentication failed. Check GROQ_API_KEY.',
            $this->status === 429 => 'Rate limit reached. Please wait a moment and try again.',
            default => 'Failed to get AI response. Please try again.',
        };
    }
}
