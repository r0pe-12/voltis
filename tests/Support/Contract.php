<?php

namespace Tests\Support;

use Illuminate\Testing\TestResponse;
use JsonException;
use PHPUnit\Framework\Assert;
use stdClass;
use Symfony\Component\HttpFoundation\Response;

/**
 * Checks that a JSON response has the shape of a contract fixture from
 * resources/js/fixtures (the single source of truth for Pest and vitest).
 *
 * Rules: keys and types are compared recursively; integers and floats are one
 * "number" type; null in the fixture allows anything; null in the response
 * passes only where the fixture has null; the dictionaries with dynamic keys
 * (sources, step_status, dates) compare value shapes only, so every response
 * value must match at least one fixture value of that dictionary; an empty
 * response array passes; every element of a response array must match at
 * least one element of the fixture array; all other objects need the same
 * key set as the fixture.
 */
class Contract
{
    /**
     * Keys whose objects are dictionaries with dynamic keys.
     *
     * @var list<string>
     */
    public const array DYNAMIC_KEY_DICTIONARIES = ['sources', 'step_status', 'dates'];

    /**
     * Asserts that the response matches the shape of resources/js/fixtures/{$fixture}.
     *
     * @param  TestResponse<covariant Response>  $response
     */
    public static function assertMatches(TestResponse $response, string $fixture): void
    {
        $fixturePath = resource_path('js/fixtures/'.$fixture);

        Assert::assertFileExists($fixturePath, "The contract fixture {$fixture} does not exist.");

        self::assertJsonMatches((string) $response->getContent(), (string) file_get_contents($fixturePath), $fixture);
    }

    /**
     * Asserts that the response JSON matches the shape of the fixture JSON.
     */
    public static function assertJsonMatches(string $responseJson, string $fixtureJson, string $fixtureName = 'the inline fixture'): void
    {
        $fixture = self::decode($fixtureJson, "The contract fixture {$fixtureName} is not JSON");
        $response = self::decode($responseJson, "The response is not JSON, so it cannot match {$fixtureName}");

        $mismatches = self::mismatches($response, $fixture, '$', null);

        Assert::assertEmpty(
            $mismatches,
            "The response does not match the contract fixture {$fixtureName}:\n- ".implode("\n- ", $mismatches),
        );
    }

    /**
     * Decodes JSON with objects as stdClass, so an object stays apart from a list.
     */
    private static function decode(string $json, string $failureMessage): mixed
    {
        try {
            return json_decode($json, false, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            Assert::fail("{$failureMessage}: {$exception->getMessage()}.");
        }
    }

    /**
     * @return list<string>
     */
    private static function mismatches(mixed $response, mixed $fixture, string $path, int|string|null $key): array
    {
        if ($fixture === null) {
            return [];
        }

        if ($fixture instanceof stdClass && $response === []) {
            $response = new stdClass;
        }

        $expectedType = self::typeOf($fixture);
        $actualType = self::typeOf($response);

        if ($expectedType !== $actualType) {
            return ["{$path}: expected {$expectedType}, got {$actualType}"];
        }

        if (is_array($fixture) && is_array($response)) {
            return self::listMismatches($response, $fixture, $path);
        }

        if ($fixture instanceof stdClass && $response instanceof stdClass) {
            return in_array($key, self::DYNAMIC_KEY_DICTIONARIES, true)
                ? self::dictionaryMismatches($response, $fixture, $path)
                : self::objectMismatches($response, $fixture, $path);
        }

        return [];
    }

    /**
     * @param  array<int, mixed>  $response
     * @param  array<int, mixed>  $fixture
     * @return list<string>
     */
    private static function listMismatches(array $response, array $fixture, string $path): array
    {
        $mismatches = [];

        foreach ($response as $index => $element) {
            array_push($mismatches, ...self::matchAny($element, $fixture, "{$path}[{$index}]", "element of the fixture array {$path}"));
        }

        return $mismatches;
    }

    /**
     * @return list<string>
     */
    private static function dictionaryMismatches(stdClass $response, stdClass $fixture, string $path): array
    {
        $candidates = array_values(get_object_vars($fixture));
        $mismatches = [];

        foreach (get_object_vars($response) as $key => $value) {
            array_push($mismatches, ...self::matchAny($value, $candidates, "{$path}.{$key}", "value of the fixture dictionary {$path}"));
        }

        return $mismatches;
    }

    /**
     * @return list<string>
     */
    private static function objectMismatches(stdClass $response, stdClass $fixture, string $path): array
    {
        $expected = get_object_vars($fixture);
        $actual = get_object_vars($response);
        $mismatches = [];

        foreach (array_diff_key($expected, $actual) as $key => $value) {
            $mismatches[] = "{$path}.{$key}: missing in the response";
        }

        foreach (array_diff_key($actual, $expected) as $key => $value) {
            $mismatches[] = "{$path}.{$key}: not in the fixture";
        }

        foreach (array_intersect_key($actual, $expected) as $key => $value) {
            array_push($mismatches, ...self::mismatches($value, $expected[$key], "{$path}.{$key}", $key));
        }

        return $mismatches;
    }

    /**
     * Passes when the value matches at least one candidate; otherwise reports
     * the mismatches of the closest candidate.
     *
     * @param  array<int, mixed>  $candidates
     * @return list<string>
     */
    private static function matchAny(mixed $value, array $candidates, string $path, string $description): array
    {
        if ($candidates === []) {
            return ["{$path} matches no {$description}: it is empty"];
        }

        $closest = null;

        foreach ($candidates as $candidate) {
            $mismatches = self::mismatches($value, $candidate, $path, null);

            if ($mismatches === []) {
                return [];
            }

            if ($closest === null || count($mismatches) < count($closest)) {
                $closest = $mismatches;
            }
        }

        return ["{$path} matches no {$description} (closest: ".implode('; ', $closest).')'];
    }

    private static function typeOf(mixed $value): string
    {
        return match (true) {
            $value === null => 'null',
            is_bool($value) => 'boolean',
            is_int($value), is_float($value) => 'number',
            is_string($value) => 'string',
            is_array($value) => 'array',
            default => 'object',
        };
    }
}
