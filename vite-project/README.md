# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Hero video

The hero video is scrubbed by scrolling, so it needs a keyframe every few frames; a normal export will stutter. The page loads three sizes, smallest first, and swaps each one in once it has fully downloaded. Devices with hardware AV1 decoding get the AV1 set, all others get H.264 (`src/heroSources.js`). The master is `media/one.mp4`. To rebuild a version, fill in the values from the table:

```sh
# AV1
ffmpeg -i media/one.mp4 -an -vf "scale=WIDTH:-2:flags=lanczos" -c:v libsvtav1 -preset 5 -crf CRF -g GOP -pix_fmt yuv420p10le -svtav1-params "tune=0:pred-struct=1" -movflags +faststart public/video/hero-av1-WIDTH.mp4
# H.264
ffmpeg -i media/one.mp4 -an -vf "scale=WIDTH:-2:flags=lanczos" -c:v libx264 -preset slow -pix_fmt yuv420p -crf CRF -g GOP -keyint_min GOP -sc_threshold 0 -bf 0 -movflags +faststart public/video/hero-h264-WIDTH.mp4
```

| Codec | WIDTH | CRF | GOP |
| --- | --- | --- | --- |
| AV1 | 640 | 45 | 16 |
| AV1 | 1280 | 36 | 8 |
| AV1 | 1920 | 28 | 8 |
| H.264 | 480 | 33 | 10 |
| H.264 | 960 | 28 | 8 |
| H.264 | 1600 | 27 | 8 |
| H.264 | 1920 | 21 | 8 |

Phones held upright get versions cropped to the middle of the picture. Use the H.264 command with `crop=608:1080,` before `scale=`:

| File | Scale | CRF | GOP | Extra |
| --- | --- | --- | --- | --- |
| `hero-upright-384` | 216:384 | 37 | 15 | `fps=15,` before `scale=` |
| `hero-upright-480` | 270:480 | 30 | 12 | |
| `hero-upright-h264-1080` | 608:1080 | 25 | 8 | |
| `hero-upright-av1-1080` | 608:1080 | 30 | 8 | AV1 command |

Browsers cache these files for a day, so give a new video new file names. If its length or frame rate differs, update `FPS` and `FRAME_COUNT` in `src/hooks/useScrubVideo.js`.

## Credits

The 3D book is "[Death Note](https://sketchfab.com/3d-models/death-note-38e9f0d0c6944557b6ecf2003f5aa4bb)" by [CG.oum](https://sketchfab.com/ayoub.oumahou), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its textures were compressed to WebP for this site.
