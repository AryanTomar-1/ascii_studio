# Glyph Studio

A local website that turns images and videos into ASCII art. Photos download as
PNG; videos download as WebM or MP4 with audio when supported by the browser. Files are processed in the browser and
are not uploaded to a server.

## Run on Windows

Open Command Prompt in this folder and run:

```cmd
python -m http.server 8000
```

Open **http://localhost:8000** in a recent Chrome or Edge. Press **Ctrl+C** in
Command Prompt to stop the server. No packages need to be installed to run the site.
The bundled media library is included. To update the bundle or run tests, install
Node.js, run `npm ci`, then use `npm run build` or `npm test`.

## Use

1. Choose or drop an image or video.
2. Choose a frame shape and whether to show the whole image or crop it to fill.
   Adjust the detail, contrast, and colors. Videos can be previewed with Play.
   Use the preview zoom buttons and scroll to inspect individual characters;
   Fit returns to the full view. Zoom does not change the downloaded artwork.
3. Download the PNG, or choose WebM or MP4 and 30 or 60 FPS, then
   export the video.

Input videos must be no larger than 50 MB (50,000,000 bytes) and no longer than
5 minutes. These limits do not apply to images or to the exported video.

Video export processes frames independently of playback speed, so it can take
longer than the original video. Keep the tab open until it finishes. Original
audio is included when present; export reports an error instead of silently
removing unsupported audio. Video decoding and encoding depend on the browser,
source codecs, and output format. Use a recent Chrome or Edge on HTTPS or
localhost. Higher detail and video quality use more processing power and
memory, and produce larger downloads. The completed video is held in memory
before download. If preview playback is choppy, lower the detail setting or use
a single character color instead of original colors. Preview can skip frames;
export processes the frames at the selected rate. A lower-frame-rate source
will repeat frames rather than create new motion. Output
is rendered at up to twice the previous resolution, limited to 3840 pixels
wide and 3840 pixels high; the
displayed detail value shows the actual number of characters per row.
The displayed frame dimensions are used for both the preview and download.
Increasing detail adds characters. Output dimensions stop growing at the
resolution limit; extremely tall originals may have their detail limited.
MP4 export requires browser support for H.264 and AAC encoding or compatible
audio copying. If it is
unavailable, try a recent Chrome or Edge, or choose WebM instead.

## Publish on Vercel

This is a static website and does not need a build step. From this folder, run
`vercel --prod` and follow the login and project setup prompts. Alternatively,
import the Git repository into Vercel and set its root directory to
`ASCII_studio`. The media files remain on each visitor's device.

The bundled [Mediabunny](https://github.com/Vanilagy/mediabunny) library is
version 1.66.6, distributed under the Mozilla Public License 2.0. Its source and
license are available from the linked project and its npm package.
