# EchoSystem

## Local development

### Requirements
- Docker Desktop running with Linux containers
- VS Code with Microsoft’s Dev Containers extension

### Start
From the repository root in a host terminal:

docker compose up --build --watch

Then open the repository in VS Code and select:
Dev Containers: Reopen in Container

Wait for dependency installation to finish.

### Develop
Edit files under /workspace in the Dev Container.
Keep Compose Watch running in the host terminal.

- Web: http://localhost:3000
- API health: http://localhost:5000/health
- MongoDB: accessible internally to the API as mongo:27017

### Stop
Press Ctrl+C in the Compose Watch terminal.
MongoDB data persists in its Docker volume.

Do not run docker compose down -v unless intentionally deleting local data.

### Windows troubleshooting
If reopening in the Dev Container fails with a Wayland socket error,
disable “Dev Containers: Mount Wayland Socket” in VS Code User settings.