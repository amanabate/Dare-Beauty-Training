<?php

namespace Database\Seeders;

use App\Models\Program;
use Illuminate\Database\Seeder;

/**
 * The programs previously hardcoded in the frontend (landing page programsData plus the
 * admin dashboard's fees and lead instructors). Data lives in data/programs.json.
 */
class ProgramSeeder extends Seeder
{
    public function run(): void
    {
        $programs = json_decode(file_get_contents(__DIR__.'/data/programs.json'), true, flags: JSON_THROW_ON_ERROR);

        foreach ($programs as $p) {
            Program::updateOrCreate(['id' => $p['id']], [
                'name' => $p['name'],
                'amharic_name' => $p['amharicName'] ?? null,
                'oromo_name' => $p['oromoName'] ?? null,
                'category' => $p['category'],
                'duration' => $p['duration'],
                'duration_options' => $p['durationOptions'] ?? [],
                'description' => $p['description'],
                'amharic_description' => $p['amharicDescription'] ?? null,
                'oromo_description' => $p['oromoDescription'] ?? null,
                'image' => $p['image'] ?? null,
                'skills' => $p['skills'] ?? [],
                'amharic_skills' => $p['amharicSkills'] ?? [],
                'oromo_skills' => $p['oromoSkills'] ?? [],
                'training_units' => $p['trainingUnits'] ?? [],
                'certification' => $p['certification'] ?? null,
                'fee' => $p['fee'] ?? null,
                'instructor' => $p['instructor'] ?? null,
                'popular' => (bool) ($p['popular'] ?? false),
                'status' => $p['status'] ?? 'Active',
                'sort_order' => $p['sortOrder'] ?? 0,
            ]);
        }
    }
}
