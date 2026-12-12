# Jenkins Hello World

A TypeScript/Express "Hello, World!" service paired with a local Docker Compose Jenkins CI/CD stack that builds and publishes container images using a custom Jenkins inbound agent and a rootless BuildKit sidecar—without mounting the host Docker socket.

## Tech Stack

- **Application:** Node.js 24, TypeScript, Express 5
- **Testing:** Vitest, Supertest (with JUnit XML reporting)
- **CI/CD:** Jenkins LTS, custom inbound agent (`node` + `buildctl`), rootless BuildKit (`moby/buildkit:rootless`)

## Project Structure

```text
.
├── agent/
│   └── Dockerfile        # Custom Jenkins inbound agent with Node.js 24 and buildctl
├── src/
│   ├── app.ts            # Express app routes (/ and /health)
│   └── index.ts          # HTTP server entrypoint (port 3000)
├── tests/
│   └── app.test.ts       # Vitest + Supertest test suite
├── .env.example          # Environment variable template for the Jenkins agent secret
├── compose.yml           # Local Jenkins controller, agent, and rootless BuildKit stack
├── Dockerfile            # Production application container image
├── Jenkinsfile           # Declarative Jenkins CI/CD pipeline
├── package.json
└── tsconfig.json
```

## Application

### Endpoints

| Method | Path      | Response                                            |
| ------ | --------- | --------------------------------------------------- |
| `GET`  | `/`       | `{ "message": "Hello, World!", "version": "dev" }`  |
| `GET`  | `/health` | `{ "status": "ok" }`                                |

The `version` field reads from the `APP_VERSION` environment variable and defaults to `dev`.

### Local Development

**Prerequisites:** Node.js 24+ and npm.

```bash
# Install dependencies
npm ci

# Run tests
npm test

# Run tests with JUnit XML report (outputs to reports/junit.xml)
npm run test:ci

# Compile TypeScript to dist/
npm run build

# Start the server on http://localhost:3000
npm start
```

### Building the App Container Locally

The production [`Dockerfile`](Dockerfile) copies pre-built output from `dist/`, installs production dependencies only, and runs as the non-root `node` user:

```bash
npm ci
npm run build
docker build -t jenkins-hello-world:local .
docker run --rm -p 3000:3000 -e APP_VERSION=local jenkins-hello-world:local
```

## Local Jenkins & Rootless BuildKit Setup

[`compose.yml`](compose.yml) defines two tiers:

- **Default:** The `jenkins` controller (`jenkins/jenkins:lts`), bound to `127.0.0.1:8080`.
- **`agent` profile:**
  - `buildkit-init` initializes ownership (`1000:1000`) and permissions (`0700`) on the shared BuildKit socket volume.
  - `buildkitd` runs `moby/buildkit:rootless` on an isolated `builder` network and exposes its Unix socket.
  - `agent` builds [`agent/Dockerfile`](agent/Dockerfile) (`jenkins/inbound-agent:bookworm-jdk21` + Node.js 24 + `buildctl`), connects to Jenkins over WebSocket, and mounts the BuildKit socket read-only at `/run/buildkit`.

### 1. Start the Jenkins Controller

```bash
docker compose up -d
```

Retrieve the initial admin password and finish setup at `http://127.0.0.1:8080`:

```bash
docker exec jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

Ensure the following plugins are installed (most are included in Jenkins' suggested plugins):
- **Pipeline**
- **Credentials Binding**
- **JUnit**
- **Timestamper**

### 2. Register the Inbound Agent in Jenkins

In Jenkins, go to **Manage Jenkins → Nodes → New Node** and create a permanent agent with:

- **Name:** `docker-agent` (matches `JENKINS_AGENT_NAME` in `compose.yml`)
- **Remote root directory:** `/home/jenkins/agent`
- **Labels:** `linux buildkit nodejs` (required by the `Jenkinsfile`)
- **Launch method:** *Launch agent by connecting it to the controller* with **Use WebSocket** enabled

Copy the generated agent secret into a local `.env` file (see [`.env.example`](.env.example)):

```bash
cp .env.example .env
# Set JENKINS_AGENT_SECRET=<secret-from-jenkins>
```

### 3. Start the Agent and BuildKit Sidecar

```bash
docker compose --profile agent up -d --build
```

Verify that `docker-agent` comes online in Jenkins and `buildkitd` reports healthy (`docker compose --profile agent ps`).

### 4. Configure Registry Credentials

In Jenkins, go to **Manage Jenkins → Credentials** and add a **Username with password** credential:

- **ID:** `registry-credentials`
- **Username:** Your container registry username
- **Password:** Personal access token / registry token (e.g., a GitHub PAT with `write:packages` for `ghcr.io`)

### 5. Create the Pipeline Job

Create a new **Pipeline** job in Jenkins configured to use **Pipeline script from SCM**, pointing to this repository and `Jenkinsfile`.

## Pipeline Overview

The declarative [`Jenkinsfile`](Jenkinsfile) runs on agents matching `linux && buildkit && nodejs` with timestamps enabled and concurrent builds disabled.

### Parameters

| Parameter    | Default   | Description                                                       |
| ------------ | --------- | ----------------------------------------------------------------- |
| `REGISTRY`   | `ghcr.io` | Target container registry hostname                                |
| `IMAGE_NAME` | *(empty)* | Required fully qualified image name (e.g. `ghcr.io/user/app`)     |

### Stages

1. **Validate Config** — Verifies that `REGISTRY` and `IMAGE_NAME` are set.
2. **Checkout** — Checks out source code from SCM.
3. **Install** — Installs dependencies cleanly with `npm ci`.
4. **Quality Gates** *(parallel)*:
   - **NPM Audit** — Runs `npm audit --omit=dev --audit-level=moderate`.
   - **Test** — Runs `npm run test:ci` and archives `reports/junit.xml` with the JUnit plugin.
5. **Build** — Compiles TypeScript with `npm run build`.
6. **Containerize and Publish Image** — Writes temporary `077`-scoped Docker auth config from `registry-credentials` (removed on exit) and builds/pushes `${IMAGE_NAME}:${BUILD_NUMBER}` using `buildctl`.
