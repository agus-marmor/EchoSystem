export type ReviewAuthor = {
  _id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export type ReviewSong = {
  _id: string;
  provider: string;
  providerTrackId: string;
  title: string;
  artist?: { name?: string };
  release?: { title?: string; coverUrl?: string | null };
  externalUrl?: string;
};

export type Review = {
  _id: string;
  profileId: string | null;
  songId: string;
  rating: number;
  text: string;
  author: ReviewAuthor | null;
  song?: ReviewSong | null;
  createdAt: string;
  updatedAt: string;
};

export type ReviewListResponse = {
  reviews: Review[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
};

export type ReviewLikeResponse = {
  count: number;
  likedByMe: boolean;
};

export type CreateReviewInput = {
  provider: "deezer";
  trackId: string;
  rating: number;
  text: string;
};

export type ReviewComment = {
  _id: string;
  reviewId: string;
  profileId: string;
  text: string;
  author: ReviewAuthor | null;
  createdAt: string;
  updatedAt: string;
};

export type CommentListResponse = {
  comments: ReviewComment[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
};
