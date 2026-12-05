<?php

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Registered in bootstrap/app.php with the "web" middleware group (session
| auth, CSRF) and the "api" prefix. Each module keeps its routes in its own
| file under routes/api; route names carry the "api." prefix themselves.
|
*/

foreach (glob(__DIR__.'/api/*.php') ?: [] as $routeFile) {
    require $routeFile;
}
