# Depthify 3D

Turn any 2D image into an interactive, watertight 3D depth-relief model right in your browser — with real-time sculpting, studio lighting presets, mobile touch controls, and instant `.GLB` / `.STL` export.

> **Live Demo:** [https://your-depthify-3d.vercel.app](https://your-depthify-3d.vercel.app) *(replace with your Vercel URL)*  
> **Repository:** [https://github.com/your-username/depthify-3d](https://github.com/your-username/depthify-3d) *(replace with your GitHub repo URL)*

---

## Features

- **Local 2D-to-3D Depth Relief Engine** — Extracts a smoothed heightfield directly in the browser from any JPG, PNG, or WebP image (no API key required) and builds a watertight textured mesh with beveled edges and a solid back shell.
- **Sample Presets & Studio GLB** — Test the viewer immediately with built-in sample images or the bundled sculptural `.GLB` model.
- **Real-Time Depth Intensity Slider (`0.1x` – `2.5x`)** — Smoothly adjusts mesh displacement and recomputes surface normals in real time without reloading the image.
- **Multi-Shape 3D Projection** — Project your uploaded 2D image and live depth displacement onto **Plane**, **Sphere**, **Cylinder**, **Box**, **Torus**, or **Cone** high-segment geometries with smooth vertex-normal displacement.
- **Interactive 3D Viewport Controls**
  - **Wireframe Mode** toggle to inspect mesh topology across all shapes.
  - **Auto-Rotate** toggle with smooth OrbitControls damping and camera reset.
  - **Lighting Preset Switcher** — Switch between **Studio**, **Neon**, and **Warm Sunset** lighting moods.
  - **Background Switcher** — Cycle between **Dark**, **Studio**, and **Grid** backdrops.
- **In-Browser 3D Export (`.GLB` & `.STL`)** — Export whichever 3D shape is currently active with its live depth displacement applied using Three.js `GLTFExporter` and `STLExporter`.
  - `.GLB` preserves materials and textures for web, Blender, and AR viewers.
  - `.STL` exports ready-to-slice geometry for 3D printing.
- **Mobile & Touch Polished** — Responsive glassmorphic dark UI with `touch-action: none` on the WebGL canvas for smooth single-finger rotation and pinch-to-zoom without accidental page scrolling.
- **Extensible Backend Hooks** — Ready-to-wire adapter templates in `src/services/imageTo3d.ts` for connecting Meshy AI or a self-hosted TripoSR API.

---

## Tech Stack

- **Framework:** [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Build Tool:** [Vite 6](https://vite.dev/)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/)
- **3D Engine:** [Three.js](https://threejs.org/) (`OrbitControls`, `RoomEnvironment`, `GLTFLoader`, `GLTFExporter`, `STLExporter`)
- **Icons:** [Lucide React](https://lucide.dev/)

---

## Local Setup

### Prerequisites

- [Node.js](https://nodejs.org/) v18+ (recommended v20+)
- `npm`

### Installation & Development

```bash
# 1. Clone the repository
git clone https://github.com/your-username/depthify-3d.git
cd depthify-3d

# 2. Install dependencies
npm install

# 3. Start the dev server
npm run dev
```

Open the local URL printed in your terminal (typically `http://localhost:5173`).

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server with HMR |
| `npm run build` | Type-check with `tsc -b` and build for production into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run generate:sample` | Regenerate the bundled sample sculpture at `public/models/sample-artifact.glb` |

---

## Project Structure

```text
├── public/
│   └── models/sample-artifact.glb   # Bundled sample 3D sculpture
├── scripts/
│   └── generate-sample-glb.mjs      # Sample GLB generator script
├── src/
│   ├── components/
│   │   ├── Header.tsx               # App header & navigation
│   │   ├── UploadScreen.tsx         # Drag-and-drop image upload & samples
│   │   ├── ProcessingScreen.tsx     # Staged conversion progress UI
│   │   ├── ViewerScreen.tsx         # Viewer layout, metadata chip & export handlers
│   │   ├── ViewerToolbar.tsx        # Depth slider, lighting presets, toggles & downloads
│   │   └── ThreeCanvas.tsx          # WebGL scene, live displacement & GLB/STL exporters
│   ├── services/
│   │   └── imageTo3d.ts             # Local depth-relief engine + API adapter templates
│   ├── types/depthify.ts            # Shared TypeScript types
│   ├── utils/
│   │   ├── format.ts                # File validation & filename/unit formatters
│   │   └── sampleImages.ts          # Built-in sample image generator
│   ├── App.tsx                      # Stage orchestration & cleanup
│   └── index.css                    # Tailwind styles, glassmorphism & range slider UI
└── .env.example                     # Optional environment variables for API providers
```

---

## Optional: Connecting External Image-to-3D APIs

By default, Depthify 3D runs 100% locally in the browser with no API keys required.  
To connect an external backend proxy (such as Meshy AI or TripoSR), copy `.env.example` to `.env` and configure `VITE_IMAGE_TO_3D_PROVIDER` along with your proxy endpoint.

---

## Deployment (Vercel)

1. Push this repository to GitHub.
2. Import the project in [Vercel](https://vercel.com/).
3. Vercel automatically detects Vite (`npm run build` → `dist/`).
4. Deploy and update the **Live Demo** link at the top of this README.

---

## License

MIT License — feel free to use and customize for your own portfolio.
