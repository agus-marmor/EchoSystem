
import Link from "next/link";
import type { Song } from "@/types/song";

type SongCardProps = {
  song: Song;
  index: number;
};

export default function SongCard({
  song,
  index,
}: SongCardProps) {
  const minutes = Math.floor(song.durationMs / 60000);
  const seconds = Math.floor(
    (song.durationMs % 60000) / 1000
  );

  const duration = `${minutes}:${String(seconds).padStart(2, "0")}`;

  return (
    <article className="group flex items-center gap-4 rounded-2xl border border-[#372B50] bg-[#211B2B] p-3 transition-colors hover:border-[#8274B5] hover:bg-[#292238] sm:p-4">

      <span className="hidden w-5 text-center text-xs text-[#A99ACF] sm:block">

        {String(index + 1).padStart(2, "0")}
      </span>


      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#372B50] sm:h-20 sm:w-20">

        {song.artworkUrl ? (
          <div
            role="img"
            aria-label={`Cover artwork for ${song.album}`}
            className="h-full w-full bg-cover bg-center"
            style={{
              backgroundImage: `url("${song.artworkUrl}")`,
            }}
          />

        ) : (
          <div className="flex h-full items-center justify-center text-3xl text-[#B69AFF]">

            ♪
          </div>

        )}
      </div>


      <div className="min-w-0 flex-1">

        <h3 className="truncate font-semibold text-[#F0EBF8]">

          <Link href={`/tracks/${song.trackId}`} className="hover:text-[#B69AFF] hover:underline">{song.title}</Link>
        </h3>


        <p className="mt-1 truncate text-sm text-[#A39AAC]">

          {song.artist}
        </p>


        <p className="mt-1 truncate text-xs text-[#A99ACF]">

          {song.album}
        </p>


        {song.explicit && (
          <span className="mt-2 inline-block rounded bg-[#372B50] px-1.5 py-0.5 text-[10px] text-[#A39AAC]">

            EXPLICIT
          </span>

        )}
      </div>


      <div className="flex shrink-0 flex-col items-end gap-2">

        <span className="text-xs text-[#A39AAC]">

          {duration}
        </span>


        <span className="rounded-full border border-[#514366] bg-[#372B50] px-3 py-1 text-xs text-[#B69AFF]">

          Deezer
        </span>

      </div>

    </article>

  );
}
