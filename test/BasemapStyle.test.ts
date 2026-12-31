//@ts-nocheck
import { describe, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest';
import { BasemapStyle, BasemapSession } from '../src/MaplibreArcGIS';
import { customTest as test } from './BaseTest';
import basemapStyleNavigationRaw from './mock/BasemapStyle/ArcGISNavigation.json';
import basemapStyleStreetsRaw from './mock/BasemapStyle/OpenStreets.json';
import customStyleRaw from './mock/BasemapStyle/CustomArcGisStyle.json';
import sessionResponseRaw from './mock/BasemapSession/valid-session.json';
import { Map, AttributionControl } from 'maplibre-gl';
import { useMock, removeMock } from './setupUnit';
import * as arcgisRestRequest from '@esri/arcgis-rest-request';

const basemapStyleNavigation = JSON.stringify(basemapStyleNavigationRaw);
const basemapStyleStreets = JSON.stringify(basemapStyleStreetsRaw);
const basemapStyleCustom = JSON.stringify(customStyleRaw);

const arcgisStyle = 'arcgis/navigation';
const imageryStyle = 'arcgis/imagery';
const openStyle = 'open/streets';
const customStyle = '9880b8168baa486a97598872995adb0c';

const customAttributionString = 'Internal distribution. For unit tests.'
const esriAttributionString = 'Powered by \<a href=\"https:\/\/www.esri.com\/\"\>Esri\<\/a\>';

const DEFAULT_BASE_URL = 'https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles';

/**
 * Tests
 */
describe('BasemapStyle unit tests', () => {
  beforeAll(async () => {
    useMock();
  });
  afterAll(() => {
    removeMock();
  });
  beforeEach(() => {
    fetchMock.resetMocks();
  });

  test('Accepts a \'style\' parameter and saves it internally.', ({apiKey}) => {
    const basemap = new BasemapStyle({
      style: arcgisStyle,
      token: apiKey,
    });
    expect(basemap.styleId).toBe(arcgisStyle);
    expect(basemap._styleUrl).toContain(arcgisStyle);
  });

  test('Throws if no \'style\' is provided', () => {
    expect(() => {
      return new BasemapStyle({});
    }).toThrow('BasemapStyle must be created with a style name, such as \'arcgis/imagery\' or \'open/streets\'.');
  });

  test('Throws if no authentication is provided.', () => {
    expect(() => {
      return new BasemapStyle({
        style: arcgisStyle
      })
    }).toThrow('https://developers.arcgis.com/documentation/security-and-authentication/get-started/');
  });

  test('Accepts an ArcGIS access token in the `token` parameter and uses it in requests.', ({apiKey}) => {
    const basemap = new BasemapStyle({
      style: arcgisStyle,
      token: apiKey
    });
    expect(basemap._token).toBe(apiKey);
    expect(basemap._styleUrl).toContain(apiKey);
  });
  /*
  test('Accepts an ArcGIS REST JS authentication manager and uses the access token in requests.', ({restJsAuthentication}) => {
    const basemap = new BasemapStyle({
      style: arcgisStyle,
      authentication: restJsAuthentication
    });
    expect(basemap._token).toBe(restJsAuthentication.token);
    expect(basemap._styleUrl).toContain(restJsAuthentication.token);
  });
  */

  test('Accepts a private \'baseUrl\' param for dev server testing.', ({apiKey}) => {
    const DEV_URL = 'https://DEVELOPMENT_URL';
    const basemap = new BasemapStyle({
      style:arcgisStyle,
      token:apiKey,
      baseUrl:DEV_URL
    });

    expect(basemap._baseUrl).toBe(DEV_URL);
    expect(basemap._styleUrl).toContain(DEV_URL);
  });

  test('Accepts a `language` preference and adds that to the basemap style', ({apiKey}) => {
    const basemap = new BasemapStyle({
      style: arcgisStyle,
      token: apiKey,
      preferences: {
        language: 'ja'
      }
    });

    expect(basemap.preferences.language).toBe('ja');
    expect(basemap._styleUrl).toContain('language=ja');
  });

  test('Accepts a `places` preference and adds that to the basemap style', ({apiKey}) => {
    const basemap = new BasemapStyle({
      style: arcgisStyle,
      token: apiKey,
      preferences: {
        places: 'all'
      }
    });

    expect(basemap.preferences.places).toBe('all');
    expect(basemap._styleUrl).toContain('places=all');
  });

  test('Accepts a `worldview` preference and adds that to the basemap style', ({apiKey}) => {
    const basemap = new BasemapStyle({
      style: arcgisStyle,
      token: apiKey,
      preferences: {
        worldview: 'unitedStatesOfAmerica'
      }
    });

    expect(basemap.preferences.worldview).toBe('unitedStatesOfAmerica');
    expect(basemap._styleUrl).toContain('worldview=unitedStatesOfAmerica');
  });

  test('Supports loading custom styles via item ID', ({apiKey}) => {

    const basemap = new BasemapStyle({
      style: customStyle,
      token: apiKey
    });

    expect(basemap._isItemId).toBeTruthy();
    expect(basemap._styleUrl).toContain(`/items/${customStyle}`);
  });

  test('Loads the style as JSON and attaches the access token to sources, sprites, and glyphs.', async ({apiKey}) => {
    const basemap = new BasemapStyle({
      style: arcgisStyle,
      token: apiKey
    });
    fetchMock.once(basemapStyleNavigation);
    const style = await basemap.loadStyle();

    expect(style.sprite).toContain(`token=${apiKey}`);
    expect(style.glyphs).toContain(`token=${apiKey}`);
    expect(style.sources['esri'].tiles[0]).toContain(`token=${apiKey}`);
    expect(style.sources['esri'].url).toContain(`token=${apiKey}`);
  })

  for (const type of ['raster', 'vector', 'raster-dem']) {
    test(`Authenticates a URL-only ${type} source.`, async () => {
      const basemap = new BasemapStyle({ style: imageryStyle, token: 'test-token' });
      fetchMock.once(JSON.stringify({ version: 8, sources: { source: { type, url: 'https://example.com/service' } }, layers: [] }));

      const style = await basemap.loadStyle();

      expect(new URL(style.sources.source.url).searchParams.get('token')).toBe('test-token');
      expect(style.sources.source.tiles).toBeUndefined();
    });
  }

  test('Replaces single or duped tokens with single token while preserving source URL parameters and fragments.', async () => {
    const token = 'test+token/with=special&characters';
    const basemap = new BasemapStyle({ style: imageryStyle, token });
    fetchMock.once(JSON.stringify({ version: 8, sources: { source: {
      type: 'raster',
      url: 'https://example.com/service?custom=value&token=old&token=duplicate#metadata',
      tiles: []
    } }, layers: [] }));

    const style = await basemap.loadStyle();
    const url = new URL(style.sources.source.url);

    expect(url.searchParams.getAll('token')).toEqual([token]);
    expect(url.searchParams.get('custom')).toBe('value');
    expect(url.hash).toBe('#metadata');
  });

  test('Preserves full URL when adding token to tiles.', async () => {
    const token = 'test+token/with=special&characters';
    const basemap = new BasemapStyle({ style: imageryStyle, token });
    fetchMock.once(JSON.stringify({ version: 8, sources: { source: {
      type: 'vector', tiles: ['https://example.com/{z}/{x}/{y}?custom=value&token=old']
    } }, layers: [] }));

    const style = await basemap.loadStyle();
    const tile = style.sources.source.tiles[0];

    expect(tile).toContain('/{z}/{x}/{y}');
    expect(new URL(tile).searchParams.getAll('token')).toEqual([token]);
    expect(new URL(tile).searchParams.get('custom')).toBe('value');
  });

  // test both string and array sprite formats
  for (const spriteArray of [false, true]) {
    test(`Preserves URL parameters when adding token to sprites of ${spriteArray ? 'array' : 'string'} type.`, async () => {
      const session = { token: 'session+token=', parentToken: 'parent+token=' };
      const basemap = new BasemapStyle({ style: imageryStyle, session });
      const spriteUrl = 'https://example.com/sprite?custom=value&token=old';
      fetchMock.once(JSON.stringify({ version: 8, sources: {}, layers: [],
        glyphs: 'https://example.com/{fontstack}/{range}.pbf?custom=value&token=old',
        sprite: spriteArray ? [{ id: 'default', url: spriteUrl }] : spriteUrl
      }));

      const style = await basemap.loadStyle();
      const glyphs = new URL(style.glyphs);
      const sprite = new URL(spriteArray ? style.sprite[0].url : style.sprite);

      expect(glyphs.searchParams.getAll('token')).toEqual([session.token]);
      expect(glyphs.searchParams.get('custom')).toBe('value');
      expect(glyphs.searchParams.get('f')).toBe('json');
      expect(style.glyphs).toContain('/{fontstack}/{range}.pbf');
      expect(sprite.searchParams.getAll('token')).toEqual([session.parentToken]);
      expect(sprite.searchParams.get('custom')).toBe('value');
      expect(sprite.searchParams.has('f')).toBe(false);
    });
  }

  test('Refreshes token in source and tile URLs without changing other credentials.', async () => {
    const oldToken = 'old+session/token=';
    const newToken = 'new+session/token=';
    const basemap = new BasemapStyle({ style: imageryStyle, session: { token: oldToken } });
    fetchMock.once(JSON.stringify({ version: 8, sources: {
      imagery: { type: 'raster', url: 'https://example.com/imagery', tiles: ['https://example.com/{z}/{x}/{y}'] },
      terrain: { type: 'raster-dem', url: 'https://example.com/terrain', tiles: [] }
    }, layers: [] }));
    const style = await basemap.loadStyle();
    delete style.sources.terrain.tiles;
    const unrelated = { type: 'vector', url: 'https://example.com/other?token=other-token', tiles: [] };
    style.sources.unrelated = structuredClone(unrelated);
    const mapSourceTiles = [`https://example.com/resolved-tiles/{z}/{x}/{y}?token=${encodeURIComponent(oldToken)}`];
    const mapSources = {
      imagery: { tiles: mapSourceTiles },
      terrain: {},
      unrelated: { tiles: [`https://example.com/other/{z}/{x}/{y}?custom=${encodeURIComponent(oldToken)}&token=${encodeURIComponent(`${oldToken}suffix`)}`] }
    };
    const glyphs = `https://example.com/{fontstack}/{range}.pbf?custom=value&token=${encodeURIComponent(oldToken)}`;
    const sprites = [{ id: 'first', url: `https://example.com/first?token=${encodeURIComponent(oldToken)}` },
      { id: 'second', url: 'https://example.com/second?token=parent-token' }];
    style.sprite = structuredClone(sprites);
    const map = {
      style: { stylesheet: style, tileManagers: { imagery: {}, terrain: {}, unrelated: {} } },
      getSource: sourceId => mapSources[sourceId],
      getGlyphs: () => glyphs,
      getSprite: () => sprites,
      setStyle: vi.fn()
    };

    basemap._updateToken(oldToken, newToken, map);

    expect(new URL(style.sources.imagery.url).searchParams.get('token')).toBe(newToken);
    expect(new URL(style.sources.terrain.url).searchParams.get('token')).toBe(newToken);
    expect(new URL(style.sources.imagery.tiles[0]).searchParams.get('token')).toBe(newToken);
    expect(style.sources.imagery.tiles[0]).toContain('/{z}/{x}/{y}');
    expect(style.sources.imagery.tiles[0]).toContain('/resolved-tiles/');
    expect(style.sources.terrain.tiles).toBeUndefined();
    expect(style.sources.unrelated).toEqual(unrelated);
    expect(new URL(style.glyphs).searchParams.get('token')).toBe(newToken);
    expect(style.glyphs).toContain('/{fontstack}/{range}.pbf');
    expect(new URL(style.sprite[0].url).searchParams.get('token')).toBe(newToken);
    expect(new URL(style.sprite[0].url).searchParams.has('f')).toBe(false);
    expect(style.sprite[1]).toEqual(sprites[1]);
    expect(map.setStyle).toHaveBeenCalledExactlyOnceWith(style);
  });

  test('Should update with the new token everywhere the old token exists independently across sources and tiles', () => {
    const basemap = new BasemapStyle({ style: imageryStyle, token: 'old+token=' });
    const oldToken = 'old+token=';
    const newToken = 'new+token=';
    const authenticatedUrl = `https://example.com/resource?token=${encodeURIComponent(oldToken)}`;
    const style = { version: 8, sources: {
      mixed: { type: 'vector', url: 'https://example.com/source?token=another-separate-credential' },
      missing: { type: 'raster', url: authenticatedUrl },
      geojson: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }
    }, layers: [], sprite: `${authenticatedUrl}&custom=value#sprite` };
    const map = {
      style: { stylesheet: style, tileManagers: { mixed: {}, missing: {}, geojson: {}, removed: {} } },
      getSource: sourceId => sourceId === 'mixed' ? { tiles: [authenticatedUrl, 'https://example.com/public'] } : undefined,
      getGlyphs: () => undefined,
      getSprite: () => [],
      setStyle: vi.fn()
    };

    basemap._updateToken(oldToken, newToken, map);

    expect(new URL(style.sources.mixed.url).searchParams.get('token')).toBe('another-separate-credential');
    expect(new URL(style.sources.mixed.tiles[0]).searchParams.get('token')).toBe(newToken);
    expect(style.sources.mixed.tiles[1]).toBe('https://example.com/public');
    expect(new URL(style.sources.missing.url).searchParams.get('token')).toBe(newToken);
    expect(style.sources.missing.tiles).toBeUndefined();
    expect(new URL(style.sprite).searchParams.get('token')).toBe(newToken);
    expect(new URL(style.sprite).searchParams.get('custom')).toBe('value');
    expect(new URL(style.sprite).hash).toBe('#sprite');
    expect(new URL(style.sprite).searchParams.has('f')).toBe(false);
    expect(map.setStyle).toHaveBeenCalledExactlyOnceWith(style);
  });

  test('Should emit one authentication error for invalid token and terminate the style load', async () => {
    const basemap = new BasemapStyle({ style: arcgisStyle, token: 'AAPK-invalid-test-key' });
    const errorHandler = vi.fn();
    const loadHandler = vi.fn();
    basemap.on('BasemapStyleError', errorHandler);
    basemap.on('BasemapStyleLoad', loadHandler);
    fetchMock.once(JSON.stringify({ error: { code: 498, message: 'Invalid token.', details: [] } }));

    await expect(basemap.loadStyle()).resolves.toBeUndefined();

    expect(errorHandler).toHaveBeenCalledTimes(1);
    expect(errorHandler.mock.calls[0][0]).toMatchObject({ code: 498, message: expect.stringContaining('Invalid token.') });
    expect(loadHandler).not.toHaveBeenCalled();
    expect(basemap.style).toBeUndefined();
  });

  test('Should leave the previous style unchanged when an update fails and apply a new style only on success', async ({apiKey}) => {
    const basemap = new BasemapStyle({ style: arcgisStyle, token: apiKey });
    fetchMock.once(basemapStyleNavigation);
    const previousStyle = await basemap.loadStyle();
    const map = { setStyle: vi.fn() };
    basemap.setMap(map);
    const applySpy = vi.spyOn(basemap, 'applyTo').mockReturnValue(map);
    const errorHandler = vi.fn();
    basemap.on('BasemapStyleError', errorHandler);
    fetchMock.once(JSON.stringify({ error: { code: 498, message: 'Invalid token.', details: [] } }));

    await expect(basemap.updateStyle({ token: 'AAPK-invalid-test-key' })).resolves.toBe(previousStyle);

    expect(errorHandler).toHaveBeenCalledTimes(1);
    expect(applySpy).not.toHaveBeenCalled();
    expect(map.setStyle).not.toHaveBeenCalled();
    expect(basemap.style).toBe(previousStyle);

    fetchMock.once(basemapStyleStreets);
    const updatedStyle = await basemap.updateStyle({ style: openStyle, token: apiKey });

    expect(updatedStyle).not.toBe(previousStyle);
    expect(applySpy).toHaveBeenCalledExactlyOnceWith(map, undefined);
    expect(errorHandler).toHaveBeenCalledTimes(1);
  });

  test('Should not continue to apply the style after authentication failure.', async () => {
    const map = { setStyle: vi.fn() };
    const applySpy = vi.spyOn(BasemapStyle.prototype, 'applyTo');
    const errorHandler = vi.fn();
    fetchMock.once(JSON.stringify({ error: { code: 498, message: 'Invalid token.', details: [] } }));

    try {
      const basemap = BasemapStyle.applyStyle(map, { style: arcgisStyle, token: 'AAPK-invalid-test-key' });
      basemap.on('BasemapStyleError', errorHandler);
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(errorHandler).toHaveBeenCalledTimes(1);
      expect(errorHandler.mock.calls[0][0]).toMatchObject({ code: 498 });
      expect(applySpy).not.toHaveBeenCalled();
      expect(map.setStyle).not.toHaveBeenCalled();
    }
    finally {
      applySpy.mockRestore();
    }
  });

  test('Should emit a single style application error once.', async () => {
    const error = new Error('Style application failed.');
    const map = { setStyle: vi.fn(() => {
      throw error;
    }) };
    const errorHandler = vi.fn();
    fetchMock.once(basemapStyleNavigation);

    const basemap = BasemapStyle.applyStyle(map, { style: arcgisStyle, token: 'AAPK-test-key' });
    basemap.on('BasemapStyleError', errorHandler);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(errorHandler).toHaveBeenCalledExactlyOnceWith(error);
    expect(map.setStyle).toHaveBeenCalledTimes(1);
  });

  test('Should catch and emit error event when loadStyle throws.', async () => {
    const error = new Error('Session authentication failed.');
    const map = { setStyle: vi.fn() };
    const errorHandler = vi.fn();
    const basemap = BasemapStyle.applyStyle(map, { style: arcgisStyle, session: Promise.reject(error) });
    basemap.on('BasemapStyleError', errorHandler);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(errorHandler).toHaveBeenCalledExactlyOnceWith(error);
    expect(map.setStyle).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('Fires a BasemapStyleLoad event when the style loads.', async ({apiKey}) => {
    const basemap = new BasemapStyle({
      style:arcgisStyle,
      token:apiKey
    });
    fetchMock.once(basemapStyleNavigation);
    basemap.loadStyle();

    const loadEventSpy = vi.fn(async () => {return new Promise(resolve => {
      basemap.on('BasemapStyleLoad', basemap => resolve(basemap));
    })})
    const style = await loadEventSpy();
    expect(style).toBe(basemap);
  });

  test('Supports a static `url()` method that returns a formatted style URL.', ({apiKey}) => {
    const styleUrl = BasemapStyle.url({
      style:arcgisStyle,
      token:apiKey
    });
    expect(styleUrl).toContain(DEFAULT_BASE_URL);
    expect(styleUrl).toContain(arcgisStyle);
    expect(styleUrl).toContain(`token=${apiKey}`);
  });

  describe('Handles map attribution properly', () => {
    test('Adds \"Powered by Esri\" to the map attribution if not already present.', ({apiKey, map}) => {
      fetchMock.once(basemapStyleNavigation).mockResponse(JSON.stringify({}));
      const basemap = BasemapStyle.applyStyle(map,{
        style:'arcgis/navigation',
        token: apiKey
      });

      setTimeout(() => {
        expect(map._controls[0].options.customAttribution).toMatch(esriAttributionString);
      },1000)
    });

    test('Accepts custom attribution and applies it to the map.', ({apiKey, map}) => {
      fetchMock.once(basemapStyleNavigation).mockResponse(JSON.stringify({}));
      const basemap = BasemapStyle.applyStyle(map,{
        style:'arcgis/navigation',
        token: apiKey,
        attributionControl: {
          customAttribution: customAttributionString
        }
      });

      setTimeout(()=>{
        expect(map._controls[0].options.customAttribution).toMatch(customAttributionString);
      },1500)
    });

    test('Does not overwrite map attribution and throws an error if custom attribution is present.', ({apiKey, loadedBasemap}) => {
      const mapDiv = document.createElement('div');
      const map = new Map({
        container: mapDiv,
        zoom: 5, // starting zoom
        center: [138.2529, 36.2048], // starting location
      });

      map.addControl(new AttributionControl({
        customAttribution: customAttributionString
      }));

      fetchMock.mockResponse(JSON.stringify({}));
      expect(() => {
        loadedBasemap.applyTo(map);
      }).toThrow('Unable to load Esri attribution');
    });

    test('Fires a BasemapAttributionLoad event when the attribution loads.', async ({apiKey}) => {
      // TODO
    });
  });

  describe('Works with a mocked \'Map\'.', () => {
    test('Allows updating the saved Map with `setMap`.', ({apiKey, map}) => {
      const basemap = new BasemapStyle({
        style:arcgisStyle,
        token:apiKey
      });

      basemap.setMap(map);
      expect(basemap._map).toBe(map);
    });

    // test('Applies the loaded style to the map with `applyTo`', async ({apiKey, loadedBasemap, map}) => {
    //   loadedBasemap.applyTo(map);

    //   expect(loadedBasemap._map).toBe(map);

    //   // TODO Map events do not fire properly -- why?
    //   const mapStyle = await new Promise(resolve => setTimeout(()=>resolve(map.getStyle()),500));

    //   expect(mapStyle.glyphs).toBe(loadedBasemap.style.glyphs);
    //   expect(mapStyle.sprite).toBe(loadedBasemap.style.sprite);
    //   expect(mapStyle.sources).toEqual(loadedBasemap.style.sources);

    //   expect(loadedBasemap.style).toMatchObject(mapStyle);
    // });

    test('`applyTo` applies MapLibre style options such as `transformStyle`, and applies them to the map.', async ({apiKey, loadedBasemap, map}) => {
      const maplibreStyleOptions = {
        transformStyle: (oldStyleIfAny, newStyle) => ({
          ...newStyle,
          layers: [
            newStyle.layers[0]
          ]
        })
      }

      fetchMock.mockResponse(JSON.stringify({}));
      loadedBasemap.applyTo(map, maplibreStyleOptions);

      const mapStyle = await new Promise(resolve => setTimeout(()=>resolve(map.getStyle()),500));
      expect(mapStyle.layers.length).toBe(1);
      fetchMock.resetMocks();
    });

    test('`applyStyle` factory method creates and loads a basemap, then applies it to a map with applyTo.', async ({apiKey, map}) => {
      fetchMock.once(basemapStyleNavigation).mockResponse(JSON.stringify({}));

      const basemap = BasemapStyle.applyStyle(map, {
        style:'arcgis/navigation',
        token: apiKey
      });
      const applyToSpy = vi.spyOn(basemap, 'applyTo');

      const mapStyle = await new Promise(resolve => setTimeout(()=>resolve(map.getStyle()),500));
      expect(basemap.style).toMatchObject(mapStyle);
      expect(applyToSpy).toBeCalled();
    });

    test('`updateStyle` changes the map style after a style already exists.', async ({apiKey, loadedBasemap, map}) => {
      fetchMock.mockResponse(JSON.stringify({}));
      loadedBasemap.applyTo(map);

      setTimeout(async () => {
        fetchMock.once(basemapStyleStreets);
        loadedBasemap.updateStyle({
          style:'open/streets'
        });

        const mapStyle = await new Promise(resolve => setTimeout(()=>resolve(map.getStyle()),500));
        expect(loadedBasemap.style).toMatchObject(mapStyle);
      },1000);
    });
  });

  // Live-network basemap tests have been moved to Basemap.live.test.ts.
});


describe('Supports basemap session authentication.', () => {
  beforeAll(() => {
    useMock();
  });
  afterAll(() => {
    removeMock();
  });
  beforeEach(() => {
    fetchMock.resetMocks();
  });

  test('Accepts an initialized BasemapSession and uses the session token for authentication.', ({basemapSession}) => {
    const basemap = new BasemapStyle({
      style: arcgisStyle,
      session: basemapSession
    });
    expect(basemap._token).toBe(basemapSession.token);
  });

  // test('Accepts a basemap session promise and resolves the promise before loading the style.', async ({apiKey}) => {
  //   fetchMock.once(JSON.stringify(sessionResponseRaw));
  //   const sessionPromise = BasemapSession.start({
  //     styleFamily: 'arcgis',
  //     token: apiKey
  //   });
  //   const basemap = new BasemapStyle({
  //     style: arcgisStyle,
  //     session: sessionPromise
  //   });
  //   fetchMock.once(basemapStyleNavigation);
  //   await basemap.loadStyle();

  //   expect(basemap._token).toBe(sessionResponseRaw.sessionToken);
  //   expect(basemap.session.token).toBeDefined();
  // });

  test('Prioritizes a basemap `session` over an API key', ({apiKey, basemapSession}) => {
    const basemap = new BasemapStyle({
      style: arcgisStyle,
      session: basemapSession,
      token: apiKey
    });
    expect(basemap._token).toBe(basemapSession.token);
  });

  test('When loading a custom style, uses the parent access token instead of the session for the initial JSON request.', async ({basemapSession}) => {

    const basemap = new BasemapStyle({
      style: customStyle,
      session: basemapSession
    });
    const requestSpy = vi.spyOn(arcgisRestRequest, 'request');

    fetchMock.once(basemapStyleCustom);
    await basemap.loadStyle();

    const authentication = arcgisRestRequest.ApiKeyManager.fromKey(basemapSession.parentToken);
    expect(requestSpy).toHaveBeenCalledWith(expect.stringContaining(customStyle), expect.objectContaining({authentication}))
  });

  test('Uses the parent token instead of the session to load sprites', async ({basemapSession}) => {
    const basemap = new BasemapStyle({
      style: arcgisStyle,
      session: basemapSession
    });
    fetchMock.once(basemapStyleNavigation);
    const style = await basemap.loadStyle();

    expect(style.sprite).toContain(`?token=${basemapSession.parentToken}`);
  });

  // Live browser/session refresh behavior is covered in Basemap.live.test.ts.
});
