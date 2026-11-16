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
- Open **Profile Settings** to edit the account's profile.
- Tap **Forgot your password?** on the sign-in screen to get a link to the existing web reset form.
- **Continue with Google** uses a development build on the phone. See [Test Google sign-in on iPhone](#test-google-sign-in-on-iphone).

## Test Google sign-in on iPhone

Use the Expo account associated with this project and an Apple Developer team that can sign iOS device builds. From the repository root in PowerShell:

```powershell
cd mobile\app
npm.cmd ci
npx.cmd eas-cli@latest login
npx.cmd eas-cli@latest device:create
npx.cmd eas-cli@latest build --platform ios --profile development
```

Follow the registration link on the iPhone, select that device when EAS provisions the build, and install the finished build from the EAS link. Enable Developer Mode on the iPhone if prompted. See [Expo's iOS device build guide](https://docs.expo.dev/tutorial/eas/ios-development-build-for-devices/).

Set `EXPO_PUBLIC_API_URL` in `.env.local` to the HTTPS API URL that the phone can reach. The API must have Google OAuth configured. Its Google OAuth web client must list the API's `/api/auth/callback/google` URL, such as `https://api.echosystem.social/api/auth/callback/google` for production. Better Auth returns to `echosystem://` after processing that callback. The Google client secret belongs in the API environment. See the [API Google setup](../api/README.md#google-login).

Once the build is installed, start Metro from `mobile/app` with the PC and iPhone on the same network:

```powershell
npx.cmd expo start --dev-client
```

Scan the Metro QR to open the project in the installed development build. Sign out if needed, tap **Continue with Google**, and confirm the browser returns to EchoSystem with a signed-in session.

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
