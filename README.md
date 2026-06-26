# Resilient User Profile Management API

A robust, fault-tolerant backend API for managing user profiles, built using **Node.js**, **Express**, and **MySQL**. This application integrates with an external, potentially unreliable third-party service for user data enrichment, utilizing advanced design patterns like the **Repository Pattern**, **Unit of Work**, **Circuit Breaker**, and **Retry with Exponential Backoff** to ensure data integrity and system availability under failing conditions.

---

## Architecture & Design Patterns

The application strictly follows a layered architecture to ensure separation of concerns, high maintainability, and clean testability:

```
                  +--------------------------------+
                  |           API Routes           |
                  +--------------------------------+
                                  |
                                  v
                  +--------------------------------+
                  |          Controllers           |
                  +--------------------------------+
                                  |
                                  v
                  +--------------------------------+
                  |         Service Layer          |
                  +--------------------------------+
                     /                          \
                    v                            v
      +----------------------------+      +----------------------------+
      |        Unit of Work        |      |     Enrichment Client      |
      +----------------------------+      +----------------------------+
                    |                                  |
                    v (Transactional Connection)       v (Retry + CB Protection)
      +----------------------------+      +----------------------------+
      |      User Repository       |      |   Mock Enrichment Service  |
      +----------------------------+      +----------------------------+
                    |
                    v (Prepared SQL)
      +----------------------------+
      |       MySQL Database       |
      +----------------------------+
```

### 1. Architectural Layers
- **Route Layer (`src/routes/`)**: Declares REST endpoints and applies Joi validation middleware.
- **Controller Layer (`src/controllers/`)**: Manages HTTP request parsing, response mapping, and status codes.
- **Service/Business Layer (`src/services/`)**: Implements business rules and orchestrates database transaction boundaries and remote integrations.
- **Repository/Data Access Layer (`src/repositories/`)**: Encapsulates SQL interaction. The database queries are isolated from the core business logic.

### 2. Repository Pattern
Data persistence operations are abstracted behind a `UserRepository` interface. The service layer interacts solely with the repository interface rather than directly using raw database commands, keeping the business logic independent of the SQL engine. SQL queries are executed as prepared statements using parameterized placeholders to prevent SQL Injection.

### 3. Unit of Work Pattern
Managed by `MySQLUnitOfWork`, this pattern ensures that multiple database operations are tracked and committed as a single atomic transaction. 
- Calling `startTransaction()` obtains a connection from the pool and opens a transaction.
- `getUserRepository()` returns a repository initialized with that connection.
- If all operations complete successfully, `commit()` applies the changes. If any exception is thrown, `rollback()` is triggered in the service's `catch` block to abort all partial changes, guaranteeing atomicity.

### 4. Retry Pattern (Exponential Backoff)
Interactions with the external enrichment service are wrapped in a retry handler (`src/utils/retry.js`). Transient errors (network hiccups, rate limits, temporary timeouts) trigger a retry loop:
- **Maximum Attempts**: 3 (configurable via `RETRY_MAX_ATTEMPTS`).
- **Delay Calculation**: `RETRY_BASE_DELAY_MS * 2^(attempt-1)` (exponential backoff). For instance, with a 100ms base delay, retries occur at 100ms, 200ms, and 400ms intervals.
- Retries happen *before* the circuit breaker evaluates a request as a definitive failure, preventing short-lived glitches from unnecessarily tripping the circuit.

### 5. Circuit Breaker Pattern
To avoid overwhelming a failing external service and to prevent API performance degradation, calls are protected by a custom `CircuitBreaker` (`src/utils/CircuitBreaker.js`) maintaining three states:
- **CLOSED**: Normal operation. Requests flow to the enrichment service. Consecutive failures are tracked. If failures reach `failureThreshold` (5), the circuit transitions to **OPEN**.
- **OPEN**: Requests are blocked immediately. The circuit bypasses the remote service and directly invokes the fallback handler. The circuit remains open for `resetTimeoutMs` (30 seconds).
- **HALF-OPEN**: After the timeout, the circuit allows test requests to pass through. If `halfOpenSuccessThreshold` (2) successive requests succeed, the service is deemed healthy, and the circuit closes. A single failure reverts the circuit to **OPEN** immediately.

---

## Configuration & Environment Variables

Create a `.env` file at the root of the project by copying `.env.example`:

```bash
cp .env.example .env
```

The configuration properties are described below:

| Variable | Description | Default |
|---|---|---|
| `PORT` | Application server port | `8080` |
| `DB_HOST` | MySQL hostname | `localhost` (in docker: `db`) |
| `DB_PORT` | MySQL connection port | `3306` |
| `DB_USER` | MySQL database user | `user` |
| `DB_PASSWORD` | MySQL database password | `password` |
| `DB_NAME` | MySQL database name | `user_profiles_db` |
| `EXTERNAL_SERVICE_URL` | Endpoint of the mock service | `http://localhost:8081/enrich` |
| `EXTERNAL_SERVICE_TIMEOUT_MS` | Max time allowed for remote calls | `1500` |
| `CIRCUIT_BREAKER_FAILURE_THRESHOLD` | Failures before opening circuit | `5` |
| `CIRCUIT_BREAKER_RESET_TIMEOUT_MS` | Time circuit stays open (ms) | `30000` |
| `CIRCUIT_BREAKER_HALF_OPEN_SUCCESS_THRESHOLD` | Successes to close circuit | `2` |
| `RETRY_MAX_ATTEMPTS` | Max attempts for transient calls | `3` |
| `RETRY_BASE_DELAY_MS` | Exponential backoff base delay (ms) | `100` |
| `MOCK_SERVICE_FAILURE_RATE` | Simulated failure probability | `0.4` |
| `MOCK_SERVICE_DELAY_MS` | Simulated latency delay (ms) | `200` |

---

## Quick Start (Docker Compose)

The entire stack (API, MySQL, and the mock service) can be spun up with one command. Note that MySQL database tables are created and seeded with Alice, Bob, and Charlie automatically on startup.

```bash
docker-compose up -d --build
```

### Health Verification
Verify that the services are online and passing health checks:

```bash
docker-compose ps
```

- API Server: `http://localhost:8080`
- Mock Enrichment Service: `http://localhost:8081`

---

## API Documentation & Endpoints

Complete API endpoints are defined below. For OpenAPI schemas, check the [openapi.yaml](openapi.yaml) file.

### 1. Create User
- **Method**: `POST`
- **Path**: `/api/users`
- **Body**:
  ```json
  {
    "name": "Jane Doe",
    "email": "jane@example.com"
  }
  ```
- **Response (`201 Created`)**:
  ```json
  {
    "id": "c7a8b3d2-45bb-41ee-9640-c3d5e2a392df",
    "name": "Jane Doe",
    "email": "jane@example.com",
    "registrationDate": "2026-06-26T10:45:00.000Z"
  }
  ```
- **Error Response (`409 Conflict` - Email Taken)**:
  ```json
  {
    "errorCode": "EMAIL_DUPLICATE",
    "message": "A user with this email already exists.",
    "details": []
  }
  ```

### 2. Retrieve All Users
- **Method**: `GET`
- **Path**: `/api/users`
- **Response (`200 OK`)**:
  ```json
  [
    {
      "id": "user-1",
      "name": "Alice Wonderland",
      "email": "alice@example.com",
      "registrationDate": "2026-06-26T05:16:04.000Z"
    }
  ]
  ```

### 3. Retrieve User by ID
- **Method**: `GET`
- **Path**: `/api/users/{id}`
- **Response (`200 OK`)**:
  ```json
  {
    "id": "user-1",
    "name": "Alice Wonderland",
    "email": "alice@example.com",
    "registrationDate": "2026-06-26T05:16:04.000Z"
  }
  ```
- **Response (`404 Not Found`)**:
  ```json
  {
    "errorCode": "RESOURCE_NOT_FOUND",
    "message": "User with ID user-999 not found.",
    "details": []
  }
  ```

### 4. Update User
- **Method**: `PUT`
- **Path**: `/api/users/{id}`
- **Body**:
  ```json
  {
    "name": "Alice Updated",
    "email": "alice.new@example.com"
  }
  ```
- **Response (`200 OK`)**:
  ```json
  {
    "id": "user-1",
    "name": "Alice Updated",
    "email": "alice.new@example.com",
    "registrationDate": "2026-06-26T05:16:04.000Z"
  }
  ```

### 5. Delete User
- **Method**: `DELETE`
- **Path**: `/api/users/{id}`
- **Response (`204 No Content`)**: No body returned.

### 6. Get Enriched User Profile
Retrieves basic profile and fetches `recentActivity` and `loyaltyScore` from the external service under Retry + Circuit Breaker protection.

- **Method**: `GET`
- **Path**: `/api/users/{id}/enriched`
- **Response (`200 OK` - Service Healthy)**:
  ```json
  {
    "id": "user-1",
    "name": "Alice Wonderland",
    "email": "alice@example.com",
    "registrationDate": "2026-06-26T05:16:04.000Z",
    "recentActivity": ["login", "view_profile", "update_settings"],
    "loyaltyScore": 120
  }
  ```
- **Response (`200 OK` - Degraded Fallback)**:
  If the circuit is open or the service fails all retry attempts:
  ```json
  {
    "id": "user-1",
    "name": "Alice Wonderland",
    "email": "alice@example.com",
    "registrationDate": "2026-06-26T05:16:04.000Z",
    "enrichedDataStatus": "unavailable",
    "message": "External enrichment service is currently unavailable."
  }
  ```

---

## Testing Strategy & Execution

### Automated Tests
A suite of 29 unit and integration tests are implemented with Jest.
- **Unit Tests**: Test core utility components (Retry, Circuit Breaker) and the business layer (`UserService`) in isolation with mocked dependencies.
- **Integration Tests**: Hit API endpoints using `supertest` and verify end-to-end routing, validation, error formats, and transaction rollbacks.

#### Running Tests Locally
To execute the tests on your local machine:
```bash
npm install
npm test
```

#### Running Tests inside Docker Container
To execute the tests within the container environment:
```bash
docker-compose exec app npm test
```

---

## Resilience Scenarios Demonstration

You can observe the Circuit Breaker and Retry mechanisms in action by monitoring application logs while querying the `/enriched` endpoint:

### 1. Transient Failures (Retry in action)
1. Make a request to `/api/users/user-1/enriched`.
2. If the mock service throws a transient failure (e.g. 503), the console logs will output:
   `[Retry] Attempt 1 failed: "Request failed with status code 503". Retrying in 100ms...`
3. If attempt 2 succeeds, the endpoint returns the fully enriched profile. The circuit remains `CLOSED`.

### 2. Service Outage (Circuit Breaker trips to OPEN)
1. Force the mock service to fail 100% of requests by passing a testing query parameter:
   `curl -i http://localhost:8080/api/users/user-1/enriched?failureRate=1.0`
2. After 5 consecutive failures, the logs show:
   `[CircuitBreaker] Failure in CLOSED: 5/5. Error: Request failed with status code 503`
   `[CircuitBreaker] STATE TRANSITION: CLOSED -> OPEN`
3. Any subsequent requests to `/enriched` will output:
   `[CircuitBreaker] State is OPEN. Request blocked. Executing fallback.`
   And return the degraded response with `enrichedDataStatus: "unavailable"` instantly without hitting the external service.

### 3. Service Recovery (Transition to HALF-OPEN and CLOSED)
1. Wait for 30 seconds (the reset timeout).
2. Issue another request. The breaker will notice the timeout has elapsed:
   `[CircuitBreaker] Reset timeout elapsed. Transitioning to HALF_OPEN.`
   `[CircuitBreaker] STATE TRANSITION: OPEN -> HALF_OPEN`
3. Make 2 successive successful requests (you can force success via query params):
   `curl -i http://localhost:8080/api/users/user-1/enriched?failureRate=0.0`
4. The logs will record the successes:
   `[CircuitBreaker] HALF_OPEN Success: 1/2`
   `[CircuitBreaker] HALF_OPEN Success: 2/2`
   `[CircuitBreaker] STATE TRANSITION: HALF_OPEN -> CLOSED`
5. The circuit breaker returns to the `CLOSED` state and normal operations resume.
