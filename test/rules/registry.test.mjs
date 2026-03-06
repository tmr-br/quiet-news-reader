import assert from "node:assert/strict";
import test from "node:test";

import { asahiRulePack } from "../../src/rules/asahi.ts";
import { tokyoRulePack } from "../../src/rules/tokyo.ts";
import { yomiuriRulePack } from "../../src/rules/yomiuri.ts";
import {
  getRulePacks,
  isSupportedUrl,
  matchRulePack,
  resolveSiteKey
} from "../../src/rules/registry.ts";

const supportedUrls = [
  ["https://mainichi.jp/articles/20260306/k00/00m/040/123000c", "mainichi-default"],
  ["https://www.asahi.com/articles/ASV360PFYV36ULFA003M.html", "asahi-default"],
  ["https://www.yomiuri.co.jp/world/20260306-GYT1T00112/", "yomiuri-default"],
  ["https://www.sankei.com/article/20260306-ABC123XYZ/", "sankei-default"],
  ["https://www.nikkei.com/article/DGXZQOUC123450W6A300C2000000/", "nikkei-default"],
  ["https://www.tokyo-np.co.jp/article/472947", "tokyo-default"],
  ["https://www.chunichi.co.jp/article/1034567", "chunichi-default"],
  ["https://www.hokkaido-np.co.jp/article/114514/", "hokkaido-default"]
];

const excludedUrls = [
  "https://www.asahi.com/video/articles/ASV360PFYV36ULFA003M.html",
  "https://www.yomiuri.co.jp/stream/20260306-GYT1T00112/",
  "https://www.sankei.com/premium/20260306-ABC123XYZ/",
  "https://www.nikkei.com/prime/DGXZQOUC123450W6A300C2000000/",
  "https://www.tokyo-np.co.jp/feature/some-feature",
  "https://www.chunichi.co.jp/video/12345",
  "https://www.hokkaido-np.co.jp/video/114514/"
];

test("getRulePacks exposes all supported newspapers", () => {
  assert.deepEqual(
    getRulePacks().map((pack) => pack.metadata.id),
    [
      "mainichi-default",
      "asahi-default",
      "yomiuri-default",
      "sankei-default",
      "nikkei-default",
      "tokyo-default",
      "chunichi-default",
      "hokkaido-default"
    ]
  );
});

test("matchRulePack resolves supported article URLs", () => {
  for (const [url, expectedId] of supportedUrls) {
    assert.equal(matchRulePack(url)?.metadata.id, expectedId, url);
    assert.equal(isSupportedUrl(url), true, url);
  }
});

test("matchRulePack rejects excluded or invalid URLs", () => {
  for (const url of excludedUrls) {
    assert.equal(matchRulePack(url), null, url);
    assert.equal(isSupportedUrl(url), false, url);
  }

  assert.equal(matchRulePack("not a url"), null);
  assert.equal(isSupportedUrl("not a url"), false);
});

test("resolveSiteKey normalizes supported hostnames to their primary hostname", () => {
  assert.equal(resolveSiteKey("www.asahi.com"), "asahi.com");
  assert.equal(resolveSiteKey("subdomain.mainichi.jp"), "mainichi.jp");
  assert.equal(resolveSiteKey("WWW.YOMIURI.CO.JP"), "yomiuri.co.jp");
  assert.equal(resolveSiteKey("example.com"), "example.com");
});

test("site CSS captures the known regression fixes", () => {
  assert.match(asahiRulePack.css, /main#main h1\s*\{\s*background: transparent !important;/);
  assert.match(yomiuriRulePack.css, /\.layout-contents\s*\{\s*display: block !important;/);
  assert.match(
    tokyoRulePack.css,
    /\.heading-area \.cmp-misc007\s*\{\s*background: transparent !important;/
  );
});
