# CareGap

CareGap tracks follow-up tasks and referrals. Staff sign in to manage tasks, and administrators can create staff accounts.

## Run locally

Requirements: Java 25, Node.js 24, and Docker Compose.

1. Copy `.env.example` to `.env` in the project root. Set a database password and all three `CAREGAP_ADMIN_*` values. Use a unique administrator password of at least 12 characters and at most 72 UTF-8 bytes.
2. Start PostgreSQL with `docker compose up -d --wait`.
3. Start the API from the project root with `./mvnw spring-boot:run` (`mvnw.cmd spring-boot:run` on Windows).
4. In a second terminal, run `cd frontend`, `npm ci`, and `npm run dev`. Open http://127.0.0.1:5173.

Spring creates the required tables on startup. Bootstrap creates the initial administrator only while the staff table is empty. Changing a bootstrap password after the account exists does not change its password. Existing Docker volumes retain their original PostgreSQL credentials.

Run the backend tests against a disposable PostgreSQL database with `./mvnw verify`. With the packaged app running against a disposable database, provide `CAREGAP_ADMIN_EMAIL` and `CAREGAP_ADMIN_PASSWORD` in the test shell and run `python3 scripts/smoke-test.py`. Set `CAREGAP_TEST_URL` if it is served somewhere other than `http://127.0.0.1:8080`. From `frontend`, run `npm run lint` and `npm run build`.

## Render

Create a Blueprint in the Render dashboard and select this repository and its `main` branch. The Blueprint builds the React UI and Spring Boot API into a single Docker web service and connects it to a private Render PostgreSQL instance. Enter all three `CAREGAP_ADMIN_*` values when prompted. Open the service URL to sign in, and check `/api/health` for database connectivity.

The Blueprint uses free plans for a demonstration deployment. Review their current retention and availability limits before applying the Blueprint. Use synthetic patient references for demonstrations.
