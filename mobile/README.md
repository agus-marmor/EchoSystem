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

## Use the shared API

Expo and the website use the same accounts and profiles when they point to the same Express API. Follow the [API setup](../api/README.md) to start Express, MongoDB, and Mailpit.

For a physical phone, put the Windows PC's LAN IPv4 address in `mobile/app/.env.local`.

```env
EXPO_PUBLIC_API_URL=http://YOUR_PC_IPV4:5000
EXPO_PUBLIC_WEB_URL=http://localhost:3000
```

The phone must be able to open the API's `/health` endpoint. The Metro tunnel delivers the Expo bundle. Open verification and password reset links from Mailpit in the Windows browser when using the local web URL.

- Tap **Search** in the header to search Deezer through Express.
- After verifying a new account and signing in, **My Profile** shows the username assigned by the API.
- Open **Profile Settings** from **My Profile** or the account menu to edit the profile. Use **Reload profile** to fetch changes saved through the website.
- Open **Create an account** to register in Expo Go. You can verify the email in Mailpit when testing locally, then sign in with email and password.
- **Continue with Google** works in Expo Go when Google is enabled on the API and the web origin points to the same API. Open the website from the app, sign in with Google, enter the phone's eight-character code, approve it, return to Expo Go and tap **Finish sign-in**. The code expires after ten minutes. Set `WEB_ORIGIN` to the reachable website and `EXPO_PUBLIC_API_URL` to the reachable API. For a local API, the locally running web app must also target that same API.
- Tap **Forgot password?** to request an email. Open the link in your Windows browser to set a new password using the web reset form. Start the `web` service for local reset links.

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
- [x] Connect to backend API
- [ ] Test mobile functionality
