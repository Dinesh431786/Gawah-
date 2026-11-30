import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { azureConfig } from "../../server/azure.js";
import { liveConfig } from "../../server/live.js";

/** .env.example as Compose or Node would read it after `cp .env.example .env`. */
const example = Object.fromEntries(
  readFileSync(join(import.meta.dirname, "../../.env.example"), "utf8")
    .split(/\r?\n/)
    .filter((line) => /^[A-Z_]+=/.test(line))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
);

describe("Azure settings", () => {
  it("treats an untouched copy of .env.example as no keys", () => {
    expect(example.AZURE_SPEECH_KEY).toBeTruthy();
    expect(azureConfig(example)).toBeNull();
    expect(liveConfig(example)).toBeNull();
  });

  it("treats empty values, as docker compose passes them, as no keys", () => {
    expect(azureConfig({ AZURE_SPEECH_KEY: "", AZURE_VOICELIVE_ENDPOINT: "" })).toBeNull();
    expect(liveConfig({ AZURE_SPEECH_KEY: "", AZURE_VOICELIVE_ENDPOINT: "" })).toBeNull();
  });

  it("uses a real key", () => {
    const env = { AZURE_SPEECH_KEY: "0123abcd", AZURE_VOICELIVE_ENDPOINT: "https://gawah.services.ai.azure.com" };
    expect(liveConfig(env)?.url).toContain("wss://gawah.services.ai.azure.com/voice-live/realtime");
    expect(azureConfig(env)?.endpoint).toBe("https://gawah.services.ai.azure.com");
  });
});
