"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import StarRating from "@/components/reviews/StarRating";
import {
  createReviewComment,
  deleteReview,
  deleteReviewComment,
  getReviewComments,
  getReviewLikes,
  setReviewLike,
  updateReview,
  updateReviewComment,
} from "@/lib/reviews-api";
import type { Review, ReviewComment, ReviewLikeResponse } from "@/types/review";

type ReviewCardProps = {
  review: Review;
  currentProfileId?: string;
  onUpdated?: (review: Review) => void;
  onDeleted?: (reviewId: string) => void;
};

export default function ReviewCard({ review, currentProfileId, onUpdated, onDeleted }: ReviewCardProps) {
  const { data: session } = authClient.useSession();
  const signedIn = Boolean(session?.user);
  const [likes, setLikes] = useState<ReviewLikeResponse | null>(null);
  const [comments, setComments] = useState<ReviewComment[]>([]);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsPage, setCommentsPage] = useState(1);
  const [commentsMore, setCommentsMore] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [editingComment, setEditingComment] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(Math.max(1, Math.min(5, Math.round(review.rating))));
  const [text, setText] = useState(review.text);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const owner = !!currentProfileId && review.profileId === currentProfileId;
  const name = review.author?.displayName || "Deleted listener";

  useEffect(() => {
    const controller = new AbortController();
    getReviewLikes(review._id, controller.signal).then((result) => {
      if (!controller.signal.aborted) setLikes(result);
    }).catch(() => {});
    return () => controller.abort();
  }, [review._id]);

  async function loadComments(page = 1) {
    setLoadingComments(true);
    setError("");

    try {
      const result = await getReviewComments(review._id, page);
      setComments((previous) => page === 1
        ? result.comments
        : [...previous, ...result.comments.filter((item) => !previous.some((old) => old._id === item._id))]);
      setCommentsPage(result.page);
      setCommentsMore(result.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load comments.");
    } finally {
      setLoadingComments(false);
    }
  }

  async function handleLike() {
    if (!signedIn || !likes || busy) return;
    setBusy(true);
    setError("");

    try {
      setLikes(await setReviewLike(review._id, !likes.likedByMe));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update like.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");

    try {
      const { review: updated } = await updateReview(review._id, { rating, text: text.trim() });
      onUpdated?.({ ...review, ...updated, author: review.author });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update review.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (busy || !window.confirm("Delete this review and its comments?")) return;
    setBusy(true);
    setError("");

    try {
      await deleteReview(review._id);
      onDeleted?.(review._id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete review.");
    } finally {
      setBusy(false);
    }
  }

  async function handleComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!signedIn || !commentText.trim() || busy) return;
    setBusy(true);
    setError("");

    try {
      const { comment } = await createReviewComment(review._id, commentText.trim());
      setComments((previous) => [...previous, comment]);
      setCommentText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post comment.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCommentUpdate(commentId: string) {
    if (!editingCommentText.trim() || busy) return;
    setBusy(true);
    setError("");

    try {
      const { comment } = await updateReviewComment(review._id, commentId, editingCommentText.trim());
      setComments((previous) => previous.map((old) => old._id === commentId ? comment : old));
      setEditingComment(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not edit comment.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCommentDelete(commentId: string) {
    if (busy || !window.confirm("Delete this comment?")) return;
    setBusy(true);
    setError("");

    try {
      await deleteReviewComment(review._id, commentId);
      setComments((previous) => previous.filter((item) => item._id !== commentId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete comment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="border-b border-[#372B50] px-5 py-6 text-[#F0EBF8] sm:px-7">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#514366] bg-[#372B50] font-semibold text-[#D8FF73]">
          {review.author?.avatarUrl ? <span className="h-full w-full bg-cover bg-center" role="img" aria-label={`${name} avatar`} style={{ backgroundImage: `url(${JSON.stringify(review.author.avatarUrl)})` }} /> : name.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <strong>{name}</strong>
            {review.author && <Link href={`/listeners/${review.author._id}`} className="text-xs text-[#A99ACF] hover:underline">@{review.author.username}</Link>}
            <time dateTime={review.createdAt} className="text-xs text-[#A39AAC]">· {new Date(review.createdAt).toLocaleDateString()}</time>
          </div>

          {editing ? (
            <div className="mt-4 space-y-3 rounded-xl border border-[#514366] bg-[#272134] p-4">
              <span className="block text-sm text-[#A39AAC]">Your rating</span>
              <StarRating value={rating} onChange={setRating} disabled={busy} label="Edit rating" />
              <textarea aria-label="Edit review text" rows={4} maxLength={5000} value={text} onChange={(event) => setText(event.target.value)} className="w-full rounded-lg border border-[#514366] bg-[#181420] p-3 text-sm outline-none focus:border-[#B69AFF]" />
              <div className="flex gap-3">
                <button type="button" disabled={busy || !text.trim()} onClick={() => void handleSave()} className="rounded-lg bg-[#B69AFF] px-4 py-2 text-sm font-semibold text-[#0D0B12] disabled:opacity-50">Save</button>
                <button type="button" onClick={() => { setEditing(false); setText(review.text); setRating(Math.round(review.rating)); }} className="text-sm text-[#A39AAC]">Cancel</button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-3 rounded-xl border border-[#514366] bg-[#272134] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs uppercase tracking-wider text-[#A39AAC]">Song review</span>
                  <StarRating value={review.rating} />
                </div>
                {review.song ? (
                  <div className="mt-3 flex items-center gap-3">
                    {review.song.release?.coverUrl ? (
                      <div className="h-14 w-14 shrink-0 rounded-lg bg-cover bg-center" role="img" aria-label={`Artwork for ${review.song.title}`} style={{ backgroundImage: `url(${JSON.stringify(review.song.release.coverUrl)})` }} />
                    ) : <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#372B50] text-[#D8FF73]">♫</div>}
                    <div className="min-w-0">
                      <Link href={`/tracks/${review.song.providerTrackId}`} className="block truncate font-semibold hover:text-[#B69AFF] hover:underline">{review.song.title}</Link>
                      <p className="truncate text-xs text-[#A39AAC]">{review.song.artist?.name || "Unknown artist"}</p>
                    </div>
                  </div>
                ) : <p className="mt-2 text-xs text-[#A99ACF]">Song details unavailable in this view</p>}
              </div>
              <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7">{review.text}</p>
            </>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-5 text-sm text-[#A39AAC]">
            {signedIn ? (
              <button type="button" onClick={() => void handleLike()} disabled={!likes || busy} aria-pressed={likes?.likedByMe ?? false} className="hover:text-[#FF719E] disabled:opacity-50">{likes?.likedByMe ? "♥" : "♡"} {likes?.count ?? "–"}</button>
            ) : (
              <Link href="/login" className="font-medium text-[#B69AFF] hover:underline">♡ {likes?.count ?? "–"} · Log in to like</Link>
            )}
            <button type="button" aria-expanded={commentsOpen} onClick={() => { if (!commentsOpen && !comments.length) void loadComments(); setCommentsOpen(!commentsOpen); }} className="hover:text-[#B69AFF]">◌ Comments</button>
            {owner && !editing && <button type="button" onClick={() => setEditing(true)} className="hover:text-[#B69AFF]">Edit</button>}
            {owner && <button type="button" disabled={busy} onClick={() => void handleDelete()} className="hover:text-[#FF719E] disabled:opacity-50">Delete</button>}
          </div>

          {commentsOpen && (
            <section aria-label="Review comments" className="mt-5 space-y-3 rounded-xl border border-[#514366] bg-[#211B2B] p-4">
              <h3 className="font-semibold">Comments</h3>
              {loadingComments && <p className="text-xs text-[#A39AAC]">Loading comments...</p>}
              {!loadingComments && comments.length === 0 && <p className="text-xs text-[#A39AAC]">No comments yet. Start the conversation.</p>}
              {comments.map((comment) => (
                <div key={comment._id} className="rounded-lg bg-[#272134] p-3">
                  <div className="flex flex-wrap justify-between gap-2 text-xs">
                    <strong className="text-[#B69AFF]">{comment.author?.displayName || "Deleted listener"}</strong>
                    <span className="text-[#A99ACF]">{new Date(comment.createdAt).toLocaleDateString()}</span>
                  </div>
                  {editingComment === comment._id ? (
                    <div className="mt-2 space-y-2">
                      <textarea aria-label="Edit comment" value={editingCommentText} onChange={(event) => setEditingCommentText(event.target.value)} rows={2} maxLength={2000} className="w-full rounded-lg bg-[#181420] p-2 text-sm outline-none" />
                      <button type="button" disabled={busy} onClick={() => void handleCommentUpdate(comment._id)} className="mr-3 text-xs text-[#D8FF73]">Save</button>
                      <button type="button" onClick={() => setEditingComment(null)} className="text-xs text-[#A39AAC]">Cancel</button>
                    </div>
                  ) : <p className="mt-2 whitespace-pre-wrap break-words text-sm">{comment.text}</p>}
                  {currentProfileId === comment.profileId && editingComment !== comment._id && (
                    <div className="mt-2 flex gap-4 text-xs">
                      <button type="button" onClick={() => { setEditingComment(comment._id); setEditingCommentText(comment.text); }} className="text-[#B69AFF]">Edit</button>
                      <button type="button" disabled={busy} onClick={() => void handleCommentDelete(comment._id)} className="text-[#FF719E]">Delete</button>
                    </div>
                  )}
                </div>
              ))}
              {commentsMore && <button type="button" disabled={loadingComments} onClick={() => void loadComments(commentsPage + 1)} className="text-xs text-[#B69AFF]">Load more comments</button>}
              {signedIn ? (
              <form onSubmit={(event) => void handleComment(event)} className="space-y-2">
                <textarea aria-label="Write a comment" rows={2} maxLength={2000} value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder="Join the conversation..." className="w-full rounded-xl border border-[#514366] bg-[#181420] p-3 text-sm outline-none focus:border-[#B69AFF]" />
                <button type="submit" disabled={!commentText.trim() || busy} className="rounded-lg bg-[#B69AFF] px-4 py-2 text-xs font-semibold text-[#0D0B12] disabled:opacity-50">Post comment</button>
              </form>
              ) : (
                <Link href="/login" className="inline-flex rounded-xl border border-[#8274B5] px-4 py-2.5 text-xs font-semibold text-[#B69AFF] hover:bg-[#372B50]">Log in to comment</Link>
              )}
            </section>
          )}
          {error && <p role="alert" className="mt-3 text-xs text-[#FF719E]">{error}</p>}
        </div>
      </div>
    </article>
  );
}
