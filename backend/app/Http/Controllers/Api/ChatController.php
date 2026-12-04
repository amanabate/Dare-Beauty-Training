<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\GroqChatService;
use App\Services\GroqException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class ChatController extends Controller
{
    public function __construct(private readonly GroqChatService $groq) {}

    /** POST /api/chat → { reply, model, latencyMs } */
    public function reply(Request $request): JsonResponse
    {
        $start = microtime(true);
        [$message, $history, $lang] = $this->parse($request);

        try {
            $result = $this->groq->complete($message, $history, $lang);
        } catch (Throwable $e) {
            Log::error('[chat /]', ['error' => $e->getMessage()]);
            $groqError = $e instanceof GroqException ? $e : new GroqException($e->getMessage(), 500);

            return response()->json(
                ['error' => $groqError->userMessage()],
                match ($groqError->status) { 401 => 502, 429 => 429, default => 500 },
            );
        }

        return response()->json([
            'reply' => $result['reply'],
            'model' => $result['model'],
            'latencyMs' => (int) round((microtime(true) - $start) * 1000),
        ]);
    }

    /**
     * POST /api/chat/stream → text/event-stream
     *   data: {"token":"..."}   one per Groq delta
     *   data: [DONE]            end of stream
     *   data: {"error":"..."}   sent before closing on error
     */
    public function stream(Request $request): StreamedResponse
    {
        [$message, $history, $lang] = $this->parse($request);

        return response()->stream(function () use ($message, $history, $lang) {
            $send = function (string $data) {
                echo "data: {$data}\n\n";
                if (ob_get_level() > 0) {
                    ob_flush();
                }
                flush();
            };

            try {
                foreach ($this->groq->stream($message, $history, $lang) as $token) {
                    if (connection_aborted()) {
                        return;
                    }
                    $send(json_encode(['token' => $token], JSON_UNESCAPED_UNICODE));
                }
                $send('[DONE]');
            } catch (Throwable $e) {
                Log::error('[chat /stream]', ['error' => $e->getMessage()]);
                $groqError = $e instanceof GroqException ? $e : new GroqException($e->getMessage(), 500);
                $send(json_encode(['error' => $groqError->userMessage()], JSON_UNESCAPED_UNICODE));
            }
        }, 200, [
            'Content-Type' => 'text/event-stream; charset=utf-8',
            'Cache-Control' => 'no-cache, no-transform',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    /** @return array{0: string, 1: list<array{role: string, content: string}>, 2: string} */
    private function parse(Request $request): array
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:2000'],
            'history' => ['sometimes', 'nullable', 'array'],
            'role' => ['sometimes', 'nullable', 'string', 'max:50'],
            'lang' => ['sometimes', 'nullable'],
        ], [
            'message.required' => 'Message is required.',
            'message.string' => 'Message is required.',
            'message.max' => 'Message too long (max 2000 characters).',
        ]);

        // Keep the last 10 turns, and only real user/assistant turns: a client must not
        // be able to inject "system" messages.
        $history = collect($data['history'] ?? [])
            ->filter(fn ($h) => is_array($h)
                && in_array($h['role'] ?? null, ['user', 'assistant'], true)
                && is_string($h['content'] ?? null))
            ->map(fn ($h) => ['role' => $h['role'], 'content' => mb_substr($h['content'], 0, 4000)])
            ->values()
            ->slice(-10)
            ->values()
            ->all();

        $lang = in_array($data['lang'] ?? null, ['en', 'om', 'am'], true) ? $data['lang'] : 'en';

        return [trim($data['message']), $history, $lang];
    }
}
