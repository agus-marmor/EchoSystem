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
- Tap **Forgot password?** to request an email. Open the link in your Windows browser to set a new password using the web reset form. Start the `web` service for local reset links.

Run `node --test mobile/tests/genres.test.mjs` from the repository root with Node 24 to check the mobile, web and API genre catalogs together.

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
