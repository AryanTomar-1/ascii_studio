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
Command Prompt to stop the server. No packages need to be installed.

## Use

1. Choose or drop an image or video.
2. Choose a frame shape and whether to show the whole image or crop it to fill.
   Adjust the detail, contrast, and colors. Videos can be previewed with Play.
3. Download the PNG, or choose WebM or MP4 and export the video.

Input videos must be no larger than 50 MB (50,000,000 bytes) and no longer than
5 minutes. These limits do not apply to images or to the exported video.

Video export records from the beginning in real time, so it takes approximately
as long as the original video. Keep the tab open while it records. Original
audio is included; the browser may play it during export. Video formats must
be supported by your browser. Higher detail and video quality use more
processing power and memory. If playback is choppy, lower the detail setting.
Output is limited to 1920 pixels wide and 2160 pixels high; the displayed
detail value shows the actual number of characters per row.
The displayed frame dimensions are used for both the preview and download.
Increasing detail adds characters. Output dimensions stop growing at the
resolution limit; extremely tall originals may have their detail limited.
MP4 export requires browser support for H.264 and AAC recording. If it is
unavailable, try a recent Chrome or Edge, or choose WebM instead.

## Publish on Vercel

This is a static website and does not need a build step. From this folder, run
`vercel --prod` and follow the login and project setup prompts. Alternatively,
import the Git repository into Vercel and set its root directory to
`ASCII_studio`. The media files remain on each visitor's device.
