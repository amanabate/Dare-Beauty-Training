<?php

namespace App\Services;

use Generator;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/**
 * Talks to Groq's OpenAI-compatible chat completions API, with the same model,
 * sampling settings, system prompt and Afaan Oromo few-shot turns as before.
 */
class GroqChatService
{
    private const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

    /**
     * @param  list<array{role: string, content: string}>  $history
     * @return array{reply: string, model: string}
     *
     * @throws GroqException
     */
    public function complete(string $message, array $history, string $lang): array
    {
        $response = $this->request($message, $history, $lang, stream: false);
        $this->throwIfFailed($response);

        $json = $response->json();

        return [
            'reply' => trim((string) ($json['choices'][0]['message']['content'] ?? '')) ?: 'No response from AI.',
            'model' => (string) ($json['model'] ?? config('services.groq.model')),
        ];
    }

    /**
     * Yields content tokens as Groq produces them.
     *
     * @param  list<array{role: string, content: string}>  $history
     * @return Generator<int, string>
     *
     * @throws GroqException
     */
    public function stream(string $message, array $history, string $lang): Generator
    {
        $response = $this->request($message, $history, $lang, stream: true);
        $this->throwIfFailed($response);

        $body = $response->toPsrResponse()->getBody();
        $buffer = '';

        while (! $body->eof()) {
            $buffer .= $body->read(8192);

            while (($pos = strpos($buffer, "\n")) !== false) {
                $line = trim(substr($buffer, 0, $pos));
                $buffer = substr($buffer, $pos + 1);

                if (! str_starts_with($line, 'data:')) {
                    continue;
                }
                $data = trim(substr($line, 5));
                if ($data === '[DONE]') {
                    return;
                }

                $token = json_decode($data, true)['choices'][0]['delta']['content'] ?? null;
                if (is_string($token) && $token !== '') {
                    yield $token;
                }
            }
        }
    }

    private function request(string $message, array $history, string $lang, bool $stream): Response
    {
        $apiKey = config('services.groq.key');
        if (! $apiKey) {
            throw new GroqException('GROQ_API_KEY is not set in backend/.env', 500);
        }

        return Http::withToken($apiKey)
            ->acceptJson()
            ->connectTimeout(10)
            ->timeout(120)
            ->withOptions(['stream' => $stream])
            ->post(self::ENDPOINT, [
                'model' => config('services.groq.model'),
                'messages' => $this->buildMessages($message, $history, $lang),
                'max_tokens' => 1024,
                'temperature' => 0.6,
                'top_p' => 0.9,
                'stream' => $stream,
            ]);
    }

    private function throwIfFailed(Response $response): void
    {
        if ($response->successful()) {
            return;
        }

        $body = null;
        try {
            $body = (string) $response->toPsrResponse()->getBody();
        } catch (\Throwable) {
            // ignore unreadable error bodies
        }

        throw new GroqException('Groq API error '.$response->status().': '.$body, $response->status());
    }

    /** @return list<array{role: string, content: string}> */
    public function buildMessages(string $message, array $history, string $lang): array
    {
        $fewShot = $lang === 'om' ? $this->oromoFewShot() : [];

        return [
            ['role' => 'system', 'content' => $this->systemPrompt()],
            ...$fewShot,
            ...$history,
            ['role' => 'user', 'content' => $this->langPrefix($lang).$message],
        ];
    }

    /** Language-reinforcement prefix injected into the last user turn. */
    private function langPrefix(string $lang): string
    {
        return match ($lang) {
            'om' => "[RESPOND ONLY IN AFAAN OROMO USING LATIN SCRIPT. DO NOT USE ETHIOPIC/AMHARIC CHARACTERS.]\n",
            'am' => "[RESPOND ONLY IN AMHARIC USING ETHIOPIC SCRIPT.]\n",
            default => '',
        };
    }

    private function systemPrompt(): string
    {
        return once(fn () => file_get_contents(resource_path('prompts/chat-system.txt')));
    }

    /** @return list<array{role: string, content: string}> */
    private function oromoFewShot(): array
    {
        return once(fn () => json_decode(
            file_get_contents(resource_path('prompts/chat-oromo-few-shot.json')),
            true,
            flags: JSON_THROW_ON_ERROR,
        ));
    }
}
