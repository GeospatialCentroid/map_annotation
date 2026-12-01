/*
 * Leaflet-IIIF 3.0.0
 * IIIF Viewer for Leaflet
 * by Jack Reed, @mejackreed
 *
 * Vendored from:
 * https://github.com/GeospatialCentroid/historic_map_explorer/blob/main/js/plugins/leaflet/leaflet-iiif.js
 *
 * This plugin attaches to the global L (Leaflet) object as a side effect.
 * Import it after Leaflet so that L is already defined.
 */

import L from 'leaflet';

L.TileLayer.Iiif = L.TileLayer.extend({
  options: {
    continuousWorld: true,
    tileSize: 256,
    updateWhenIdle: true,
    tileFormat: 'jpg',
    fitBounds: true,
    setMaxBounds: false,
  },

  initialize: function (url, options) {
    options = typeof options !== 'undefined' ? options : {};

    if (options.maxZoom) {
      this._customMaxZoom = true;
    }

    if (options.tileSize) {
      this._explicitTileSize = true;
    }

    if (options.quality) {
      this._explicitQuality = true;
    }

    options = L.setOptions(this, options);
    this._infoPromise = null;
    this._infoUrl = url;
    this._baseUrl = this._templateUrl();
    this._getInfo();
  },

  getTileUrl: function (coords) {
    var _this = this,
      x = coords.x,
      y = coords.y,
      zoom = _this._getZoomForUrl(),
      scale = Math.pow(2, _this.maxNativeZoom - zoom),
      tileBaseSize = _this.options.tileSize * scale,
      minx = x * tileBaseSize,
      miny = y * tileBaseSize,
      maxx = Math.min(minx + tileBaseSize, _this.x),
      maxy = Math.min(miny + tileBaseSize, _this.y);

    var xDiff = maxx - minx;
    var yDiff = maxy - miny;

    var size = Math.ceil(xDiff / scale) + ',';
    if (_this.type === 'ImageService3') {
      size = size + Math.ceil(yDiff / scale);
    }

    return L.Util.template(
      this._baseUrl,
      L.extend(
        {
          format: _this.options.tileFormat,
          quality: _this.quality,
          region: [minx, miny, xDiff, yDiff].join(','),
          rotation: 0,
          size: size,
        },
        this.options
      )
    );
  },

  onAdd: function (map) {
    var _this = this;

    Promise.all([_this._infoPromise])
      .then(function () {
        _this._imageSizesOriginal = _this._imageSizes.slice(0);

        map._layersMaxZoom = _this.maxZoom;

        L.TileLayer.prototype.onAdd.call(_this, map);

        var smallestImage = _this._imageSizes[0];
        var mapSize = _this._map.getSize();
        var newMinZoom = 0;
        for (var i = 1; i <= 5; i++) {
          if (smallestImage.x > mapSize.x || smallestImage.y > mapSize.y) {
            smallestImage = smallestImage.divideBy(2);
            _this._imageSizes.unshift(smallestImage);
            newMinZoom = -i;
          } else {
            break;
          }
        }
        _this.options.minZoom = newMinZoom;
        _this.options.minNativeZoom = newMinZoom;
        _this._prev_map_layersMinZoom = _this._map._layersMinZoom;
        _this._map._layersMinZoom = newMinZoom;

        if (_this.options.fitBounds) {
          _this._fitBounds();
        }

        if (_this.options.setMaxBounds) {
          _this._setMaxBounds();
        }

        _this.on('tileload', function (tile) {
          var height = tile.tile.naturalHeight,
            width = tile.tile.naturalWidth;
          if (height === 256 && width === 256) return;
          tile.tile.style.width = width + 'px';
          tile.tile.style.height = height + 'px';
        });
      })
      .catch(function (err) {
        console.error('[leaflet-iiif] onAdd error:', err);
      });
  },

  onRemove: function (map) {
    var _this = this;
    map._layersMinZoom = _this._prev_map_layersMinZoom;
    _this._imageSizes = _this._imageSizesOriginal;
    if (_this.options.setMaxBounds) {
      map.setMaxBounds(null);
    }
    L.TileLayer.prototype.onRemove.call(_this, map);
  },

  _fitBounds: function () {
    var _this = this;
    var initialZoom = _this._getInitialZoom(_this._map.getSize());
    var offset = _this._imageSizes.length - 1 - _this.options.maxNativeZoom;
    var imageSize = _this._imageSizes[initialZoom + offset];
    var sw = _this._map.options.crs.pointToLatLng(L.point(0, imageSize.y), initialZoom);
    var ne = _this._map.options.crs.pointToLatLng(L.point(imageSize.x, 0), initialZoom);
    var bounds = L.latLngBounds(sw, ne);
    _this._map.fitBounds(bounds, true);
  },

  _setMaxBounds: function () {
    var _this = this;
    var initialZoom = _this._getInitialZoom(_this._map.getSize());
    var imageSize = _this._imageSizes[initialZoom];
    var sw = _this._map.options.crs.pointToLatLng(L.point(0, imageSize.y), initialZoom);
    var ne = _this._map.options.crs.pointToLatLng(L.point(imageSize.x, 0), initialZoom);
    var bounds = L.latLngBounds(sw, ne);
    _this._map.setMaxBounds(bounds, true);
  },

  _getInfo: function () {
    var _this = this;

    _this._infoPromise = fetch(_this._infoUrl)
      .then(function (response) {
        return response.json();
      })
      .catch(function (err) {
        console.error('[leaflet-iiif] info.json fetch error:', err);
      })
      .then(function (data) {
        _this.y = data.height;
        _this.x = data.width;

        var tierSizes = [],
          imageSizes = [],
          scale,
          width_,
          height_,
          tilesX_,
          tilesY_;

        if (data.profile instanceof Array) {
          _this.profile = data.profile[0];
        } else {
          _this.profile = data.profile;
        }
        _this.type = data.type;

        _this._setQuality();

        if (!_this._explicitTileSize) {
          _this.options.tileSize = 256;
          if (data.tiles) {
            _this.options.tileSize = data.tiles[0].width;
          } else if (data.tile_width) {
            _this.options.tileSize = data.tile_width;
          }
        }

        function ceilLog2(x) {
          return Math.ceil(Math.log(x) / Math.LN2);
        }

        _this.maxNativeZoom = Math.max(
          ceilLog2(_this.x / _this.options.tileSize),
          ceilLog2(_this.y / _this.options.tileSize),
          0
        );
        _this.options.maxNativeZoom = _this.maxNativeZoom;

        if (_this._customMaxZoom && _this.options.maxZoom > _this.maxNativeZoom) {
          _this.maxZoom = _this.options.maxZoom;
        } else {
          _this.maxZoom = _this.maxNativeZoom;
        }

        for (var i = 0; i <= _this.maxZoom; i++) {
          scale = Math.pow(2, _this.maxNativeZoom - i);
          width_ = Math.ceil(_this.x / scale);
          height_ = Math.ceil(_this.y / scale);
          tilesX_ = Math.ceil(width_ / _this.options.tileSize);
          tilesY_ = Math.ceil(height_ / _this.options.tileSize);
          tierSizes.push([tilesX_, tilesY_]);
          imageSizes.push(L.point(width_, height_));
        }

        _this._tierSizes = tierSizes;
        _this._imageSizes = imageSizes;
      })
      .catch(function (err) {
        console.error('[leaflet-iiif] info.json parse error:', err);
      });
  },

  _setQuality: function () {
    var _this = this;
    var profileToCheck = _this.profile;

    if (_this._explicitQuality) {
      return;
    }

    if (typeof profileToCheck === 'object') {
      profileToCheck = profileToCheck['@id'];
    }

    switch (true) {
      case /^http:\/\/library\.stanford\.edu\/iiif\/image-api\/1\.1\/compliance\.html.*$/.test(
        profileToCheck
      ):
        _this.options.quality = 'native';
        break;
      default:
        _this.options.quality = 'default';
        break;
    }
  },

  _infoToBaseUrl: function () {
    return this._infoUrl.replace('info.json', '');
  },

  _templateUrl: function () {
    return this._infoToBaseUrl() + '{region}/{size}/{rotation}/{quality}.{format}';
  },

  _isValidTile: function (coords) {
    var _this = this;
    var zoom = _this._getZoomForUrl();
    var sizes = _this._tierSizes[zoom];
    var x = coords.x;
    var y = coords.y;
    if (zoom < 0 && x >= 0 && y >= 0) {
      return true;
    }
    if (!sizes) return false;
    if (x < 0 || sizes[0] <= x || y < 0 || sizes[1] <= y) {
      return false;
    } else {
      return true;
    }
  },

  _tileShouldBeLoaded: function (coords) {
    return this._isValidTile(coords);
  },

  _getInitialZoom: function (mapSize) {
    var _this = this;
    var tolerance = 0.8;
    var imageSize;
    var offset = _this._imageSizes.length - 1 - _this.options.maxNativeZoom;
    for (var i = _this._imageSizes.length - 1; i >= 0; i--) {
      imageSize = _this._imageSizes[i];
      if (imageSize.x * tolerance < mapSize.x && imageSize.y * tolerance < mapSize.y) {
        return i - offset;
      }
    }
    return 2;
  },
});

L.tileLayer.iiif = function (url, options) {
  return new L.TileLayer.Iiif(url, options);
};
