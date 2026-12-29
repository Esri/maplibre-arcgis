//@ts-nocheck
import {expect, describe} from 'vitest';
import { customTest as test } from './BaseTest';
import { createCanvas } from 'canvas';

describe('Browser tests with WebGL', () => {

  describe('BasemapStyle browser tests', () => {

    test('Authenticated basemap requests complete before the map load event.', async ({setupPage}) => {
      const page = await setupPage('basemap-style-mocked.html');
      const token = 'mock+basemap/token=';
      const requests = [];
      const tileImage = createCanvas(256, 256).toBuffer('image/png');

      try {
        await page.waitForFunction(() => window.map && window.BasemapStyle);
        const serviceUrl = `${new URL(page.url()).origin}/mock-basemaps`;
        await page.setRequestInterception(true);
        page.on('request', async request => {
          const url = new URL(request.url());
          if (!url.pathname.startsWith('/mock-basemaps/')) {
            await request.continue();
            return;
          }
          requests.push(request.url());
          if (url.searchParams.get('token') !== token) {
            await request.respond({ contentType: 'application/json', body: JSON.stringify({ error: { code: 499, message: 'Token Required.' } }) });
          }
          else if (url.pathname.endsWith('/arcgis/imagery')) {
            await request.respond({ contentType: 'application/json', body: JSON.stringify({
              version: 8,
              sources: {
                imagery: { type: 'raster', url: `${serviceUrl}/imagery`, tiles: [`${serviceUrl}/imagery/{z}/{x}/{y}.png`], tileSize: 256 },
                esri: { type: 'vector', url: `${serviceUrl}/vector`, tiles: [`${serviceUrl}/vector/{z}/{x}/{y}.pbf`] }
              },
              layers: [
                { id: 'imagery', type: 'raster', source: 'imagery' },
                { id: 'vector', type: 'fill', source: 'esri', 'source-layer': 'land' }
              ]
            }) });
          }
          else if (url.pathname.endsWith('.png')) {
            await request.respond({ contentType: 'image/png', body: tileImage });
          }
          else if (url.pathname.endsWith('.pbf')) {
            await request.respond({ contentType: 'application/x-protobuf', body: Buffer.alloc(0) });
          }
          else {
            await request.respond({ contentType: 'application/json', body: JSON.stringify({
              tilejson: '2.2.0', tiles: [`${serviceUrl}/unused/{z}/{x}/{y}`], minzoom: 0, maxzoom: 1
            }) });
          }
        });

        const events = await page.evaluate(({token, serviceUrl}) => new Promise((resolve, reject) => {
          const events = [];
          window.map.on('error', event => reject(new Error(event.error.message)));
          window.map.on('load', () => resolve([...events, 'load']));
          const basemap = window.BasemapStyle.applyStyle(window.map, {
            style: 'arcgis/imagery', token, baseUrl: serviceUrl
          });
          basemap.on('BasemapStyleError', reject);
          basemap.on('BasemapStyleLoad', () => events.push('BasemapStyleLoad'));
        }), {token, serviceUrl});

        expect(events).toEqual(['BasemapStyleLoad', 'load']);
        expect(requests.some(requestUrl => new URL(requestUrl).pathname === '/mock-basemaps/imagery')).toBe(true);
        expect(requests.some(requestUrl => new URL(requestUrl).pathname === '/mock-basemaps/vector')).toBe(true);
        expect(requests.some(requestUrl => new URL(requestUrl).pathname.endsWith('.png'))).toBe(true);
        expect(requests.some(requestUrl => new URL(requestUrl).pathname.endsWith('.pbf'))).toBe(true);
        expect(requests.every(requestUrl => new URL(requestUrl).searchParams.get('token') === token)).toBe(true);
      }
      finally {
        await page.close();
      }
    }, 20000);
  })
});

// Live browser tests have been moved to Browser.live.test.ts.
