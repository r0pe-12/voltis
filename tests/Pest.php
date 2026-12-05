<?php

use Dotenv\Dotenv;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Response;
use Tests\Support\Contract;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Test Database Guard
|--------------------------------------------------------------------------
|
| RefreshDatabase wipes the database the tests run on, and Laravel silently
| falls back to .env when .env.testing is missing or APP_ENV is not "testing"
| (phpunit.xml does not override an APP_ENV exported in the shell), while a
| DB_URL beats DB_DATABASE. This file is loaded before any test (also
| class-based ones), so stop here unless APP_ENV is "testing", no DB_URL is
| set and the test database (DB_DATABASE from the shell, otherwise from
| .env.testing) is set and is not the one named in .env.
|
*/

$readEnvironmentFile = static function (string $environmentFile): array {
    if (! is_file($environmentFile)) {
        return [];
    }

    return Dotenv::parse((string) file_get_contents($environmentFile));
};

$testingEnvironment = $readEnvironmentFile(dirname(__DIR__).'/.env.testing');
$developmentEnvironment = $readEnvironmentFile(dirname(__DIR__).'/.env');
$loadedEnvironment = is_file(dirname(__DIR__).'/.env.testing') ? $testingEnvironment : $developmentEnvironment;

$testDatabase = getenv('DB_DATABASE') ?: ($testingEnvironment['DB_DATABASE'] ?? null);
$databaseUrl = getenv('DB_URL') ?: ($loadedEnvironment['DB_URL'] ?? null);

$testDatabaseProblem = match (true) {
    (getenv('APP_ENV') ?: 'testing') !== 'testing' => 'Tests need APP_ENV=testing so that .env.testing is loaded: unset APP_ENV in your shell.',
    filled($databaseUrl) => 'Tests pick their database by DB_DATABASE: remove DB_URL from your shell and from .env.testing.',
    blank($testDatabase) || $testDatabase === ($developmentEnvironment['DB_DATABASE'] ?? null) => 'Tests need their own database: create .env.testing with DB_DATABASE=voltis_testing (see .env.example).',
    default => null,
};

if ($testDatabaseProblem !== null) {
    throw new RuntimeException($testDatabaseProblem);
}

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| The closure you provide to your test functions is always bound to a specific PHPUnit test
| case class. By default, that class is "PHPUnit\Framework\TestCase". Of course, you may
| need to change it using the "pest()" function to bind different classes or traits.
|
| Feature tests never reach the network: every outgoing HTTP request must be faked.
|
*/

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->beforeEach(fn () => Http::preventStrayRequests())
    ->in('Feature');

/*
|--------------------------------------------------------------------------
| Functions
|--------------------------------------------------------------------------
|
| expectMatchesContract() checks a JSON response against the shape of a
| contract fixture in resources/js/fixtures (rules in Tests\Support\Contract).
|
*/

/**
 * @param  TestResponse<covariant Response>  $response
 */
function expectMatchesContract(TestResponse $response, string $fixture): void
{
    Contract::assertMatches($response, $fixture);
}
