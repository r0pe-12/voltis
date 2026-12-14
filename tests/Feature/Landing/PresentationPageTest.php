<?php

it('serves the exam presentation as a self-contained page', function () {
    $response = $this->get('/prezentacija');

    $response->assertOk();
    expect($response->headers->get('Content-Type'))->toStartWith('text/html');

    $html = file_get_contents($response->baseResponse->getFile()->getPathname());

    expect($html)
        ->toContain('<title>Voltis prezentacija</title>')
        ->toContain('noindex, nofollow')
        ->not->toContain('fonts.googleapis.com')
        ->not->toContain('claude.ai');
});

it('ships every image and font the presentation points to', function () {
    $html = file_get_contents(public_path('deck/index.html'));

    preg_match_all('#/deck/(?:img|fonts)/[A-Za-z0-9._-]+#', $html, $matches);

    expect($matches[0])->not->toBeEmpty();

    foreach (array_unique($matches[0]) as $path) {
        expect(file_exists(public_path(ltrim($path, '/'))))->toBeTrue("Missing {$path}");
    }
});
