from pathlib import Path
import shutil

root = Path.cwd()
if not (root / 'web/src/app/profile/page.tsx').exists() or not (root / 'api/app.js').exists():
    raise SystemExit('run this script from ~/school/EchoSystem (project root)')


def patch(path, transform):
    original = path.read_text()
    updated = transform(original)
    if updated == original:
        print(f'unchanged: {path}')
        return
    backup = Path('/tmp') / f'echosystem-{path.name}-{path.parent.name}.backup'
    shutil.copy2(path, backup)
    path.write_text(updated)
    print(f'updated: {path} (backup: {backup})')


def patch_api(source):
    import_line = 'import musicDiscoveryRouter from "./routes/music-discovery.js";'
    if import_line not in source:
        source = import_line + '\n' + source
    mount = 'app.use("/api/music", musicDiscoveryRouter);'
    if mount not in source:
        anchor = 'app.use("/api/music", musicRouter);'
        if anchor not in source:
            raise SystemExit('could not find music router mount in api/app.js')
        source = source.replace(anchor, mount + '\n' + anchor, 1)
    return source


def patch_discover(source):
    imp = 'import CommunityScore from "@/components/discover/CommunityScore";'
    if imp not in source:
        anchor = 'import SongCard from "@/components/songs/SongCard";'
        if anchor not in source:
            raise SystemExit('could not find SongCard import in discover/page.tsx')
        source = source.replace(anchor, anchor + '\n' + imp + '\nimport { getCommunityRatings, type CommunityRating } from "@/lib/discovery-api";', 1)

    state = '  const [communityRatings, setCommunityRatings] = useState<Record<string, CommunityRating>>({});'
    if state not in source:
        anchor = '  const [reviewSong, setReviewSong] = useState<Song | null>(null);'
        if anchor not in source:
            raise SystemExit('could not find reviewSong state in discover/page.tsx')
        source = source.replace(anchor, anchor + '\n' + state + '\n  const [ratingsLoading, setRatingsLoading] = useState(false);\n  const [ratingsError, setRatingsError] = useState(false);\n  const [ratingVersion, setRatingVersion] = useState(0);', 1)

    effect = '''
  // load ratings for the tracks currently on screen
  useEffect(() => {
    const ids = [...new Set(songs.map((song) => song.trackId))];
    if (!ids.length) return;

    const controller = new AbortController();

    async function loadRatings() {
      setRatingsLoading(true);
      setRatingsError(false);

      try {
        const results = await getCommunityRatings(ids, controller.signal);
        if (!controller.signal.aborted) setCommunityRatings(results);
      } catch {
        if (!controller.signal.aborted) setRatingsError(true);
      } finally {
        if (!controller.signal.aborted) setRatingsLoading(false);
      }
    }

    void loadRatings();
    return () => controller.abort();
  }, [songs, ratingVersion]);
'''
    if '// load ratings for the tracks currently on screen' not in source:
        anchor = '  // search deezer tracks and handle pagination'
        if anchor not in source:
            raise SystemExit('could not find search function marker in discover/page.tsx')
        source = source.replace(anchor, effect + '\n' + anchor, 1)

    card = '<SongCard song={song} index={index} />'
    score = '<CommunityScore rating={communityRatings[song.trackId]} loading={ratingsLoading} error={ratingsError} />'
    if score not in source:
        if card not in source:
            raise SystemExit('could not locate SongCard in discover/page.tsx')
        source = source.replace(card, card + '\n                      ' + score, 1)

    source = source.replace('onCreated={() => setReviewSong(null)}', 'onCreated={() => { setReviewSong(null); setRatingVersion((value) => value + 1); }}')

    if 'href="/surprise"' not in source:
        target = '<span className="rounded-full border border-[#372B50] bg-[#181420] px-3 py-2 text-xs text-[#A39AAC]">Powered by Deezer</span>'
        if target in source:
            source = source.replace(target, '<div className="flex flex-wrap items-center gap-3"><Link href="/surprise" className="rounded-xl border border-[#D8FF73]/50 bg-[#D8FF73]/10 px-4 py-2 text-xs font-semibold text-[#D8FF73] hover:bg-[#D8FF73]/20">♫ Try Echo Shuffle</Link>' + target + '</div>', 1)
        else:
            raise SystemExit('could not locate discover heading actions')
    return source


def patch_profile(source):
    imp = 'import ProfileReviews from "@/components/reviews/ProfileReviews";'
    if imp not in source:
        anchor = 'import Link from "next/link";'
        if anchor not in source:
            raise SystemExit('could not find Link import in profile/page.tsx')
        source = source.replace(anchor, anchor + '\n' + imp, 1)

    # lift the avatar over the banner while keeping the intended overlap
    source = source.replace('className="-mt-10 flex flex-wrap items-end justify-between gap-4"', 'className="relative z-10 -mt-10 flex flex-wrap items-end justify-between gap-4"')
    source = source.replace('className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4', 'className="relative z-20 flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4')

    # remove the old empty review placeholder, but keep identity and circle panels
    start_marker = '              {/* left: comments */}'
    end_marker = '              {/* right: friends */}'
    if start_marker in source and end_marker in source:
        start = source.index(start_marker)
        end = source.index(end_marker, start)
        source = source[:start] + source[end:]
        source = source.replace('lg:grid-cols-[1fr_1.4fr_1fr]', 'lg:grid-cols-2')

    if '<ProfileReviews />' not in source:
        anchor = '            {/* figma-inspired social layout */}'
        if anchor not in source:
            raise SystemExit('could not locate profile social layout marker')
        source = source.replace(anchor, '            <ProfileReviews />\n\n' + anchor, 1)
    return source


patch(root / 'api/app.js', patch_api)
patch(root / 'web/src/app/discover/page.tsx', patch_discover)
patch(root / 'web/src/app/profile/page.tsx', patch_profile)
print('the existing homepage, auth and review components were not overwritten')
