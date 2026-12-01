// Minimal Leaflet stub for Jest (jsdom has no browser rendering).
const L = {
  map: jest.fn(() => ({
    setView: jest.fn().mockReturnThis(),
    fitBounds: jest.fn().mockReturnThis(),
    remove: jest.fn(),
    on: jest.fn(),
    off: jest.fn(),
    getSize: jest.fn(() => ({ x: 800, y: 600 })),
    addLayer: jest.fn(),
    removeLayer: jest.fn(),
  })),
  tileLayer: {
    iiif: jest.fn(() => ({
      addTo: jest.fn().mockReturnThis(),
      remove: jest.fn(),
    })),
  },
  CRS: {
    Simple: 'Simple',
  },
  latLngBounds: jest.fn(),
  point: jest.fn((x, y) => ({ x, y })),
};

module.exports = L;
module.exports.default = L;
