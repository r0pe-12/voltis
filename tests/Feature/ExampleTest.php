<?php

it('returns a successful response', function (): void {
    $this->get(route('home'))->assertOk();
});
