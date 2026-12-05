<?php

return [

    /*
    |--------------------------------------------------------------------------
    | pv-engine
    |--------------------------------------------------------------------------
    |
    | Base URL of the Python simulation service. Laravel is its only client.
    |
    */

    'pv_engine_url' => env('PV_ENGINE_URL', 'http://127.0.0.1:8001'),

    /*
    |--------------------------------------------------------------------------
    | Public data sources
    |--------------------------------------------------------------------------
    |
    | Nominatim requires an identifying User-Agent (usage policy). eMapa is
    | the cadastre of Montenegro. The Overture release pins the buildings
    | import; the import box is one or more "xmin,ymin,xmax,ymax" boxes
    | separated by ";" (default: the whole of Montenegro).
    |
    */

    'nominatim_user_agent' => env('NOMINATIM_USER_AGENT', 'Voltis/0.1 (studentski projekat)'),

    'emapa_base_url' => env('EMAPA_BASE_URL', 'https://emapa.me'),

    'overture_release' => env('OVERTURE_RELEASE', ''),

    'import_bbox' => env('IMPORT_BBOX', '18.43,41.85,20.36,43.56'),

    /*
    |--------------------------------------------------------------------------
    | Optional language model
    |--------------------------------------------------------------------------
    |
    | Off by default; the application must work without it and never takes
    | numbers or decisions from it.
    |
    */

    'llm_enabled' => (bool) env('LLM_ENABLED', false),

    /*
    |--------------------------------------------------------------------------
    | Demo user
    |--------------------------------------------------------------------------
    */

    'demo_email' => env('VOLTIS_DEMO_EMAIL', 'demo@voltis.test'),

    /*
    |--------------------------------------------------------------------------
    | Weather grid and local time
    |--------------------------------------------------------------------------
    |
    | Weather data is fetched per grid cell of this size in degrees. Times are
    | stored in UTC; local days are counted in this timezone.
    |
    */

    'grid_cell_deg' => 0.025,

    'timezone' => 'Europe/Podgorica',

];
