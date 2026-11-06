## Web Frontend

The frontend uses Next.js, React, TypeScript, and Tailwind CSS.

### Project Structure

```text
web/
├── figma/               # Figma designs and references
├── public/
│   ├── icons/           # Icons
│   └── images/          # Images and other assets
├── src/
│   ├── app/             # Pages and routes
│   ├── components/      # Reusable components
│   ├── data/            # Mock data for testing
│   ├── lib/             # API calls and helper functions
│   └── types/           # TypeScript types
```

### Organization

I set up the folders to keep the frontend organized as we start adding features.

- **app/** - Main pages and routes for the site.
- **components/** - Shared UI elements like the navbar, song cards and ratings.
- **data/** - Sample data to work with before connecting everything to the backend.
- **lib/** - Functions for API requests and other utilities.
- **types/** - Type definitions for songs, users, reviews, etc.

### Progress

- [x] Set up the frontend folder structure
- [x] Added folders for images and icons
- [x] Separated components, data, utilities, and types
- [ ] Start building reusable components
- [ ] Work on the homepage and song pages
- [ ] Connect frontend to backend
- [ ] Test and clean up the UI


### Production deployment

The frontend runs on Oracle Cloud at [echosystem.social](https://echosystem.social).
GitHub Actions deploys it after CI passes on `master`.

See the [frontend deployment guide](./DEPLOYMENT.md) for setup, verification,
and rollback instructions.
