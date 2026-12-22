import assert from "node:assert/strict";
import test from "node:test";
import {
  AbortMultipartUploadCommand,
  DeleteObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { loadConfig } from "../src/config.js";
import { S3Storage } from "../src/s3-storage.js";

test("S3 committed-object deletion is idempotent but reports transient and permission failures", async (t) => {
  const config = loadConfig({
    S3_BUCKET: "gc-test",
    S3_REGION: "us-east-1",
  }).s3!;
  const storage = new S3Storage(config);
  const calls: unknown[] = [];
  let failure: Error | undefined;
  t.mock.method(S3Client.prototype, "send", async (command: unknown) => {
    calls.push(command);
    if (failure) throw failure;
    return {};
  });
  await storage.remove("done.vnt");
  const command = calls[0] as DeleteObjectCommand;
  assert.ok(command instanceof DeleteObjectCommand);
  assert.deepEqual(command.input, { Bucket: "gc-test", Key: "done.vnt" });
  failure = Object.assign(new Error("missing"), { name: "NoSuchKey" });
  await storage.remove("done.vnt");
  failure = Object.assign(new Error("denied"), { name: "AccessDenied" });
  await assert.rejects(storage.remove("done.vnt"), /denied/);
  failure = new Error("offline");
  await assert.rejects(storage.remove("done.vnt"), /offline/);
  await assert.rejects(storage.remove("../other"), /Invalid stored file name/);
});

test("S3 staging cleanup aborts multipart uploads and propagates staging deletion failures", async (t) => {
  const storage = new S3Storage(
    loadConfig({ S3_BUCKET: "gc-test", S3_REGION: "us-east-1" }).s3!,
  );
  const calls: unknown[] = [];
  t.mock.method(S3Client.prototype, "send", async (command: unknown) => {
    calls.push(command);
    if (command instanceof AbortMultipartUploadCommand)
      throw Object.assign(new Error("gone"), { name: "NoSuchUpload" });
    throw new Error("staging delete failed");
  });
  await assert.rejects(
    storage.discard({
      stagingId: "upload",
      name: "upload.vnt",
      uploadId: "multipart",
    }),
    /staging delete failed/,
  );
  assert.ok(calls[0] instanceof AbortMultipartUploadCommand);
  assert.deepEqual((calls[1] as DeleteObjectCommand).input, {
    Bucket: "gc-test",
    Key: ".uploads/upload/upload.vnt",
  });
});
