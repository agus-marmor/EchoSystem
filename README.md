## Local development with Docker

Docker provides Node.js, application dependencies, and MongoDB.
You do not need to install Node.js or MongoDB on your computer.

### One-time setup

1. Install Docker Desktop. Complete any requested WSL updates or restarts.
2. Open Docker Desktop and wait for the engine to start.
   On Windows, use Linux containers.
3. Install VS Code and Microsoft's **Dev Containers** extension.
4. Clone the repository and open its folder:

   ```powershell
   git clone https://github.com/agus-marmor/EchoSystem.git
   cd EchoSystem
   ```

   If you already cloned it, use your existing checkout.

### Start the applications

Before first startup, configure `api/.env` using the
[API environment guide](api/README.md#environment-configuration).

In a terminal on your computer, from the repository root:

```powershell
docker compose up --build --watch
```

Leave this terminal running. The first startup takes longer because
Docker downloads images and installs dependencies.

This starts:
- Next.js web application
- Express API
- MongoDB with persistent local storage
- Mailpit development email inbox: http://localhost:8025

### Docker file access error on Windows

If Docker reports `additional privileges requested: pass "--allow=fs.read=mobile\app\Dockerfile.dev" to grant requested privileges`, run these commands from the repository root in PowerShell.

```powershell
docker build -t echosystem-mobile -f ./mobile/app/Dockerfile.dev ./mobile/app
docker compose up -d --no-build mobile
docker compose watch --no-up mobile
```

Keep Compose Watch running. Open another PowerShell window at the repository root to see the Expo QR code.

```powershell
cd C:\Users\deran\EchoSystem
docker compose logs --follow --tail 80 mobile
```

### Test on your phone with Cloudflare Tunnel

From the repository root, start the local API and open a tunnel to it.

```powershell
docker compose up -d --build api web mailpit
docker run --rm cloudflare/cloudflared:latest tunnel --no-autoupdate --url http://host.docker.internal:5000
```

Keep the tunnel window open. Copy the HTTPS address ending in `.trycloudflare.com`. In another PowerShell window at the repository root, run `notepad mobile\app\.env.local` and set these values.

```env
EXPO_PUBLIC_API_URL=https://YOUR-NEW-TUNNEL.trycloudflare.com
EXPO_PUBLIC_WEB_URL=http://localhost:3000
```

Replace the entire example API URL with the address you copied. If the file has other settings, keep them. Use `localhost:3000` for verification and password reset links opened on the PC.

After saving, recreate mobile so Expo reads the new URL, then scan the QR code in the logs with your phone.

```powershell
docker compose up -d --build --force-recreate mobile
docker compose logs --follow --tail 80 mobile
```

If the build hits the file access error above, use the manual build commands and add `--force-recreate` to their `docker compose up` line. If you start a new Cloudflare tunnel, update the API URL and recreate mobile again.

### Open the development environment

1. Open the repository folder in VS Code.
2. Press **Ctrl+Shift+P**.
3. Select **Dev Containers: Reopen in Container**.
4. Wait for the initial dependency installation to finish.

VS Code should show **EchoSystem Development** in the bottom-left corner.
The repository is available at `/workspace`.

Edit frontend files in `/workspace/web` and backend files in
`/workspace/api`. Changes are saved to your computer. Keep Compose Watch
running in your host terminal so frontend changes reach the web container.

### Verify the setup

- Web: http://localhost:3000
- API health: http://localhost:5000/health

The health endpoint should return:

```json
{"status":"ok","database":"connected"}
```

Change visible text in `web/src/app/page.tsx` and save.
The browser should update automatically.

MongoDB is available to the API at `mongo:27017` inside Docker.
Each teammate has their own local database.


### MongoDB replica set

Local development uses a single-node MongoDB replica set (`rs0`)
to support multi-document transactions.

The `mongo-init` Docker Compose service automatically initializes
the replica set on first startup. Existing replica sets are
detected and initialization is skipped.

Developers do not need to run `rs.initiate()` manually.

To verify the replica set:

```bash
docker compose exec mongo mongosh --eval "rs.status()"
```

The MongoDB member should report `stateStr: "PRIMARY"`.

Replica set configuration is stored in the persistent MongoDB
volume and survives normal container restarts.

Do not use `docker compose down -v` unless you intend to remove
local database data.

Production MongoDB must also support transactions, using a
replica set or a compatible managed MongoDB deployment.


### Frontend checks

Run these in the Dev Container terminal:

```bash
cd /workspace/web
npm run lint
npx next typegen
npx tsc --noEmit
npm run build
```
These checks will also run automatically on pull requests.  Run them locally when needed to catch errors before pushing.


### Stop development

Press **Ctrl+C** in the host terminal running Compose Watch.
MongoDB data remains in its Docker volume.

Do not run `docker compose down -v` unless you intend to delete local
data and dependency volumes.

### Troubleshooting

#### Docker cannot connect to the engine
Open Docker Desktop and wait until the engine is running.

#### Port 3000 or 5000 is already allocated
Check running containers:

```powershell
docker ps
```

Stop an older EchoSystem container using that port before retrying.
Do not stop unrelated containers.

#### Dev Container fails with a Wayland or Ubuntu socket error
In Windows VS Code User settings, disable
**Dev Containers: Mount Wayland Socket**, then run
**Dev Containers: Rebuild and Reopen in Container**.

#### VS Code cannot find dependencies
Confirm you opened the project in **EchoSystem Development** and that
dependency installation finished. Use **Dev Containers: Show Container
Log** to inspect setup errors.

#### Frontend edits do not appear
Confirm Compose Watch is still running in the host terminal and that
you are editing files under `/workspace/web`.

#### Docker reports echosystem-dev-1 as an orphan
The editor container is defined in `.devcontainer/compose.yaml`.
Commands using only the root Compose file may report it as an orphan.
Do not use `--remove-orphans` while using the Dev Container.


### License
EchoSystem’s source code is published for viewing and portfolio review. No permission is granted to reuse, modify, redistribute, or deploy it without prior written permission from the copyright holders, except as permitted by applicable law or GitHub’s Terms of Service. Third-party components remain subject to their respective licenses.
