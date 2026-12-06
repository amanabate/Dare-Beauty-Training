<?php

namespace Tests\Feature;

use App\Models\Instructor;
use App\Models\Program;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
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

    public function test_admin_uploads_a_program_photo_and_uses_it(): void
    {
        Storage::fake('public');
        $auth = $this->bearer($this->admin);

        $url = $this->post('/api/dashboard/program-images', ['image' => UploadedFile::fake()->image('bridal.jpg', 800, 600)], $auth + ['Accept' => 'application/json'])
            ->assertCreated()->json('url');
        $this->assertMatchesRegularExpression('#^/api/program-images/\d{8}-[a-z0-9]{16}\.jpg$#', $url);

        // Anyone can see it (the website shows it).
        $this->get($url)->assertOk();
        $this->get('/api/program-images/missing.jpg')->assertNotFound();

        $this->postJson('/api/dashboard/programs', $this->newProgram(['image' => $url]), $auth)
            ->assertCreated()->assertJsonPath('data.image', $url);
        $this->postJson('/api/dashboard/programs', $this->newProgram(['name' => 'Other', 'image' => '/api/other/x.jpg']), $auth)
            ->assertStatus(400)->assertJsonValidationErrors(['image']);
    }

    public function test_only_admins_upload_photos_and_only_photos(): void
    {
        Storage::fake('public');
        $file = fn () => UploadedFile::fake()->image('a.png');
        $this->post('/api/dashboard/program-images', ['image' => $file()], ['Accept' => 'application/json'])->assertStatus(401);
        $this->post('/api/dashboard/program-images', ['image' => $file()], $this->bearer(User::find('usr-002')) + ['Accept' => 'application/json'])->assertStatus(403);
        $this->post('/api/dashboard/program-images', ['image' => UploadedFile::fake()->create('doc.pdf', 10, 'application/pdf')], $this->bearer($this->admin) + ['Accept' => 'application/json'])
            ->assertStatus(400);
    }

    public function test_every_record_uses_the_programs_exact_names_and_follows_a_rename(): void
    {
        foreach (Student::all() as $student) {
            $this->assertSame(Program::find($student->program_id)?->name, $student->course, $student->id);
        }
        foreach (Instructor::all() as $instructor) {
            $this->assertNotNull(Program::where('name', $instructor->course)->first(), $instructor->course);
            foreach ($instructor->subjects as $subject) {
                $this->assertNotNull(Program::where('name', $subject)->first(), $subject);
            }
        }

        Program::find('barbering')->update(['name' => 'Barbering Masterclass']);

        $this->assertSame(['Barbering Masterclass'], Student::where('program_id', 'barbering')->distinct()->pluck('course')->all());
        $this->assertSame('Barbering Masterclass', Instructor::find('INS-102')->course);
        $this->assertSame(['Barbering Masterclass'], Instructor::find('INS-102')->subjects);
    }

    public function test_a_newly_registered_program_is_usable_everywhere(): void
    {
        $id = $this->postJson('/api/dashboard/programs', $this->newProgram(), $this->bearer($this->admin))
            ->assertCreated()->json('data.id');

        // Website and application form
        $this->getJson('/api/programs')->assertJsonFragment(['id' => $id, 'name' => 'Bridal Makeup Masterclass', 'instructor' => 'Marta Assefa']);
        // Students can be registered in it, under its exact name
        $this->postJson('/api/dashboard/students', ['name' => 'New Student', 'course' => 'Bridal Makeup Masterclass', 'duration' => '3 Months'], $this->bearer($this->admin))
            ->assertCreated()->assertJsonPath('data.course', 'Bridal Makeup Masterclass');
        $this->assertSame($id, Student::where('name', 'New Student')->value('program_id'));
        // Fees: it gets its own plan card
        $this->getJson('/api/dashboard/fee-plans', $this->bearer($this->admin))
            ->assertJsonFragment(['programId' => $id, 'program' => 'Bridal Makeup Masterclass', 'hasPlan' => false, 'students' => 1]);
        // Applicants can apply to it
        $this->assertTrue(Program::visible()->whereKey($id)->exists());
    }
}
