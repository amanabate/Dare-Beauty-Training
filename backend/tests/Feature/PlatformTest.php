<?php

namespace Tests\Feature;

use Tests\TestCase;

class PlatformTest extends TestCase
{
    public function test_health_endpoint(): void
    {
        $this->getJson('/api/health')
            ->assertOk()
            ->assertJson(['status' => 'ok', 'service' => 'Dare Beauty Training Institute API'])
            ->assertJsonStructure(['timestamp', 'routes']);
    }

    public function test_cors_allows_the_frontend_origin_with_credentials(): void
    {
        $this->call('OPTIONS', '/api/auth/signin', [], [], [], [
            'HTTP_ORIGIN' => 'http://localhost:3000',
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
            'HTTP_ACCESS_CONTROL_REQUEST_HEADERS' => 'content-type,authorization',
        ])->assertNoContent()
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:3000')
            ->assertHeader('Access-Control-Allow-Credentials', 'true');
    }

    public function test_cors_rejects_other_origins(): void
    {
        $response = $this->call('OPTIONS', '/api/auth/signin', [], [], [], [
            'HTTP_ORIGIN' => 'https://evil.example',
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
        ]);
        $this->assertNotSame('https://evil.example', $response->headers->get('Access-Control-Allow-Origin'));
    }

    public function test_unknown_api_routes_return_json_404(): void
    {
        $this->getJson('/api/nope')->assertStatus(404)->assertExactJson(['error' => 'Not found.']);
    }
}
