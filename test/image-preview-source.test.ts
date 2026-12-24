import assert from "node:assert/strict";
import test from "node:test";
import { previewSource } from "../web/src/utils/mediaSource.js";

test("local development images use the same proxy URL for thumbnail and lightbox", () => {
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
    assert.equal(
      previewSource(
        `http://${host}:3000/files/cover.jpg?v=2`,
        "http://localhost:8888/admin/collections",
        true,
      ),
      "http://localhost:8888/files/cover.jpg?v=2",
    );
  }
});

test("production, remote images, unrelated paths and browser-created URLs stay unchanged", () => {
  const src = "http://localhost:3000/files/image.jpg";
  assert.equal(previewSource(src, "http://localhost:8888", false), src);
  assert.equal(previewSource(src, "https://store.example.com", true), src);
  for (const url of [
    "https://cdn.example.com/files/a.jpg",
    "blob:http://localhost:8888/123",
    "data:image/png;base64,AAAA",
    "/files/a.jpg",
    "http://localhost:3000/images/other.jpg",
  ]) {
    assert.equal(previewSource(url, "http://localhost:8888", true), url);
  }
});

test("development media from private store addresses uses the local proxy", () => {
  for (const host of [
    "192.168.0.1",
    "10.0.0.4",
    "172.16.0.2",
    "172.31.255.254",
  ]) {
    for (const file of ["cover.jpg", "preview.mp4"]) {
      assert.equal(
        previewSource(
          `http://${host}:3000/files/${file}?v=2`,
          "http://localhost:8888/templates",
          true,
        ),
        `http://localhost:8888/files/${file}?v=2`,
      );
    }
  }
});

test("private-address normalization stays limited to local development store files", () => {
  for (const src of [
    "http://172.15.0.1:3000/files/a.jpg",
    "http://172.32.0.1:3000/files/a.jpg",
    "http://8.8.8.8:3000/files/a.jpg",
    "http://192.168.0.1:4000/files/a.jpg",
    "http://192.168.0.1:3000/images/a.jpg",
  ]) {
    assert.equal(
      previewSource(src, "http://localhost:8888/templates", true),
      src,
    );
  }
  const src = "http://192.168.0.1:3000/files/a.jpg";
  assert.equal(previewSource(src, "http://localhost:8888", false), src);
  assert.equal(previewSource(src, "https://store.example.com", true), src);
});

test("LAN production pages resolve loopback store images and videos at the current origin", () => {
  for (const asset of ['cover.jpg', 'preview.mp4']) {
    assert.equal(previewSource(`http://localhost:3000/files/${asset}?v=2`, 'http://192.168.1.20:3000/template/test/1', false), `http://192.168.1.20:3000/files/${asset}?v=2`);
    assert.equal(previewSource(`http://127.0.0.1:3000/files/${asset}`, 'http://192.168.1.20:8888/', true), `http://192.168.1.20:8888/files/${asset}`);
  }
  assert.equal(previewSource('https://cdn.example.com/files/cover.jpg', 'http://192.168.1.20:3000/', false), 'https://cdn.example.com/files/cover.jpg');
  assert.equal(previewSource('http://localhost:4000/files/cover.jpg', 'http://192.168.1.20:3000/', false), 'http://localhost:4000/files/cover.jpg');
});
