import {
  beforeAll,
  afterAll,
  afterEach,
  describe,
  expect,
  it,
} from "vitest";
import mongoose from "mongoose";
import Song from "../../../models/song.js";
import { validators } from "../../../database/validators.js";
import { backfillSongGenres } from "../../../services/backfill-song-genres.js";
import { MusicBrainzError } from "../../../services/musicbrainz.js";

const fixtureIds = [];

function createSong(overrides = {}) {
  const id = new mongoose.Types.ObjectId();
  fixtureIds.push(id);

  return {
    _id: id,
    provider: "deezer",
    providerTrackId: BigInt(`0x${id.toHexString()}`).toString(),
    isrc: "QMFMF2447055",
    title: "NUEVAYoL",
    artist: {
      providerArtistId: "10583405",
      name: "Bad Bunny",
    },
    release: {
      providerReleaseId: "693008911",
      title: "DeBÍ TiRAR MáS FOToS",
      coverUrl: "https://example.com/cover.jpg",
    },
    durationSeconds: 183,
    explicit: false,
    externalUrl: "https://www.deezer.com/track/3171002981",
    metadataFetchedAt: new Date(),
    ...overrides,
  };
}

beforeAll(async () => {
  if (
    process.env.NODE_ENV !== "test" ||
    process.env.MONGODB_URI !==
      "mongodb://mongo:27017/echosystem_test"
  ) {
    throw new Error("Song tests require the isolated test database.");
  }

  await mongoose.connect(process.env.MONGODB_URI);
  expect(mongoose.connection.name).toBe("echosystem_test");

  const db = mongoose.connection.db;
  const existing = await db
    .listCollections({ name: "songs" }, { nameOnly: true })
    .toArray();

  const options = {
    validator: validators.songs,
    validationLevel: "strict",
    validationAction: "error",
  };

  if (existing.length === 0) {
    await db.createCollection("songs", options);
  } else {
    await db.command({
      collMod: "songs",
      ...options,
    });
  }

  await Song.createIndexes();
});

afterEach(async () => {
  expect(mongoose.connection.name).toBe("echosystem_test");

  await Song.collection.deleteMany({
    _id: { $in: fixtureIds },
  });

  fixtureIds.length = 0;
});

afterAll(async () => {
  await mongoose.disconnect();
});

describe("Song model", () => {
  it("reports provider failures separately and leaves songs eligible for retry", async () => {
    await Song.create(createSong());
    const failed = await backfillSongGenres(Song.collection, {
      enrich: async () => { throw new MusicBrainzError(503, "Provider unavailable"); },
    });
    expect(failed).toMatchObject({ processed: 1, failed: 1, unmatched: 0, updated: 0 });
    expect(await backfillSongGenres(Song.collection, { enrich: async () => ({}) }))
      .toMatchObject({ processed: 1, failed: 0, unmatched: 1 });
  });
  it("backfills an existing song once and preserves its original timestamps", async () => {
    const saved = await Song.create(createSong());
    const enrichment = {
      genres: ["rock"], genreSource: "musicbrainz",
      musicBrainzRecordingId: "12345678-1234-1234-1234-123456789012",
      genresFetchedAt: new Date(),
    };
    const options = { enrich: async () => enrichment };
    const preview = await backfillSongGenres(Song.collection, { ...options, dryRun: true });
    expect(preview.matched).toBe(1);
    expect((await Song.findById(saved._id)).genres).toBeUndefined();
    expect((await backfillSongGenres(Song.collection, options)).updated).toBe(1);
    expect((await backfillSongGenres(Song.collection, options)).processed).toBe(0);
    const result = await Song.findById(saved._id);
    expect(result.genres).toEqual(["rock"]);
    expect(result.updatedAt).toEqual(saved.updatedAt);
  });

  it.each([["rock", "rock"], Array(21).fill("rock")])(
    "rejects duplicate or excessive genre metadata",
    async (...genres) => {
      const song = new Song(createSong({ genres }));
      await expect(song.validate()).rejects.toMatchObject({
        errors: { genres: expect.anything() },
      });
    }
  );

  it("enforces genre validation on direct MongoDB writes", async () => {
    const input = { ...createSong({ genres: ["rock", "rock"] }), createdAt: new Date(), updatedAt: new Date() };
    await expect(Song.collection.insertOne(input)).rejects.toMatchObject({ code: 121 });
  });
  describe("Persistence", () => {
    it("persists song metadata with string provider IDs", async () => {
      const input = createSong();

      await Song.create(input);

      const saved = await Song.findById(input._id).lean();

      expect(saved.providerTrackId).toBe(input.providerTrackId);
      expect(saved.artist.providerArtistId).toBe("10583405");
      expect(saved.release.providerReleaseId).toBe("693008911");
      expect(saved.explicit).toBe(false);
      expect(saved.createdAt).toBeInstanceOf(Date);
      expect(saved.updatedAt).toBeInstanceOf(Date);
    });

    it("supports a single without ISRC or artwork", async () => {
      const input = createSong({
        title: "Standalone Single",
        release: {
          providerReleaseId: "442984025",
          title: "Standalone Single",
        },
      });

      delete input.isrc;

      const saved = await Song.create(input);

      expect(saved.release.title).toBe("Standalone Single");
      expect(saved.release.coverUrl).toBeUndefined();
      expect(saved.isrc).toBeUndefined();
    });
  });

  describe("Uniqueness", () => {
    it("rejects duplicate provider track IDs", async () => {
      const first = createSong();

      await Song.create(first);

      const duplicate = createSong({
        providerTrackId: first.providerTrackId,
      });

      await expect(Song.create(duplicate)).rejects.toMatchObject({
        code: 11000,
      });
    });
  });

  describe("Mongoose validation", () => {
    it.each([-1, 1.5])(
      "rejects invalid duration %s",
      async (durationSeconds) => {
        const song = new Song(createSong({ durationSeconds }));

        await expect(song.validate()).rejects.toMatchObject({
          errors: {
            durationSeconds: expect.anything(),
          },
        });
      }
    );
  });

  describe("MongoDB validation", () => {
    it.each([
      "missing title",
      "fractional duration",
      "negative duration",
    ])(
      "rejects %s even when Mongoose is bypassed",
      async (scenario) => {
        const input = {
          ...createSong(),
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        if (scenario === "missing title") {
          delete input.title;
        }

        if (scenario === "fractional duration") {
          input.durationSeconds = 1.5;
        }

        if (scenario === "negative duration") {
          input.durationSeconds = -1;
        }

        await expect(
          Song.collection.insertOne(input)
        ).rejects.toMatchObject({
          code: 121,
        });
      }
    );
  });
});
