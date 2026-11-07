# EchoSystem Mobile

Expo and React Native application located in mobile/app.

## Requirements
c
- Docker running
- Expo Go installed on your phone
- An Expo account
- Internet access on both devices

## Start development

From the repository root:

```bash
docker compose up --build --watch mobile
```

Metro runs inside Docker and uses an ngrok tunnel.
Your phone does not need to share the computer's local network.

## First-time Expo login

In another terminal:

```bash
docker compose exec mobile npx expo login --no-browser
docker compose restart mobile
```

If your account uses GitHub sign-in, create an Expo password in your
Expo account settings for CLI login.

On iPhone, sign into the same Expo account in Expo Go.
Scan the terminal QR code using the Camera app.

Each developer uses their own account. CLI login data persists in the
local mobile_expo_home Docker volume.

## Editing

Edit files under mobile/app.
Compose Watch syncs changes and Expo Fast Refresh updates the app.

Package changes rebuild the development image.
The Docker setup runs Metro; emulators run on the host computer.

## Troubleshooting

Check logs and login:

```bash
docker compose logs --tail 80 mobile
docker compose exec mobile npx expo whoami
```

If the tunnel disconnects, restart mobile and scan the latest QR code.

Do not run docker compose down -v unless you intend to delete
project volumes, including local MongoDB data.

### Planned Structure

- **app/** - Screens and navigation.
- **components/** - Reusable UI components for songs, ratings, and reviews.
- **assets/** - Images, icons and fonts.
- **data/** - Mock data for testing.
- **lib/** - API requests and helper functions.
- **types/** - TypeScript types.

### Progress

- [ ] Create basic navigation
- [ ] Build song and rating screens
- [ ] Connect to backend API
- [ ] Test mobile functionality
