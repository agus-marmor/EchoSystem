# echosystem discovery update

This update is additive. It keeps the existing homepage, auth client, review components and current discover layout.

## what it adds

- a community score for each search result, calculated using all saved EchoSystem reviews
- a "not discovered yet" badge when the review count is zero
- a boombox-style `/surprise` game which samples Deezer search results and verifies no EchoSystem reviews exist before returning one
- the missing profile fixes: avatar layering, one review-history section and working review/comment management using the existing `ProfileReviews` component
- API client and frontend tests

The percentage is `Math.round(averageRating / 5 * 100)`. This is a normalized mean star rating, **not** a Rotten Tomatoes-style critics approval percentage, which would require a separately defined positive/negative review threshold.

## install

From `~/school/EchoSystem`:

```bash
# commit or stash your current work before changing files
unzip -o /path/to/echosystem-discovery-update.zip -d .
python3 scripts/echosystem-apply-update.py

cd web
npm run lint
npx tsc --noEmit
npm test
```

The zip contains `web/src/...` and `api/routes/...` paths relative to the repo root. The patch script modifies only `api/app.js`, `web/src/app/discover/page.tsx` and `web/src/app/profile/page.tsx`. It makes `/tmp` backups of each modified file and refuses to alter unexpected file layouts.

Do not run the prior `patch-profile.py` again. The new script includes that work.

## backend notes

The surprise selection verifies unreviewed status against EchoSystem at request time. It does not guarantee nobody on Deezer has rated the song and does not guarantee a genre-classified match. It samples Deezer search results for the genre term. Concurrent reviews may change status after a recommendation.

This introduces `GET /api/music/ratings?trackIds=...` and `GET /api/music/surprise?genre=...`. Both require backend deployment before the frontend views work. Add API integration tests for invalid inputs, empty ratings, exact aggregates and no-result cases before merging into the team's master branch.
