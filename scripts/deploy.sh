#!/usr/bin/env bash
#
# Production deploy. Runs on the server as the voltis user, started by the
# deploy job of .github/workflows/ci-deploy.yml over SSH (the deploy key may
# only run this script):
#   git pull --ff-only, composer install --no-dev, npm ci + build,
#   migrate --force, config/route/view cache, queue:restart, and a pv-engine
#   restart when pv-engine/ changed.
#
# Never runs migrate:fresh, migrate:refresh or db:wipe: those delete the
# imported Overture/eMapa data (README.md, section 4).
#
# Usage: scripts/deploy.sh

set -euo pipefail

# The whole script is parsed before it runs, so `git pull` replacing this file
# cannot change the commands of the deploy already under way.
main() {
    cd "$(dirname "${BASH_SOURCE[0]}")/.."

    export PATH="$HOME/.local/phpbin:$HOME/.local/bin:$PATH"

    local before after
    before=$(git rev-parse HEAD)
    git pull --ff-only origin main
    after=$(git rev-parse HEAD)
    echo "Deploy ${before:0:7} -> ${after:0:7}"

    composer install --no-dev --optimize-autoloader --no-interaction --no-progress
    npm ci --no-audit --no-fund

    # Clear the cached routes before building: Wayfinder's vite plugin runs
    # `php artisan wayfinder:generate`, which reads the cached route list when
    # one is on disk and then misses any route the deploy adds.
    php artisan route:clear
    php artisan config:clear

    npm run build

    php artisan migrate --force
    php artisan config:cache
    php artisan route:cache
    php artisan view:cache
    php artisan queue:restart

    if [[ $before != "$after" ]] && ! git diff --quiet "$before" "$after" -- pv-engine; then
        echo "pv-engine changed, restarting it"
        (cd pv-engine && uv sync --locked --no-dev)
        sudo /usr/bin/systemctl restart voltis-pv-engine.service
    fi

    echo "Deploy done: $(git log -1 --format='%h %s')"
}

main "$@"
exit
