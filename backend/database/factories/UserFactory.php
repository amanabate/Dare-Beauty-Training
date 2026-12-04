<?php

namespace Database\Factories;

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<User>
 */
class UserFactory extends Factory
{
    public function definition(): array
    {
        return [
            'full_name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'password' => 'password',
            'role' => User::ROLE_APPLICANT,
            'phone' => fake()->phoneNumber(),
            'joined_date' => now()->toDateString(),
        ];
    }

    public function role(string $role): static
    {
        return $this->state(fn () => ['role' => $role]);
    }

    public function admin(): static
    {
        return $this->role(User::ROLE_ADMIN);
    }

    public function instructor(): static
    {
        return $this->role(User::ROLE_INSTRUCTOR);
    }

    public function student(): static
    {
        return $this->role(User::ROLE_STUDENT);
    }
}
