"use strict";

const $ = (id) => document.getElementById(id);
const fileInput = $("file-input");
const dropzone = $("dropzone");
const video = $("source-video");
const canvas = $("canvas");
const canvasViewport = $("canvas-viewport");
const context = canvas.getContext("2d");
const sample = document.createElement("canvas");
const sampleContext = sample.getContext("2d", { willReadFrequently: true });
const density = $("density");
const frameRatio = $("frame-ratio");
const frameFit = $("frame-fit");
const contrast = $("contrast");
const tone = $("tone");
const invert = $("invert");
const videoFormat = $("video-format");
const videoFps = $("video-fps");
const downloadButton = $("download");
const playButton = $("play");
const settings = $("settings");
const message = $("message");
const ramp = " .:-=+*#%@";
const cellWidth = 8;
const cellHeight = 14;
const maxVideoBytes = 50 * 1000 * 1000;
const maxVideoDuration = 5 * 60;
const maxOutputHeight = 3840;
const maxGridRows = 1000;
const background = "#101510";
const zoomLevels = [100, 150, 200, 300, 400, 600, 800];
const useVideoFrameCallback = typeof video.requestVideoFrameCallback === "function"
  && typeof video.cancelVideoFrameCallback === "function";

let media = null;
let objectUrl = null;
let fileName = "";
let loading = false;
let recording = null;
let cancelRequested = false;
let animation = null;
let lastFrame = 0;
let zoomIndex = 0;

function showMessage(text) {
  message.textContent = text;
}

function updateControls() {
  const busy = loading || !!recording;
  fileInput.disabled = busy;
  $("remove").disabled = busy;
  settings.disabled = busy || !media;
  downloadButton.disabled = busy || !media;
  playButton.disabled = busy;
  playButton.hidden = !media || media.kind !== "video";
  $("video-format-setting").hidden = !media || media.kind !== "video";
  $("progress-area").hidden = !recording;
  $("zoom-controls").hidden = !media;
}

function updatePreviewZoom() {
  const width = canvasViewport.clientWidth;
  const height = canvasViewport.clientHeight;
  $("zoom-value").textContent = `${zoomLevels[zoomIndex]}%`;
  $("zoom-out").disabled = zoomIndex === 0;
  $("zoom-in").disabled = zoomIndex === zoomLevels.length - 1;
  $("zoom-reset").disabled = zoomIndex === 0;
  if (!media || !width || !height) return;
  const fit = Math.min(1, width / canvas.width, height / canvas.height, 600 / canvas.height);
  const scale = fit * zoomLevels[zoomIndex] / 100;
  canvas.style.width = `${canvas.width * scale}px`;
  canvas.style.height = `${canvas.height * scale}px`;
}

new ResizeObserver(updatePreviewZoom).observe(canvasViewport);

$("format-help").textContent = "Export support depends on your browser and the video's codecs.";

function stopAnimation() {
  if (animation !== null) {
    if (useVideoFrameCallback) video.cancelVideoFrameCallback(animation);
    else cancelAnimationFrame(animation);
  }
  animation = null;
}

function scheduleAnimation() {
  animation = useVideoFrameCallback
    ? video.requestVideoFrameCallback(animate)
    : requestAnimationFrame(animate);
}

function clearMedia() {
  video.pause();
  stopAnimation();
  video.removeAttribute("src");
  video.load();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  media = null;
  fileName = "";
  zoomIndex = 0;
  canvasViewport.hidden = true;
  canvasViewport.scrollLeft = 0;
  canvasViewport.scrollTop = 0;
  updatePreviewZoom();
  canvas.hidden = true;
  $("empty-state").hidden = false;
  $("file-info").hidden = true;
  $("preview-label").textContent = "WAITING FOR YOUR FILE";
  $("status-title").textContent = "READY WHEN YOU ARE";
  $("status-detail").textContent = "Your masterpiece starts with a file.";
  $("download-label").textContent = "Download artwork";
  $("frame-dimensions").textContent = "—";
  showMessage("");
  updateControls();
}

function waitForMedia(element, eventName) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      element.removeEventListener(eventName, loaded);
      element.removeEventListener("error", failed);
    };
    const loaded = () => { cleanup(); resolve(); };
    const failed = () => { cleanup(); reject(new Error("This file could not be opened. Try a different image or video.")); };
    element.addEventListener(eventName, loaded, { once: true });
    element.addEventListener("error", failed, { once: true });
  });
}

async function loadFile(file) {
  if (!file || loading || recording) return;
  if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
    showMessage("Please choose an image or video file.");
    return;
  }
  if (file.type.startsWith("video/") && file.size > maxVideoBytes) {
    showMessage("Video must be 50 MB or smaller.");
    return;
  }
  clearMedia();
  loading = true;
  updateControls();
  $("status-title").textContent = "LOADING YOUR FILE";
  $("status-detail").textContent = "Getting the canvas ready.";
  objectUrl = URL.createObjectURL(file);
  fileName = file.name.replace(/\.[^.]+$/, "") || "artwork";

  try {
    if (file.type.startsWith("image/")) {
      const image = new Image();
      const ready = waitForMedia(image, "load");
      image.src = objectUrl;
      await ready;
      media = { kind: "image", source: image, width: image.naturalWidth, height: image.naturalHeight };
    } else {
      const ready = waitForMedia(video, "loadedmetadata");
      video.src = objectUrl;
      video.load();
      await ready;
      if (!Number.isFinite(video.duration) || video.duration <= 0) {
        throw new Error("This video has no usable duration. Please try another file.");
      }
      if (video.duration > maxVideoDuration) {
        throw new Error("Video must be 5 minutes or shorter.");
      }
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        await waitForMedia(video, "loadeddata");
      }
      media = { kind: "video", source: video, file, width: video.videoWidth, height: video.videoHeight };
    }
    if (!media.width || !media.height) throw new Error("This file has no image dimensions.");
    $("file-name").textContent = file.name;
    $("file-details").textContent = `${media.kind.toUpperCase()} · ${media.width} × ${media.height}`;
    $("file-info").hidden = false;
    $("empty-state").hidden = true;
    canvasViewport.hidden = false;
    canvas.hidden = false;
    $("preview-label").textContent = media.kind === "video" ? "VIDEO LOADED" : "IMAGE LOADED";
    $("status-title").textContent = "LOOKING GOOD";
    $("status-detail").textContent = media.kind === "video" ? "Press play to preview your video." : "Your artwork is ready to save.";
    $("download-label").textContent = media.kind === "video" ? "Export video" : "Download PNG";
    renderFrame();
    updatePreviewZoom();
    showMessage("");
  } catch (error) {
    clearMedia();
    showMessage(error.message);
  } finally {
    loading = false;
    updateControls();
  }
}

function renderFrame(videoSample) {
  if (!media) return;
  const ratio = frameRatio.value === "original" ? media.width / media.height : Number(frameRatio.value);
  const maxColumnsByRows = Math.floor(maxGridRows * cellHeight * ratio / cellWidth);
  const cols = Math.max(1, Math.min(Number(density.value), maxColumnsByRows));
  const gridWidth = cols * cellWidth;
  const gridHeight = Math.min(maxGridRows * cellHeight, gridWidth / ratio);
  const outputScale = Math.min(2, maxOutputHeight / gridHeight);
  const width = Math.max(2, Math.round(gridWidth * outputScale / 2) * 2);
  const height = Math.min(maxOutputHeight, Math.max(2, Math.round(gridHeight * outputScale / 2) * 2));
  const rows = Math.ceil(gridHeight / cellHeight);
  $("density-value").textContent = cols;
  $("frame-dimensions").textContent = `${width} × ${height} px`;
  if (sample.width !== cols || sample.height !== rows || canvas.width !== width || canvas.height !== height) {
    sample.width = cols;
    sample.height = rows;
    canvas.width = width;
    canvas.height = height;
    updatePreviewZoom();
  }
  sampleContext.fillStyle = background;
  sampleContext.fillRect(0, 0, cols, rows);
  sampleContext.imageSmoothingQuality = media.kind === "image" ? "high" : "medium";
  const scale = frameFit.value === "cover"
    ? Math.max(gridWidth / media.width, gridHeight / media.height)
    : Math.min(gridWidth / media.width, gridHeight / media.height);
  const imageWidth = media.width * scale;
  const imageHeight = media.height * scale;
  const left = (gridWidth - imageWidth) / 2;
  const top = (gridHeight - imageHeight) / 2;
  if (videoSample) {
    videoSample.draw(sampleContext, left / cellWidth, top / cellHeight, imageWidth / cellWidth, imageHeight / cellHeight);
  } else {
    sampleContext.drawImage(
      media.source, left / cellWidth, top / cellHeight,
      imageWidth / cellWidth, imageHeight / cellHeight
    );
  }
  const pixels = sampleContext.getImageData(0, 0, cols, rows).data;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(width / gridWidth, 0, 0, height / gridHeight, 0, 0);
  context.font = "12px monospace";
  context.textBaseline = "top";
  const fixedColor = tone.value === "green" ? "#d5ec8e" : "#f0dccc";
  const contrastFactor = Number(contrast.value) / 100;
  const batchRows = media.kind === "video" && tone.value !== "color" && "letterSpacing" in context;
  if (batchRows) {
    context.letterSpacing = "0px";
    context.fontKerning = "none";
    context.letterSpacing = `${cellWidth - context.measureText("M").width}px`;
  }
  context.fillStyle = fixedColor;
  for (let row = 0; row < rows; row++) {
    const y = Math.min((row + 0.5) * cellHeight, gridHeight - 0.5);
    if (y < top || y >= top + imageHeight) continue;
    const characters = batchRows ? Array(cols).fill(" ") : null;
    let hasCharacters = false;
    for (let col = 0; col < cols; col++) {
      const x = (col + 0.5) * cellWidth;
      if (x < left || x >= left + imageWidth) continue;
      const offset = (row * cols + col) * 4;
      const r = pixels[offset], g = pixels[offset + 1], b = pixels[offset + 2];
      let light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      light = Math.max(0, Math.min(255, (light - 128) * contrastFactor + 128));
      if (invert.checked) light = 255 - light;
      const index = Math.min(ramp.length - 1, Math.floor(light * ramp.length / 256));
      if (index === 0) continue;
      if (characters) {
        characters[col] = ramp[index];
        hasCharacters = true;
      } else {
        if (tone.value === "color") context.fillStyle = `rgb(${r}, ${g}, ${b})`;
        context.fillText(ramp[index], col * cellWidth, row * cellHeight);
      }
    }
    if (hasCharacters) context.fillText(characters.join(""), 0, row * cellHeight);
  }
  if (batchRows) {
    context.letterSpacing = "0px";
    context.fontKerning = "auto";
  }
}

function animate(time) {
  if (!media || media.kind !== "video" || video.paused || video.ended) {
    animation = null;
    return;
  }
  const frameInterval = 1000 / Number(videoFps.value);
  if (time - lastFrame >= frameInterval - 0.5) {
    renderFrame();
    lastFrame += Math.max(1, Math.floor((time - lastFrame + 0.5) / frameInterval)) * frameInterval;
  }
  scheduleAnimation();
}

async function togglePlayback() {
  if (!media || media.kind !== "video") return;
  try {
    if (video.paused) {
      if (video.ended) video.currentTime = 0;
      await video.play();
    } else {
      video.pause();
    }
  } catch (error) {
    showMessage(`Could not play this video: ${error.message}`);
  }
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function downloadImage() {
  const name = `${fileName}-ascii.png`;
  canvas.toBlob((blob) => {
    if (!blob) {
      showMessage("Could not create the PNG. Please try again.");
      return;
    }
    downloadBlob(blob, name);
    $("status-detail").textContent = "Your PNG download has started.";
  }, "image/png");
}

async function exportVideo() {
  if (!window.Mediabunny || !window.VideoEncoder || !window.VideoDecoder) {
    showMessage("Frame-by-frame video export isn't supported here. Use a recent Chrome or Edge over HTTPS or localhost.");
    return;
  }

  const { Input, BlobSource, ALL_FORMATS, Output, BufferTarget, WebMOutputFormat, Mp4OutputFormat, Conversion, Quality } = window.Mediabunny;
  const format = videoFormat.value;
  let input;
  let failed = false;
  cancelRequested = false;
  recording = { conversion: null };
  updateControls();
  $("progress").value = 0;
  $("progress-label").textContent = "Preparing your video…";
  $("status-title").textContent = "CREATING YOUR VIDEO";
  $("status-detail").textContent = "Processing every output frame. Keep this tab open.";
  showMessage("");
  try {
    video.pause();
    renderFrame();
    const bitrate = Math.max(12000000, Math.min(40000000, canvas.width * canvas.height * 8));
    input = new Input({ source: new BlobSource(media.file), formats: ALL_FORMATS });
    const output = new Output({
      format: format === "mp4" ? new Mp4OutputFormat() : new WebMOutputFormat(),
      target: new BufferTarget()
    });
    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      video: {
        frameRate: Number(videoFps.value),
        codec: format === "mp4" ? "avc" : undefined,
        quality: new Quality({ bitrate }),
        processedWidth: canvas.width,
        processedHeight: canvas.height,
        process: (frame) => {
          renderFrame(frame);
          return canvas;
        }
      },
      audio: { codec: format === "mp4" ? "aac" : "opus" }
    });
    recording.conversion = conversion;
    if (cancelRequested) {
      await conversion.cancel();
      $("status-detail").textContent = "Video export canceled.";
      return;
    }
    const discarded = conversion.discardedTracks.filter((item) => item.reason !== "discarded_by_user");
    if (!conversion.isValid || discarded.length || !conversion.utilizedTracks.some((track) => track.type === "video")) {
      const reasons = discarded.map((item) => `${item.track.type}: ${item.reason}`).join(", ");
      throw new Error(`This browser cannot convert this video and its audio to ${format.toUpperCase()}${reasons ? ` (${reasons})` : ""}. Try another format or browser.`);
    }
    conversion.onProgress = (progress) => {
      const percent = Math.min(100, Math.round(progress * 100));
      $("progress").value = percent;
      $("progress-label").textContent = `Creating your video… ${percent}%`;
    };
    await conversion.execute();
    if (cancelRequested) {
      $("status-detail").textContent = "Video export canceled.";
      return;
    }
    if (!output.target.buffer || !output.target.buffer.byteLength) throw new Error("The browser produced an empty video.");
    downloadBlob(new Blob([output.target.buffer], { type: `video/${format}` }), `${fileName}-ascii.${format}`);
    $("status-detail").textContent = `Your ${format === "mp4" ? "MP4" : "WebM"} download has started.`;
  } catch (error) {
    if (cancelRequested && error instanceof window.Mediabunny.ConversionCanceledError) {
      $("status-detail").textContent = "Video export canceled.";
    } else {
      failed = true;
      showMessage(`Could not export video: ${error.message}`);
      $("status-detail").textContent = "Try another video, format, or a recent version of Chrome or Edge.";
    }
  } finally {
    if (input) input.dispose();
    recording = null;
    renderFrame();
    $("status-title").textContent = failed ? "EXPORT DIDN'T FINISH" : "LOOKING GOOD";
    updateControls();
  }
}

fileInput.addEventListener("change", () => {
  loadFile(fileInput.files[0]);
  fileInput.value = "";
});
for (const name of ["dragenter", "dragover"]) {
  dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    if (!loading && !recording) dropzone.classList.add("dragging");
  });
}
for (const name of ["dragleave", "drop"]) {
  dropzone.addEventListener(name, (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
  });
}
dropzone.addEventListener("drop", (event) => loadFile(event.dataTransfer.files[0]));
$("remove").addEventListener("click", clearMedia);
$("zoom-out").addEventListener("click", () => {
  zoomIndex = Math.max(0, zoomIndex - 1);
  updatePreviewZoom();
});
$("zoom-in").addEventListener("click", () => {
  zoomIndex = Math.min(zoomLevels.length - 1, zoomIndex + 1);
  updatePreviewZoom();
});
$("zoom-reset").addEventListener("click", () => {
  zoomIndex = 0;
  canvasViewport.scrollLeft = 0;
  canvasViewport.scrollTop = 0;
  updatePreviewZoom();
});
playButton.addEventListener("click", togglePlayback);
downloadButton.addEventListener("click", () => {
  showMessage("");
  if (media.kind === "image") downloadImage();
  else exportVideo();
});
$("cancel").addEventListener("click", () => {
  cancelRequested = true;
  if (recording && recording.conversion) {
    recording.conversion.cancel().catch((error) => showMessage(`Could not cancel export: ${error.message}`));
  }
});
for (const control of [frameRatio, frameFit, density, contrast, tone, invert]) {
  control.addEventListener("input", () => {
    $("density-value").textContent = density.value;
    $("contrast-value").textContent = `${contrast.value}%`;
    renderFrame();
  });
}
video.addEventListener("play", () => {
  $("play-icon").textContent = "Ⅱ";
  $("play-label").textContent = "Pause";
  lastFrame = performance.now() - 1000 / Number(videoFps.value);
  if (animation === null) scheduleAnimation();
});
video.addEventListener("pause", () => {
  $("play-icon").textContent = "▶";
  $("play-label").textContent = "Play";
  stopAnimation();
});
video.addEventListener("ended", () => {
  renderFrame();
});
