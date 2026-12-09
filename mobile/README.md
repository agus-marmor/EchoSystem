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

- In **Home**, pick a genre under **Explore by genre** to open matching tracks and community ratings in **Discover**. **Echo Shuffle** uses the same genres to find an unreviewed track.
- **Home**, **Discover**, and **Profile** show where friend activity will appear when available.
- On a review or comment you wrote, tap **Edit** to save changes or **Delete** to confirm removal. Open **My reviews** from your profile to find your own posts.
- After verifying a new account and signing in, **My Profile** shows the username assigned by the API.
- Open **Profile Settings** from **My Profile** or the account menu to edit the profile. Use **Reload profile** to fetch changes saved through the website.
- Open **Create an account** to register in Expo Go. You can verify the email in Mailpit when testing locally, then sign in with email and password.
- Sign in to Expo Go with your verified email and password.
- Tap **Forgot password?** to request an email. Open the link in your Windows browser to set a new password using the web reset form. Start the `web` service for local reset links.

Run `node --test mobile/tests/genres.test.mjs` from the repository root with Node 24 to check the mobile, web and API genre catalogs together.

## Google sign-in with Better Auth

The **Continue with Google** button uses Better Auth's Expo plugin to open Google
in the browser and return to `echosystem://`. The app confirms the session before
showing the signed-in screens. Google credentials remain on the API server.

Use an installed development build for this flow. Expo Go cannot register the
EchoSystem callback scheme; its Google button explains this requirement.
Email/password sign-in still works in Expo Go.

From `mobile/app`, build an Android development APK, install it on the phone,
and then start Metro for the development client:

```bash
npx eas-cli build --platform android --profile development
npx expo start --dev-client --tunnel
```

Set `EXPO_PUBLIC_API_URL` to the reachable API before building and starting Metro
(for production API testing, `https://api.echosystem.social`). Ensure the same
value is available to the EAS build, through its environment settings or build
configuration; an ignored `.env.local` file is not uploaded to EAS. The phone must
reach that API over the network.

On the API, configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and
`BETTER_AUTH_URL`. The Google OAuth **web application** client must allow
`<BETTER_AUTH_URL>/api/auth/callback/google` as its redirect URI (for the deployed
API, `https://api.echosystem.social/api/auth/callback/google`). The existing
`echosystem://` trusted origin allows the subsequent return to the app.
This flow does not use the older `/mobile-login` device approval page.

Check successful login, cancelling the browser, restarting the app to restore
the session, calling a protected endpoint, and logout on a real development
build. Run `node --test mobile/tests/*.test.mjs` for the local automated checks.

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
