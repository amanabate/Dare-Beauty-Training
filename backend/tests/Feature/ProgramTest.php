<?php

namespace Tests\Feature;

use App\Models\Program;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProgramTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
        $this->admin = User::find('usr-001');
    }

    private function newProgram(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Bridal Makeup Masterclass',
            'amharicName' => 'የሙሽራ ሜካፕ',
            'category' => 'makeup',
            'duration' => '3 Months',
            'durationOptions' => ['3 Months (Intensive)'],
            'description' => 'Bridal and event makeup from skin prep to long-wear finishing.',
            'skills' => ['Skin prep', 'Airbrush basics'],
            'trainingUnits' => ['Skin Prep', 'Long-wear Techniques'],
            'certification' => 'Certificate in Bridal Makeup',
            'fee' => 9500,
            'instructor' => 'Marta Assefa',
            'image' => 'https://images.example.com/bridal.jpg',
        ], $overrides);
    }

    public function test_public_list_returns_seeded_programs_in_landing_page_shape(): void
    {
        $response = $this->getJson('/api/programs')
            ->assertOk()
            ->assertJsonCount(7, 'data')
            ->assertJsonPath('data.0.id', 'hair-dressing')
            ->assertJsonPath('data.0.fee', 8500)
            ->assertJsonPath('data.0.popular', true);

        $this->assertNotEmpty($response->json('data.0.trainingUnits'));
        $this->assertNotEmpty($response->json('data.0.amharicName'));
    }

    public function test_hidden_programs_are_not_public_but_admin_still_sees_them(): void
    {
        Program::whereKey('hair-waxing')->update(['status' => 'Hidden']);

        $this->getJson('/api/programs')->assertJsonCount(6, 'data');
        $this->getJson('/api/dashboard/programs', $this->bearer($this->admin))->assertOk()->assertJsonCount(7, 'data');
    }

    public function test_admin_creates_a_program_that_appears_on_the_public_list(): void
    {
        $this->postJson('/api/dashboard/programs', $this->newProgram(), $this->bearer($this->admin))
            ->assertCreated()
            ->assertJsonPath('data.id', 'bridal-makeup-masterclass')
            ->assertJsonPath('data.status', 'Active')
            ->assertJsonPath('data.fee', 9500);

        $ids = collect($this->getJson('/api/programs')->json('data'))->pluck('id');
        $this->assertSame('bridal-makeup-masterclass', $ids->last());
        $this->assertCount(8, $ids);
    }

    public function test_slug_ids_stay_unique(): void
    {
        $this->assertSame('hair-dressing-2', Program::uniqueIdFor('Hair Dressing'));
    }

    public function test_validation_rejects_bad_input(): void
    {
        $this->postJson('/api/dashboard/programs', ['name' => ''], $this->bearer($this->admin))
            ->assertStatus(400)
            ->assertJsonValidationErrors(['name', 'category', 'duration', 'description']);

        $this->postJson('/api/dashboard/programs', $this->newProgram(['category' => 'tattoo', 'image' => 'javascript:alert(1)']), $this->bearer($this->admin))
            ->assertStatus(400)
            ->assertJsonValidationErrors(['category', 'image']);

        $this->postJson('/api/dashboard/programs', $this->newProgram(['name' => 'Hair Dressing & Styling']), $this->bearer($this->admin))
            ->assertStatus(400)
            ->assertJsonValidationErrors(['name']);
    }

    public function test_admin_updates_hides_and_deletes_a_program(): void
    {
        $this->patchJson('/api/dashboard/programs/nail-technology', ['fee' => 6500, 'status' => 'Hidden'], $this->bearer($this->admin))
            ->assertOk()
            ->assertJsonPath('data.fee', 6500)
            ->assertJsonPath('data.status', 'Hidden')
            ->assertJsonPath('data.name', 'Nail Technology & Nail Art');

        $this->assertNotContains('nail-technology', collect($this->getJson('/api/programs')->json('data'))->pluck('id'));

        $this->deleteJson('/api/dashboard/programs/nail-technology', [], $this->bearer($this->admin))
            ->assertOk()
            ->assertJsonPath('id', 'nail-technology');
        $this->assertDatabaseMissing('programs', ['id' => 'nail-technology']);
    }

    public function test_only_admins_can_manage_programs(): void
    {
        $this->postJson('/api/dashboard/programs', $this->newProgram())->assertStatus(401);
        $this->postJson('/api/dashboard/programs', $this->newProgram(), $this->bearer(User::find('usr-002')))->assertStatus(403);
        $this->patchJson('/api/dashboard/programs/barbering', ['fee' => 1], $this->bearer(User::find('usr-003')))->assertStatus(403);
        $this->deleteJson('/api/dashboard/programs/barbering')->assertStatus(401);
        $this->getJson('/api/dashboard/programs', $this->bearer(User::find('usr-002')))->assertStatus(403);
    }
}
