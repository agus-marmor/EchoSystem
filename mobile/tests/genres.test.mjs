import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_GENRE, GENRES } from "../app/genres.js";
import { DEFAULT_GENRE as webDefault, GENRES as webGenres } from "../../web/src/lib/genres.ts";
import { recordingGenreTags } from "../../api/services/musicbrainz.js";

test("mobile discovery offers the same labels, values, order and default as the website", () => {
  assert.deepEqual(GENRES, webGenres);
  assert.equal(DEFAULT_GENRE, webDefault);
  assert.ok(GENRES.some(({ value }) => value === DEFAULT_GENRE));
});

test("every Echo Shuffle genre supported by the API is selectable", () => {
  assert.deepEqual(GENRES.map(({ value }) => value).sort(), Object.keys(recordingGenreTags).sort());
});
