#!/bin/sh
set -eu

if [ -n "${RENDER_DATABASE_URL:-}" ]; then
    # Render supplies the credentials separately. Extract only the host and port.
    database_location=${RENDER_DATABASE_URL##*@}
    export DB_ADDRESS="${database_location%%/*}"
    unset RENDER_DATABASE_URL
fi

exec java -jar /app/app.jar
