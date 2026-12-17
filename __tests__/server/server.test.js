// @vitest-environment node
/* global Buffer */
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request as httpRequest } from 'node:http';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { createAppServer } from '../../server.js';

function rawHttpRequest(port, path, { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ hostname: '127.0.0.1', port, path, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

describe('production HTTP server (server.js)', () => {
  let rootDir;
  let distDir;
  let siblingSecretDir;
  let server;
  let port;
  const middlewareSpy = vi.fn(async (_req, res) => {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ delegated: true }));
  });

  beforeAll(async () => {
    rootDir = await mkdtemp(join(tmpdir(), 'conjumastery-srv-'));
    distDir = join(rootDir, 'dist');
    siblingSecretDir = join(rootDir, 'dist-secret');

    await mkdir(join(distDir, 'assets'), { recursive: true });
    await mkdir(join(distDir, 'nested'), { recursive: true });
    await mkdir(siblingSecretDir, { recursive: true });

    await writeFile(join(distDir, 'index.html'), '<!doctype html><title>SPA</title>');
    await writeFile(join(distDir, 'sw.js'), 'self.addEventListener("fetch", () => {});');
    await writeFile(join(distDir, 'robots.txt'), 'User-agent: *\nAllow: /\n');
    await writeFile(join(distDir, 'assets', 'main-abc123.js'), 'console.log("ok");');
    await writeFile(join(distDir, 'nested', 'index.html'), '<h1>Nested</h1>');
    await writeFile(join(distDir, 'file.unknownext'), 'raw-binary');
    await writeFile(join(siblingSecretDir, 'secret.txt'), 'TOP_SECRET_DATA');

    server = createAppServer({ distDir, middleware: middlewareSpy });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await rm(rootDir, { recursive: true, force: true });
  });

  test('serves index.html with security headers, CSP, and no-cache policy', async () => {
    const res = await rawHttpRequest(port, '/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['permissions-policy']).toContain('camera=()');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
    expect(res.body).toContain('<title>SPA</title>');
  });

  test('configures bounded HTTP server timeouts to guard against slowloris hangs', () => {
    expect(server.requestTimeout).toBe(30_000);
    expect(server.headersTimeout).toBe(15_000);
    expect(server.keepAliveTimeout).toBe(5_000);
  });

  test('applies immutable caching to hashed assets and no-cache to service worker', async () => {
    const asset = await rawHttpRequest(port, '/assets/main-abc123.js');
    expect(asset.status).toBe(200);
    expect(asset.headers['content-type']).toBe('application/javascript; charset=utf-8');
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');

    const sw = await rawHttpRequest(port, '/sw.js');
    expect(sw.status).toBe(200);
    expect(sw.headers['cache-control']).toBe('no-cache');

    const robots = await rawHttpRequest(port, '/robots.txt');
    expect(robots.status).toBe(200);
    expect(robots.headers['content-type']).toBe('text/plain; charset=utf-8');
    expect(robots.headers['cache-control']).toBe('public, max-age=3600');

    const unknownMime = await rawHttpRequest(port, '/file.unknownext');
    expect(unknownMime.status).toBe(200);
    expect(unknownMime.headers['content-type']).toBe('application/octet-stream');
  });

  test('supports HEAD with empty body and rejects non-GET/HEAD with 405 and security headers', async () => {
    const head = await rawHttpRequest(port, '/assets/main-abc123.js', { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(head.headers['content-type']).toBe('application/javascript; charset=utf-8');
    expect(head.body).toBe('');

    const post = await rawHttpRequest(port, '/', { method: 'POST' });
    expect(post.status).toBe(405);
    expect(post.headers.allow).toBe('GET, HEAD');
    expect(post.headers['x-content-type-options']).toBe('nosniff');
    expect(post.headers['x-frame-options']).toBe('DENY');
  });

  test('blocks sibling-directory path traversal and encoded traversal attacks', async () => {
    const directTraversal = await rawHttpRequest(port, '/../dist-secret/secret.txt');
    expect(directTraversal.status).toBe(200);
    expect(directTraversal.body).not.toContain('TOP_SECRET_DATA');
    expect(directTraversal.body).toContain('<title>SPA</title>');

    const encodedTraversal = await rawHttpRequest(port, '/%2e%2e/dist-secret/secret.txt');
    expect(encodedTraversal.status).toBe(200);
    expect(encodedTraversal.body).not.toContain('TOP_SECRET_DATA');
    expect(encodedTraversal.body).toContain('<title>SPA</title>');
  });

  test('rejects malformed percent-encoding and null bytes with 400 Bad Request and security headers', async () => {
    const malformed = await rawHttpRequest(port, '/%E0%A4%A');
    expect(malformed.status).toBe(400);
    expect(malformed.headers['x-content-type-options']).toBe('nosniff');
    expect(malformed.headers['x-frame-options']).toBe('DENY');

    const nullByte = await rawHttpRequest(port, '/index.html%00.js');
    expect(nullByte.status).toBe(400);
    expect(nullByte.headers['x-content-type-options']).toBe('nosniff');
  });

  test('serves nested directory index, falls back to SPA index on client routes, and returns 404 for missing static assets', async () => {
    const nested = await rawHttpRequest(port, '/nested');
    expect(nested.status).toBe(200);
    expect(nested.body).toContain('<h1>Nested</h1>');

    const spaRoute = await rawHttpRequest(port, '/lessons/present-simple');
    expect(spaRoute.status).toBe(200);
    expect(spaRoute.body).toContain('<title>SPA</title>');

    const missingAsset = await rawHttpRequest(port, '/assets/missing-chunk.js');
    expect(missingAsset.status).toBe(404);
    expect(missingAsset.headers['content-type']).toBe('text/plain; charset=utf-8');
    expect(missingAsset.headers['x-content-type-options']).toBe('nosniff');
    expect(missingAsset.headers['x-frame-options']).toBe('DENY');

    const missingIconHead = await rawHttpRequest(port, '/icons/missing.png', { method: 'HEAD' });
    expect(missingIconHead.status).toBe(404);
    expect(missingIconHead.body).toBe('');
  });

  test('delegates /api/github requests to the GitHub middleware', async () => {
    const apiRes = await rawHttpRequest(port, '/api/github/status');
    expect(apiRes.status).toBe(200);
    expect(JSON.parse(apiRes.body)).toEqual({ delegated: true });
    expect(middlewareSpy).toHaveBeenCalledOnce();
  });

  test('returns a safe 500 with security headers if an async middleware throws unexpectedly', async () => {
    const crashingServer = createAppServer({
      distDir,
      middleware: async () => {
        throw new Error('unexpected internal crash');
      },
    });
    await new Promise((resolve) => crashingServer.listen(0, '127.0.0.1', resolve));
    const crashPort = crashingServer.address().port;

    try {
      const res = await rawHttpRequest(crashPort, '/api/github/status');
      expect(res.status).toBe(500);
      expect(res.body).toBe('Internal Server Error');
      expect(res.body).not.toContain('unexpected internal crash');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('DENY');
    } finally {
      await new Promise((resolve) => crashingServer.close(resolve));
    }
  });

  test('returns 404 when dist directory lacks index.html', async () => {
    const emptyDir = await mkdtemp(join(tmpdir(), 'conjumastery-empty-'));
    const emptyServer = createAppServer({ distDir: emptyDir, middleware: middlewareSpy });
    await new Promise((resolve) => emptyServer.listen(0, '127.0.0.1', resolve));
    const emptyPort = emptyServer.address().port;

    try {
      const res = await rawHttpRequest(emptyPort, '/missing');
      expect(res.status).toBe(404);
      const headRes = await rawHttpRequest(emptyPort, '/missing', { method: 'HEAD' });
      expect(headRes.status).toBe(404);
      expect(headRes.body).toBe('');
    } finally {
      await new Promise((resolve) => emptyServer.close(resolve));
      await rm(emptyDir, { recursive: true, force: true });
    }
  });

  test('serves generated 404.html with status 404 and matching headers when present, keeping 200 for known routes and static files', async () => {
    const builtRoot = await mkdtemp(join(tmpdir(), 'conjumastery-404-'));
    const builtDist = join(builtRoot, 'dist');
    const secretDir = join(builtRoot, 'dist-secret');
    const indexHtml = '<!doctype html><title>Home</title>';
    const lessonHtml = '<!doctype html><title>Leçons</title>';
    const notFoundHtml =
      '<!doctype html><title>Page introuvable | ConjuMastery</title><meta name="robots" content="noindex, follow" />';

    await mkdir(join(builtDist, 'lecons'), { recursive: true });
    await mkdir(join(builtDist, 'assets'), { recursive: true });
    await mkdir(secretDir, { recursive: true });
    await writeFile(join(builtDist, 'index.html'), indexHtml);
    await writeFile(join(builtDist, 'lecons', 'index.html'), lessonHtml);
    await writeFile(join(builtDist, '404.html'), notFoundHtml);
    await writeFile(join(builtDist, 'assets', 'main-abc123.js'), 'console.log("ok");');
    await writeFile(join(secretDir, 'secret.txt'), 'TOP_SECRET_DATA');

    const builtServer = createAppServer({ distDir: builtDist, middleware: middlewareSpy });
    await new Promise((resolve) => builtServer.listen(0, '127.0.0.1', resolve));
    const builtPort = builtServer.address().port;

    try {
      const home = await rawHttpRequest(builtPort, '/');
      expect(home.status).toBe(200);
      expect(home.body).toBe(indexHtml);

      const lesson = await rawHttpRequest(builtPort, '/lecons');
      expect(lesson.status).toBe(200);
      expect(lesson.body).toBe(lessonHtml);

      const asset = await rawHttpRequest(builtPort, '/assets/main-abc123.js');
      expect(asset.status).toBe(200);
      expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');

      const unknown = await rawHttpRequest(builtPort, '/route-inconnue?ref=1');
      expect(unknown.status).toBe(404);
      expect(unknown.body).toBe(notFoundHtml);
      expect(unknown.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(unknown.headers['cache-control']).toBe(home.headers['cache-control']);
      expect(unknown.headers['x-content-type-options']).toBe(
        home.headers['x-content-type-options'],
      );
      expect(unknown.headers['x-frame-options']).toBe(home.headers['x-frame-options']);
      expect(unknown.headers['referrer-policy']).toBe(home.headers['referrer-policy']);
      expect(unknown.headers['permissions-policy']).toBe(home.headers['permissions-policy']);
      expect(unknown.headers['content-security-policy']).toBe(
        home.headers['content-security-policy'],
      );

      const unknownHead = await rawHttpRequest(builtPort, '/route-inconnue', { method: 'HEAD' });
      expect(unknownHead.status).toBe(404);
      expect(unknownHead.body).toBe('');
      expect(unknownHead.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(unknownHead.headers['cache-control']).toBe(home.headers['cache-control']);
      expect(unknownHead.headers['content-security-policy']).toBe(
        home.headers['content-security-policy'],
      );

      const missingAsset = await rawHttpRequest(builtPort, '/assets/missing-chunk.js');
      expect(missingAsset.status).toBe(404);
      expect(missingAsset.headers['content-type']).toBe('text/plain; charset=utf-8');
      expect(missingAsset.body).toBe('Not found');

      for (const probe of ['/../dist-secret/secret.txt', '/%2e%2e/dist-secret/secret.txt']) {
        const res = await rawHttpRequest(builtPort, probe);
        expect(res.status).toBe(404);
        expect(res.body).toBe(notFoundHtml);
        expect(res.body).not.toContain('TOP_SECRET_DATA');
      }
    } finally {
      await new Promise((resolve) => builtServer.close(resolve));
      await rm(builtRoot, { recursive: true, force: true });
    }
  });

  test('returns plain-text 404 without falling back to 200 index.html if 404.html exists but cannot be read', async () => {
    const brokenDist = await mkdtemp(join(tmpdir(), 'conjumastery-404-err-'));
    await writeFile(join(brokenDist, 'index.html'), '<!doctype html><title>Home</title>');
    await mkdir(join(brokenDist, '404.html'));

    const brokenServer = createAppServer({ distDir: brokenDist, middleware: middlewareSpy });
    await new Promise((resolve) => brokenServer.listen(0, '127.0.0.1', resolve));
    const brokenPort = brokenServer.address().port;

    try {
      const res = await rawHttpRequest(brokenPort, '/route-inconnue');
      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toBe('text/plain; charset=utf-8');
      expect(res.body).toBe('Not found');
    } finally {
      await new Promise((resolve) => brokenServer.close(resolve));
      await rm(brokenDist, { recursive: true, force: true });
    }
  });
});
