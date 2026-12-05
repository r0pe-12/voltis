<?php

use App\Models\User;
use Inertia\Testing\AssertableInertia;

/**
 * Pages render without the Vite manifest, the Vite dev server and the SSR
 * server, so these control tests depend only on the routes and the page files.
 */
beforeEach(function (): void {
    config(['inertia.ssr.enabled' => false]);
    $this->withoutVite();
});

it('rejects unauthenticated roof access', function (): void {
    $response = $this->get('/api/roofs/1');

    $response->assertUnauthorized();
});

it('serves every Inertia page', function (string $routeName, array $parameters, string $url, string $component, bool $requiresLogin): void {
    $guestResponse = $this->get($url);
    $signedInResponse = $this->actingAs(User::factory()->create())->get($url);

    expect(route($routeName, $parameters, absolute: false))->toBe($url);
    $signedInResponse->assertOk()
        ->assertInertia(fn (AssertableInertia $page) => $page->component($component)->whereAll($parameters));

    if ($requiresLogin) {
        $guestResponse->assertRedirectToRoute('login');
    } else {
        $guestResponse->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component($component)->whereAll($parameters));
    }
})->with([
    '/' => ['home', [], '/', 'landing/index', false],
    '/mapa' => ['map', [], '/mapa', 'map/index', false],
    '/procjena' => ['assess.details', [], '/procjena', 'assess/details', false],
    '/procjena/{assessment}' => [
        'assess.result',
        ['assessment' => '9b1c7c1e-3f0a-4c1e-9a52-2f1d0c8e7a10'],
        '/procjena/9b1c7c1e-3f0a-4c1e-9a52-2f1d0c8e7a10',
        'assess/result',
        false,
    ],
    '/prijava' => ['login', [], '/prijava', 'auth/login', false],
    '/moj-krov' => ['roofs.index', [], '/moj-krov', 'monitoring/index', true],
    '/moj-krov/{roof}' => ['roofs.show', ['roof' => '8'], '/moj-krov/8', 'monitoring/show', true],
    '/moj-krov/{roof}/unos' => ['roofs.production', ['roof' => '8'], '/moj-krov/8/unos', 'monitoring/production', true],
    '/dokumentacija/{assessment}' => [
        'pack',
        ['assessment' => '9b1c7c1e-3f0a-4c1e-9a52-2f1d0c8e7a10'],
        '/dokumentacija/9b1c7c1e-3f0a-4c1e-9a52-2f1d0c8e7a10',
        'pack/index',
        false,
    ],
    '/izvori' => ['sources', [], '/izvori', 'sources/index', false],
]);
