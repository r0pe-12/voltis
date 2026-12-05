<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database: parameters with their sources, the
     * Montenegro border and the demo user with the demo roofs.
     */
    public function run(): void
    {
        $this->call([
            ParametersSeeder::class,
            MontenegroBorderSeeder::class,
            DemoRoofsSeeder::class,
        ]);
    }
}
