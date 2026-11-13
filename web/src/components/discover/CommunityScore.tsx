import type { CommunityRating } from "@/lib/discovery-api";

type CommunityScoreProps = {
  rating?: CommunityRating;
  loading?: boolean;
  error?: boolean;
};

export default function CommunityScore({ rating, loading, error }: CommunityScoreProps) {
  if (loading) {
    return <span className="text-xs text-[#A39AAC]">Checking community rating...</span>;
  }

  if (error) {
    return <span className="text-xs text-[#A39AAC]">Community rating unavailable</span>;
  }

  if (!rating || rating.count === 0 || rating.score === null) {
    return (
      <span className="rounded-full border border-[#D8FF73]/40 bg-[#D8FF73]/10 px-3 py-1.5 text-xs font-semibold text-[#D8FF73]">
        ◉ Not discovered yet
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={`Community score ${rating.score} percent from ${rating.count} reviews`}>
      <span className="rounded-full border border-[#B69AFF]/50 bg-[#372B50] px-3 py-1.5 text-sm font-bold text-[#D8FF73]">
        ★ {rating.score}%
      </span>
      <span className="text-xs text-[#A39AAC]">
        community score · {rating.count} {rating.count === 1 ? "review" : "reviews"}
      </span>
    </div>
  );
}
