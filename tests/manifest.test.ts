/**
 * manifest.test.ts — principle #17: the game installs to a phone home screen and
 * opens full-bleed. Catches a manifest that does not parse, a missing maskable icon,
 * an icon path that 404s, a missing apple-touch-icon, and asserts there is NO service
 * worker. Also pins the two-external-scripts cap and the SEO assets.
 */

import { existsSync, readFileSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const RAW = read('public/manifest.webmanifest');
const HTML = read('index.html');

interface Icon {
  src: string;
  sizes: string;
  type?: string;
  purpose?: string;
}
interface Manifest {
  name?: string;
  short_name?: string;
  start_url?: string;
  scope?: string;
  display?: string;
  background_color?: string;
  theme_color?: string;
  icons?: Icon[];
}

describe('public/manifest.webmanifest', () => {
  it('parses as JSON and names the game', () => {
    expect(() => JSON.parse(RAW)).not.toThrow();
    const m = JSON.parse(RAW) as Manifest;
    expect(m.name).toBe('Teeter');
    expect(m.short_name).toBe('Teeter');
  });

  it('has the fields that make an install a standalone app', () => {
    const m = JSON.parse(RAW) as Manifest;
    expect(m.start_url).toBeTruthy();
    expect(m.scope).toBeTruthy();
    expect(m.display).toBe('standalone');
    expect(m.background_color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(m.theme_color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect((m.short_name ?? '').length).toBeLessThan(13);
  });

  it('declares 192, 512 and a 512 maskable icon that all exist', () => {
    const m = JSON.parse(RAW) as Manifest;
    const icons = m.icons ?? [];
    const at = (size: string, purpose = 'any'): Icon | undefined =>
      icons.find((i) => i.sizes === size && (i.purpose ?? 'any').split(/\s+/).includes(purpose));
    expect(at('192x192')).toBeTruthy();
    expect(at('512x512')).toBeTruthy();
    expect(at('512x512', 'maskable')).toBeTruthy();
    for (const icon of icons) {
      const path = join(ROOT, 'public', icon.src.replace(/^\//, ''));
      expect(existsSync(path), `manifest references ${icon.src} which does not exist`).toBe(true);
      expect(statSync(path).size, `${icon.src} is a trivially small placeholder`).toBeGreaterThan(1024);
    }
  });

  it('ships an apple-touch-icon file, and no orphan icons', () => {
    const path = join(ROOT, 'public/icons/apple-touch-icon.png');
    expect(existsSync(path)).toBe(true);
    expect(statSync(path).size).toBeGreaterThan(1024);
    const referenced = new Set<string>([
      ...(JSON.parse(RAW) as Manifest).icons!.map((i) => i.src.split('/').pop()!),
      'apple-touch-icon.png',
    ]);
    for (const f of readdirSync(join(ROOT, 'public/icons'))) {
      expect(referenced.has(f), `public/icons/${f} is referenced by nothing`).toBe(true);
    }
  });
});

describe('the deployed origin', () => {
  it("CNAME points at this game's own subdomain", () => {
    expect(read('public/CNAME').trim()).toBe('teeter.benrichardson.dev');
  });
  it('robots.txt and sitemap.xml agree with it', () => {
    expect(read('public/robots.txt')).toContain('https://teeter.benrichardson.dev/sitemap.xml');
    expect(read('public/sitemap.xml')).toContain('https://teeter.benrichardson.dev/');
  });
});

describe('index.html install + privacy metadata', () => {
  it('links the manifest and declares a theme-color that matches it', () => {
    expect(HTML).toMatch(/<link[^>]+rel=["']manifest["'][^>]*>/i);
    const m = JSON.parse(RAW) as Manifest;
    const tag = /<meta[^>]+name=["']theme-color["'][^>]+content=["'](#[0-9a-fA-F]{6})["']/i.exec(HTML);
    expect(tag).toBeTruthy();
    expect(tag![1].toLowerCase()).toBe((m.theme_color ?? '').toLowerCase());
  });

  it('carries the iOS-only tags', () => {
    expect(HTML).toMatch(/rel=["']apple-touch-icon["']/i);
    expect(HTML).toMatch(/name=["']apple-mobile-web-app-capable["']/i);
    expect(HTML).toMatch(/name=["']apple-mobile-web-app-title["']/i);
  });

  it('loads exactly two external scripts — the beacon and the feedback widget', () => {
    const scripts = [...HTML.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m2) => m2[1]);
    const external = scripts.filter((s) => /^https?:/.test(s));
    expect(external.sort()).toEqual([
      'https://feedback.benrichardson.dev/w.js',
      'https://static.cloudflareinsights.com/beacon.min.js',
    ]);
  });
});

describe('no service worker', () => {
  it('is registered nowhere in index.html or src/', () => {
    const files = ['index.html'];
    const walk = (dir: string): void => {
      for (const name of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
        if (name.name.startsWith('.')) continue;
        const p = `${dir}/${name.name}`;
        if (name.isDirectory()) walk(p);
        else files.push(p);
      }
    };
    walk('src');
    const offenders = files.filter((f) =>
      /serviceWorker\s*\.\s*register|navigator\.serviceWorker|workbox|registerSW/.test(read(f)),
    );
    expect(offenders).toEqual([]);
  });
});
