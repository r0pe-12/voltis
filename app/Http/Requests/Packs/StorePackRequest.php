<?php

namespace App\Http\Requests\Packs;

use App\Models\Assessment;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;
use LogicException;

/**
 * Body of POST /api/packs: only the assessment. Every other key the browser
 * sends (personal data included) is ignored, because the controller reads
 * validated() only.
 */
final class StorePackRequest extends FormRequest
{
    private ?Assessment $assessment = null;

    /**
     * Signed-in users only (route middleware).
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'assessment_id' => ['bail', 'required', 'uuid'],
        ];
    }

    /**
     * The assessment must exist and allow a pack (`rules_fired.pack_eligible`).
     *
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $assessment = Assessment::query()->find($this->string('assessment_id')->toString());

                if ($assessment === null) {
                    $validator->errors()->add('assessment_id', 'Procjena ne postoji.');

                    return;
                }

                if (($assessment->rules_fired['pack_eligible'] ?? null) !== true) {
                    $validator->errors()->add('assessment_id', 'Za ovu procjenu paket dokumenata nije dostupan.');

                    return;
                }

                $this->assessment = $assessment;
            },
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'assessment_id' => 'procjena',
        ];
    }

    /**
     * The validated, pack-eligible assessment.
     */
    public function assessment(): Assessment
    {
        if ($this->assessment === null) {
            throw new LogicException('The request has not been validated.');
        }

        return $this->assessment;
    }
}
