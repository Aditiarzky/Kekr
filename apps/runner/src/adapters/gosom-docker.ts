import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";

const MAX_SCRAPE_OUTPUT_BYTES = 16 * 1024 * 1024;
const MAX_ERROR_OUTPUT_BYTES = 4 * 1024;
const MAX_QUERY_LENGTH = 512;
const MAX_DEPTH = 10;

export interface GosomScrapeInput {
  query: string;
  lang: string;
  depth: number;
}

const SCRAPE_PAYLOAD_KEYS = new Set([
  "version",
  "query",
  "lang",
  "depth",
  "fixture_id",
]);

export interface ScrapedPlace {
  place_id: string;
  cid: string | null;
  title: string;
  category: string | null;
  address: string | null;
  borough: string | null;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  website: string | null;
  thumbnail_url: string | null;
  review_count: number;
  review_rating: number | null;
  last_review_at: number | null;
  has_thumbnail: boolean;
  has_hours: boolean;
  has_about: boolean;
}

interface DockerExecution {
  dockerCommand: string;
  containerName: string;
  args: string[];
  input: string;
  timeoutMs: number;
  signal?: AbortSignal;
}

type DockerExecutor = (execution: DockerExecution) => Promise<string>;

export interface GosomDockerAdapterOptions {
  image: string;
  timeoutSeconds?: number;
  dockerCommand?: string;
}

export class GosomDockerAdapter {
  private readonly timeoutMs: number;
  private readonly dockerCommand: string;

  constructor(
    private readonly options: GosomDockerAdapterOptions,
    private readonly execute: DockerExecutor = executeDocker,
  ) {
    if (!options.image.trim()) {
      throw new Error("SCRAPER_DOCKER_IMAGE tidak boleh kosong.");
    }

    const timeoutSeconds = options.timeoutSeconds ?? 900;
    if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 30 || timeoutSeconds > 3600) {
      throw new Error("SCRAPER_TIMEOUT_SECONDS harus berupa bilangan bulat 30–3600.");
    }

    this.timeoutMs = timeoutSeconds * 1000;
    this.dockerCommand = options.dockerCommand ?? "docker";
  }

  async run(payload: unknown, signal?: AbortSignal): Promise<ScrapedPlace[]> {
    const input = parseScrapeInput(payload);
    if (signal?.aborted) {
      throw new Error("Scrape dibatalkan sebelum container dijalankan.", {
        cause: signal.reason,
      });
    }

    const containerName = `kekr-gosom-${randomUUID()}`;
    const args = [
      "run",
      "--rm",
      "--interactive",
      "--name",
      containerName,
      this.options.image,
      "-input",
      "stdin",
      "-results",
      "stdout",
      "-json",
      "-depth",
      String(input.depth),
      "-lang",
      input.lang,
      "-c",
      "1",
    ];

    const output = await this.execute({
      dockerCommand: this.dockerCommand,
      containerName,
      args,
      input: `${input.query}\n`,
      timeoutMs: this.timeoutMs,
      signal,
    });

    return parseGosomJsonLines(output);
  }
}

export function parseScrapeInput(payload: unknown): GosomScrapeInput {
  if (!isRecord(payload)) {
    throw new Error("Payload scrape harus berupa object.");
  }

  const unsupportedKey = Object.keys(payload).find((key) => !SCRAPE_PAYLOAD_KEYS.has(key));
  if (unsupportedKey) {
    throw new Error(`Field payload scrape tidak didukung: ${unsupportedKey}.`);
  }
  if (payload.version !== undefined && payload.version !== 1) {
    throw new Error(`Versi payload scrape tidak didukung: ${String(payload.version)}.`);
  }
  if (
    payload.fixture_id !== undefined &&
    (
      typeof payload.fixture_id !== "string" ||
      !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(payload.fixture_id)
    )
  ) {
    throw new Error("fixture_id harus berupa identifier lowercase yang valid.");
  }

  const query = payload.query;
  if (
    typeof query !== "string" ||
    query.trim().length === 0 ||
    query.length > MAX_QUERY_LENGTH ||
    /[\r\n]/.test(query)
  ) {
    throw new Error(`query harus berupa satu baris teks 1–${MAX_QUERY_LENGTH} karakter.`);
  }

  const lang = payload.lang ?? "id";
  if (typeof lang !== "string" || !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/.test(lang)) {
    throw new Error("lang harus berupa kode bahasa yang didukung, misalnya id.");
  }

  const depth = payload.depth ?? 1;
  if (
    typeof depth !== "number" ||
    !Number.isInteger(depth) ||
    depth < 1 ||
    depth > MAX_DEPTH
  ) {
    throw new Error(`depth harus berupa bilangan bulat 1–${MAX_DEPTH}.`);
  }

  return { query: query.trim(), lang, depth };
}

export function parseGosomJsonLines(output: string): ScrapedPlace[] {
  const places: ScrapedPlace[] = [];
  const lines = output.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) continue;

    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch (error) {
      throw new Error(`Output JSONL scraper tidak valid pada baris ${index + 1}.`, {
        cause: error,
      });
    }

    if (!isRecord(value)) {
      throw new Error(`Hasil scraper pada baris ${index + 1} bukan object JSON.`);
    }

    places.push(mapGosomPlace(value, index + 1));
  }

  return places;
}

function mapGosomPlace(value: Record<string, unknown>, line: number): ScrapedPlace {
  const placeId = readString(value.place_id, "place_id", line);
  const title = readString(value.title, "title", line);
  if (!placeId || !title) {
    throw new Error(`Hasil scraper pada baris ${line} wajib memiliki place_id dan title.`);
  }

  const completeAddress = isRecord(value.complete_address)
    ? value.complete_address
    : null;
  const category = readOptionalString(value.category, "category", line)
    ?? readCategories(value.categories, line);
  const reviewCount = readOptionalInteger(value.review_count, "review_count", line) ?? 0;
  const reviewRating = readOptionalNumber(value.review_rating, "review_rating", line);

  if (reviewCount < 0) {
    throw new Error(`review_count pada baris ${line} tidak boleh negatif.`);
  }
  if (reviewRating !== null && (reviewRating < 0 || reviewRating > 5)) {
    throw new Error(`review_rating pada baris ${line} harus berada pada rentang 0–5.`);
  }

  return {
    place_id: placeId,
    cid: readOptionalString(value.cid, "cid", line),
    title,
    category,
    address: readOptionalString(value.address, "address", line)
      ?? joinAddress(completeAddress, line),
    borough: readAddressPart(completeAddress, "borough", line),
    latitude: readCoordinate(value.latitude, "latitude", line, -90, 90),
    longitude: readCoordinate(
      value.longitude ?? value.longtitude,
      "longitude",
      line,
      -180,
      180,
    ),
    phone: readOptionalString(value.phone, "phone", line),
    website: readOptionalString(value.web_site ?? value.website, "web_site", line),
    thumbnail_url: readThumbnailUrl(value.thumbnail, line),
    review_count: reviewCount,
    review_rating: reviewRating === 0 ? null : reviewRating,
    last_review_at: findLatestReviewTimestamp(value.user_reviews, line),
    has_thumbnail: hasValue(value.thumbnail),
    has_hours: hasValue(value.open_hours),
    has_about: hasValue(value.about),
  };
}

function readThumbnailUrl(value: unknown, line: number): string | null {
  const candidate = typeof value === "string"
    ? value
    : isRecord(value)
      ? value.url ?? value.src
      : null;
  const thumbnail = readOptionalString(candidate, "thumbnail", line);
  if (!thumbnail) return null;

  let url: URL;
  try {
    url = new URL(thumbnail);
  } catch (error) {
    throw new Error(`thumbnail pada baris ${line} harus berupa URL yang valid.`, {
      cause: error,
    });
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return null;
  }
  return url.toString();
}

function readCategories(value: unknown, line: number): string | null {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`categories pada baris ${line} harus berupa daftar teks.`);
  }

  const categories = value.map((item) => item.trim()).filter(Boolean);
  return categories.length ? categories.join(", ") : null;
}

function readAddressPart(
  address: Record<string, unknown> | null,
  key: string,
  line: number,
): string | null {
  if (!address) return null;
  return readOptionalString(address[key], `complete_address.${key}`, line);
}

function joinAddress(address: Record<string, unknown> | null, line: number): string | null {
  if (!address) return null;

  const fields = ["street", "city", "postal_code", "state", "country"];
  const parts = fields
    .map((field) => readOptionalString(address[field], `complete_address.${field}`, line))
    .filter((part): part is string => part !== null);
  return parts.length ? parts.join(", ") : null;
}

function findLatestReviewTimestamp(value: unknown, line: number): number | null {
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) {
    throw new Error(`user_reviews pada baris ${line} harus berupa daftar.`);
  }

  let latest: number | null = null;
  for (const review of value) {
    if (!isRecord(review)) {
      throw new Error(`Item user_reviews pada baris ${line} harus berupa object.`);
    }

    let timestamp: number | null = null;
    if (typeof review.published_at === "string") {
      const parsed = Date.parse(review.published_at);
      if (Number.isFinite(parsed)) timestamp = Math.floor(parsed / 1000);
    }
    if (timestamp === null && typeof review.posted_at_unix_micros === "number") {
      const parsed = review.posted_at_unix_micros;
      if (Number.isSafeInteger(parsed) && parsed > 0) {
        timestamp = Math.floor(parsed / 1_000_000);
      }
    }

    if (timestamp !== null && (latest === null || timestamp > latest)) {
      latest = timestamp;
    }
  }

  return latest;
}

function readCoordinate(
  value: unknown,
  field: string,
  line: number,
  min: number,
  max: number,
): number | null {
  const coordinate = readOptionalNumber(value, field, line);
  if (coordinate === null) return null;
  if (coordinate < min || coordinate > max) {
    throw new Error(`${field} pada baris ${line} berada di luar rentang valid.`);
  }
  return coordinate;
}

function readOptionalInteger(value: unknown, field: string, line: number): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new Error(`${field} pada baris ${line} harus berupa bilangan bulat.`);
  }
  return value;
}

function readOptionalNumber(value: unknown, field: string, line: number): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${field} pada baris ${line} harus berupa angka.`);
  }
  return value;
}

function readString(value: unknown, field: string, line: number): string {
  const result = readOptionalString(value, field, line);
  if (!result) throw new Error(`${field} pada baris ${line} wajib berupa teks.`);
  return result;
}

function readOptionalString(value: unknown, field: string, line: number): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") {
    throw new Error(`${field} pada baris ${line} harus berupa teks.`);
  }
  const result = value.trim();
  return result || null;
}

function hasValue(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  if (isRecord(value)) return Object.keys(value).length > 0;
  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function executeDocker(execution: DockerExecution): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(execution.dockerCommand, execution.args, {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    const stdout: Buffer[] = [];
    let stdoutBytes = 0;
    let stderr: Buffer<ArrayBufferLike> = Buffer.alloc(0);
    let pendingFailure: Error | null = null;
    let stopping = false;
    let settled = false;

    const cleanup = () => {
      clearTimeout(timeout);
      execution.signal?.removeEventListener("abort", onAbort);
    };

    const finish = (error?: Error, output?: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve(output ?? "");
    };

    const requestStop = async (reason: Error) => {
      if (stopping || settled) return;
      stopping = true;
      pendingFailure = reason;

      try {
        await stopContainer(execution.dockerCommand, execution.containerName);
      } catch (error) {
        pendingFailure = new Error(
          `${reason.message} Docker tidak dapat mengonfirmasi penghentian container.`,
          { cause: error },
        );
      }

      if (child.exitCode === null && child.signalCode === null) child.kill();
    };

    const onAbort = () => {
      void requestStop(new Error("Scrape dibatalkan oleh runner.", {
        cause: execution.signal?.reason,
      }));
    };

    const timeout = setTimeout(() => {
      void requestStop(new Error("Scrape melewati batas waktu yang dikonfigurasi."));
    }, execution.timeoutMs);

    execution.signal?.addEventListener("abort", onAbort, { once: true });

    child.stdout.on("data", (chunk: Buffer) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > MAX_SCRAPE_OUTPUT_BYTES) {
        void requestStop(new Error("Output scraper melebihi batas 16 MiB."));
        return;
      }
      stdout.push(Buffer.from(chunk));
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr = appendTail(stderr, Buffer.from(chunk), MAX_ERROR_OUTPUT_BYTES);
    });

    child.stdin.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code !== "EPIPE") {
        void requestStop(new Error("Gagal mengirim query ke container scraper.", {
          cause: error,
        }));
      }
    });

    child.on("error", (error) => {
      finish(new Error("Tidak dapat menjalankan Docker CLI.", { cause: error }));
    });

    child.on("close", (code, signal) => {
      if (pendingFailure) {
        finish(pendingFailure);
      } else if (code !== 0) {
        const detail = stderr.toString("utf8").trim();
        finish(new Error(
          `Docker scraper berhenti dengan code ${code ?? signal ?? "unknown"}${detail ? `: ${detail}` : ""}`,
        ));
      } else {
        finish(undefined, Buffer.concat(stdout).toString("utf8"));
      }
    });

    child.stdin.end(execution.input);
  });
}

function stopContainer(dockerCommand: string, containerName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(dockerCommand, ["stop", "--time", "5", containerName], {
      stdio: "ignore",
      windowsHide: true,
    });
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error("Perintah docker stop melewati batas waktu."));
    }, 10_000);

    child.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once("close", (code) => {
      clearTimeout(timeout);
      if (code === 0) resolve();
      else reject(new Error(`docker stop keluar dengan code ${code ?? "unknown"}.`));
    });
  });
}

function appendTail(
  current: Buffer<ArrayBufferLike>,
  chunk: Buffer<ArrayBufferLike>,
  maxBytes: number,
): Buffer<ArrayBufferLike> {
  const combined = Buffer.concat([current, chunk]);
  return combined.length > maxBytes
    ? combined.subarray(combined.length - maxBytes)
    : combined;
}
