# Visual Block Image Processing App (Mathematical Morphology)

A React + ReactFlow app to study Mathematical Morphology by wiring a node graph (Images, Parameters, Algorithms) and seeing results update in real time.

## Features

- **Interactive source images**: paint on-canvas
  - Left-drag: paint **black** (0)
  - Right-drag: paint **white** (255)
  - Upload images (auto-resized if larger than 800px)
- **Type-safe connections**: image sockets only connect to image sockets; number sockets only connect to number sockets
- **Algorithms** (grayscale/binary-friendly):
  - Basic: Invert, Threshold (Binary), Add, Subtract
  - Morphology: Erosion, Dilation, Opening, Closing, Morphological Gradient (square/circle SE)
  - Reconstruction: Geodesic Dilation, Reconstruction by Dilation, Regional Maxima
- **Duplicate to Edit**: duplicate an algorithm result into a new editable Image Source node
- **Real-time evaluation** with auto-debounce: if evaluation takes >200ms, it switches to a 500ms debounce mode

## Development

```bash
npm install
npm run dev
```

## Deploy to GitHub Pages

This repo supports two deployment paths:

- **GitHub Actions (recommended)**: `.github/workflows/deploy.yml` builds and publishes to GitHub Pages automatically on pushes to `main`.
- **Manual `gh-pages`**:

```bash
npm run deploy
```

The Vite `base` path is controlled via `BASE_PATH` (see `vite.config.js`).
