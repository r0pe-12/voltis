<?php

use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\AssertionFailedError;
use Tests\Support\Contract;

it('passes a response with the same keys and types', function (): void {
    Contract::assertJsonMatches(
        '{"label": "Krov", "kwp": {"value": 3.9, "src": "rules"}, "is_showcase": true}',
        '{"label": "Primjer", "kwp": {"value": 4.2, "src": "voltis"}, "is_showcase": false}',
    );
});

it('reports a key missing from the response with its path', function (): void {
    $check = fn () => Contract::assertJsonMatches(
        '{"kwp": {"value": 3.9}}',
        '{"kwp": {"value": 3.9, "src": "rules"}}',
    );

    expect($check)->toThrow(AssertionFailedError::class, '$.kwp.src: missing in the response');
});

it('reports a key the fixture does not have with its path', function (): void {
    $check = fn () => Contract::assertJsonMatches(
        '{"kwp": {"value": 3.9, "unit": "kWp", "src": "rules"}}',
        '{"kwp": {"value": 3.9, "src": "rules"}}',
    );

    expect($check)->toThrow(AssertionFailedError::class, '$.kwp.unit: not in the fixture');
});

it('treats integers and floats as one number type', function (string $response, string $fixture): void {
    Contract::assertJsonMatches($response, $fixture);
})->with([
    'integer for float' => ['{"kwh": 4994}', '{"kwh": 4994.5}'],
    'float for integer' => ['{"kwh": 1.5}', '{"kwh": 2}'],
]);

it('reports a different type with its path', function (): void {
    $check = fn () => Contract::assertJsonMatches('{"production": {"kwh": "4994"}}', '{"production": {"kwh": 4994}}');

    expect($check)->toThrow(AssertionFailedError::class, '$.production.kwh: expected number, got string');
});

it('allows anything where the fixture has null', function (): void {
    Contract::assertJsonMatches(
        '{"text": "2026-12-04T09:45:49Z", "object": {"k": 0.92}, "list": [1, 2], "null": null, "number": 5, "flag": true}',
        '{"text": null, "object": null, "list": null, "null": null, "number": null, "flag": null}',
    );
});

it('reports null in the response where the fixture has a value', function (): void {
    $check = fn () => Contract::assertJsonMatches('{"kwh_year": {"value": null}}', '{"kwh_year": {"value": 4994}}');

    expect($check)->toThrow(AssertionFailedError::class, '$.kwh_year.value: expected number, got null');
});

it('compares dynamic-key dictionaries by value shape only', function (string $dictionary): void {
    Contract::assertJsonMatches(
        '{"packs": [{"'.$dictionary.'": {"third": {"label": "C", "url": "https://c.example"}, "fourth": {"label": "D", "url": null}}}]}',
        '{"packs": [{"'.$dictionary.'": {"first": {"label": "A", "url": null}, "second": {"label": "B", "url": "https://b.example"}}}]}',
    );
})->with(['sources', 'step_status', 'dates']);

it('reports a dictionary value that matches no fixture value with its path', function (string $dictionary): void {
    $check = fn () => Contract::assertJsonMatches(
        '{"'.$dictionary.'": {"voltis": {"label": "Voltis", "url": null}, "emapa": {"label": "eMapa"}}}',
        '{"'.$dictionary.'": {"pvgis": {"label": "PVGIS", "url": "https://pvgis.example"}, "user": {"label": "Korisnik", "url": null}}}',
    );

    expect($check)->toThrow(AssertionFailedError::class, '$.'.$dictionary.'.emapa matches no value of the fixture dictionary');
})->with(['sources', 'step_status', 'dates']);

it('compares the keys of best_hours as a fixed shape', function (): void {
    $check = fn () => Contract::assertJsonMatches(
        '{"best_hours": {"from": "2026-12-04T10:00:00Z", "end": "2026-12-04T13:00:00Z", "kwh": 5.321}}',
        '{"best_hours": {"start": "2026-12-04T10:00:00Z", "end": "2026-12-04T13:00:00Z", "kwh": 5.321}}',
    );

    expect($check)->toThrow(AssertionFailedError::class, '$.best_hours.start: missing in the response');
});

it('passes an empty response array', function (string $response): void {
    Contract::assertJsonMatches(
        $response,
        '{"days": [{"day": "2026-12-04"}], "sources": {"voltis": {"label": "Voltis"}}}',
    );
})->with([
    'empty list' => ['{"days": [], "sources": {"voltis": {"label": "Voltis"}}}'],
    'empty dictionary encoded by PHP as an array' => ['{"days": [{"day": "2026-12-05"}], "sources": []}'],
]);

it('reports an empty array where the fixture has an object with keys', function (): void {
    $check = fn () => Contract::assertJsonMatches('{"overrides": []}', '{"overrides": {"kwp": null}}');

    expect($check)->toThrow(AssertionFailedError::class, '$.overrides.kwp: missing in the response');
});

it('passes an array whose every element matches some fixture element', function (): void {
    Contract::assertJsonMatches(
        '{"days": [{"total": 10.72, "best_hours": {"start": "a", "end": "b", "kwh": 5.592}}, {"total": null, "best_hours": null}]}',
        '{"days": [{"total": 9.95, "best_hours": {"start": "a", "end": "b", "kwh": 5.321}}, {"total": null, "best_hours": null}]}',
    );
});

it('reports an array element that matches no fixture element with its path', function (): void {
    $check = fn () => Contract::assertJsonMatches(
        '{"hours": [{"start": "2026-12-04T10:00:00Z", "kwh": 1.2}, {"start": "2026-12-04T11:00:00Z", "kwh": null}]}',
        '{"hours": [{"start": "2026-12-04T10:00:00Z", "kwh": 1.75}]}',
    );

    expect($check)->toThrow(AssertionFailedError::class, '$.hours[1] matches no element of the fixture array');
});

it('matches a response against a fixture from resources/js/fixtures', function (): void {
    $fixture = (string) file_get_contents(resource_path('js/fixtures/assess.request.json'));
    $response = TestResponse::fromBaseResponse(response($fixture, 200, ['Content-Type' => 'application/json']));

    expectMatchesContract($response, 'assess.request.json');
});

it('reports a fixture mismatch with the fixture name and the path', function (): void {
    $request = json_decode((string) file_get_contents(resource_path('js/fixtures/assess.request.json')), true);
    unset($request['phases']);
    $response = TestResponse::fromBaseResponse(response()->json($request));

    $check = fn () => expectMatchesContract($response, 'assess.request.json');

    expect($check)->toThrow(AssertionFailedError::class, 'assess.request.json')
        ->toThrow(AssertionFailedError::class, '$.phases: missing in the response');
});

it('fails when the fixture does not exist', function (): void {
    $response = TestResponse::fromBaseResponse(response()->json(['message' => 'Nije implementirano'], 501));

    $check = fn () => expectMatchesContract($response, 'missing.json');

    expect($check)->toThrow(AssertionFailedError::class, 'missing.json');
});

it('fails when the response is not JSON', function (): void {
    $response = TestResponse::fromBaseResponse(response('<html>Nije implementirano</html>', 501));

    $check = fn () => expectMatchesContract($response, 'assess.request.json');

    expect($check)->toThrow(AssertionFailedError::class, 'not JSON');
});
