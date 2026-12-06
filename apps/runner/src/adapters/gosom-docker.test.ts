import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GosomDockerAdapter,
  parseGosomJsonLines,
  parseScrapeInput,
} from "./gosom-docker.js";

describe("GosomDockerAdapter", () => {
  it("uses Docker CLI arguments and sends the query through stdin", async () => {
    let invocation:
      | {
          dockerCommand: string;
          containerName: string;
          args: string[];
          input: string;
          timeoutMs: number;
          signal?: AbortSignal;
        }
      | undefined;

    const adapter = new GosomDockerAdapter(
      { image: "gosom/google-maps-scraper:v1.2.3", timeoutSeconds: 120 },
      async (value) => {
        invocation = value;
        return "";
      },
    );

    assert.deepEqual(await adapter.run({ query: "toko di Jepara" }), []);
    assert.ok(invocation);
    assert.equal(invocation.dockerCommand, "docker");
    assert.match(invocation.containerName, /^kekr-gosom-/);
    assert.equal(invocation.input, "toko di Jepara\n");
    assert.equal(invocation.timeoutMs, 120_000);
    assert.deepEqual(invocation.args.slice(0, 4), [
      "run",
      "--rm",
      "--interactive",
      "--name",
    ]);
    assert.ok(invocation.args.includes("gosom/google-maps-scraper:v1.2.3"));
    assert.ok(invocation.args.includes("-input"));
    assert.ok(invocation.args.includes("stdin"));
    assert.ok(invocation.args.includes("-results"));
    assert.ok(invocation.args.includes("stdout"));
    assert.ok(invocation.args.includes("-json"));
  });

  it("maps JSONL records to the Worker scrape-result contract", () => {
    const output = [
      JSON.stringify({
        place_id: "ChIJ-example",
        cid: "cid-1",
        title: "Warung Contoh",
        categories: ["Warung", "Restoran"],
        address: "Jalan Contoh",
        complete_address: {
          borough: "Kecamatan Mayong",
          city: "Jepara",
          state: "Jawa Tengah",
        },
        latitude: -6.7,
        longitude: 110.8,
        phone: "08123456789",
        web_site: "https://example.test",
        review_count: 7,
        review_rating: 4.5,
        thumbnail: "https://example.test/image.jpg",
        open_hours: { Monday: ["09:00-17:00"] },
        about: [{ name: "Fasilitas" }],
        user_reviews: [
          { published_at: "2025-01-02T03:04:05Z" },
          { posted_at_unix_micros: 1_735_789_445_000_000 },
        ],
      }),
      "",
    ].join("\n");

    assert.deepEqual(parseGosomJsonLines(output), [
      {
        place_id: "ChIJ-example",
        cid: "cid-1",
        title: "Warung Contoh",
        category: "Warung, Restoran",
        address: "Jalan Contoh",
        borough: "Kecamatan Mayong",
        latitude: -6.7,
        longitude: 110.8,
        phone: "08123456789",
        website: "https://example.test",
        thumbnail_url: "https://example.test/image.jpg",
        review_count: 7,
        review_rating: 4.5,
        last_review_at: 1_735_789_445,
        has_thumbnail: true,
        has_hours: true,
        has_about: true,
      },
    ]);
  });

  it("accepts empty results and rejects malformed or invalid result rows", () => {
    assert.deepEqual(parseGosomJsonLines(" \r\n"), []);
    assert.throws(() => parseGosomJsonLines("{bad json}"), /baris 1/);
    assert.throws(
      () => parseGosomJsonLines(JSON.stringify({ title: "No place id" })),
      /place_id pada baris 1 wajib/,
    );
    assert.throws(
      () => parseGosomJsonLines(JSON.stringify({
        place_id: "ChIJ-example",
        title: "Invalid coordinates",
        latitude: 91,
      })),
      /latitude.*rentang valid/,
    );
  });

  it("only keeps absolute HTTP(S) thumbnail URLs", () => {
    const place = (thumbnail: unknown) => JSON.stringify({
      place_id: "ChIJ-example",
      title: "Warung Contoh",
      thumbnail,
    });

    assert.equal(
      parseGosomJsonLines(place("javascript:alert(1)"))[0].thumbnail_url,
      null,
    );
    assert.equal(
      parseGosomJsonLines(place({ url: "https://example.test/photo.jpg" }))[0].thumbnail_url,
      "https://example.test/photo.jpg",
    );
    assert.throws(
      () => parseGosomJsonLines(place("not a url")),
      /thumbnail.*URL yang valid/,
    );
  });

  it("validates the claimed scrape payload before starting Docker", () => {
    assert.deepEqual(parseScrapeInput({ query: "  warung di Jepara  " }), {
      query: "warung di Jepara",
      lang: "id",
      depth: 1,
    });
    assert.throws(() => parseScrapeInput({ query: " " }), /query harus/);
    assert.throws(() => parseScrapeInput({ query: "toko", depth: 0 }), /depth harus/);
    assert.throws(() => parseScrapeInput({ query: "toko", lang: "bad code" }), /lang harus/);
  });
});
