"use strict";

const $ = (id) => document.getElementById(id);
const fileInput = $("file-input");
const dropzone = $("dropzone");
const video = $("source-video");
const canvas = $("canvas");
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
const downloadButton = $("download");
const playButton = $("play");
const settings = $("settings");
const message = $("message");
const ramp = " .:-=+*#%@";
const cellWidth = 8;
const cellHeight = 14;
const maxVideoBytes = 50 * 1000 * 1000;
const maxVideoDuration = 5 * 60;
const maxOutputHeight = 2160;
const maxGridRows = 1000;
const frameInterval = 1000 / 30;
const background = "#101510";
const videoTypes = {
  webm: ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"],
  mp4: ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2"]
};
const useVideoFrameCallback = typeof video.requestVideoFrameCallback === "function"
  && typeof video.cancelVideoFrameCallback === "function";

let media = null;
let objectUrl = null;
let fileName = "";
let loading = false;
let recording = null;
let cancelRequested = false;
let audioContext = null;
let audioSource = null;
let animation = null;
let lastFrame = 0;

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
}

function supportedVideoType(format) {
  if (!window.MediaRecorder || !canvas.captureStream || !window.AudioContext) return undefined;
  return videoTypes[format].find((type) => MediaRecorder.isTypeSupported(type));
}

for (const option of videoFormat.options) {
  option.disabled = !supportedVideoType(option.value);
  if (option.disabled) option.textContent += " (not supported)";
}
if (videoFormat.selectedOptions[0].disabled) {
  const supported = Array.from(videoFormat.options).find((option) => !option.disabled);
  if (supported) videoFormat.value = supported.value;
}
$("format-help").textContent = videoFormat.options[1].disabled
  ? "MP4 export is not supported by this browser. Try a recent Chrome or Edge."
  : "Available formats depend on your browser.";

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
      media = { kind: "video", source: video, width: video.videoWidth, height: video.videoHeight };
    }
    if (!media.width || !media.height) throw new Error("This file has no image dimensions.");
    $("file-name").textContent = file.name;
    $("file-details").textContent = `${media.kind.toUpperCase()} · ${media.width} × ${media.height}`;
    $("file-info").hidden = false;
    $("empty-state").hidden = true;
    canvas.hidden = false;
    $("preview-label").textContent = media.kind === "video" ? "VIDEO LOADED" : "IMAGE LOADED";
    $("status-title").textContent = "LOOKING GOOD";
    $("status-detail").textContent = media.kind === "video" ? "Press play to preview your video." : "Your artwork is ready to save.";
    $("download-label").textContent = media.kind === "video" ? "Export video" : "Download PNG";
    renderFrame();
    showMessage("");
  } catch (error) {
    clearMedia();
    showMessage(error.message);
  } finally {
    loading = false;
    updateControls();
  }
}

function renderFrame() {
  if (!media) return;
  const ratio = frameRatio.value === "original" ? media.width / media.height : Number(frameRatio.value);
  const maxColumnsByRows = Math.floor(maxGridRows * cellHeight * ratio / cellWidth);
  const cols = Math.max(1, Math.min(Number(density.value), maxColumnsByRows));
  const gridWidth = cols * cellWidth;
  const gridHeight = Math.min(maxGridRows * cellHeight, gridWidth / ratio);
  const outputScale = Math.min(1, maxOutputHeight / gridHeight);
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
  sampleContext.drawImage(
    media.source, left / cellWidth, top / cellHeight,
    imageWidth / cellWidth, imageHeight / cellHeight
  );
  const pixels = sampleContext.getImageData(0, 0, cols, rows).data;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(width / gridWidth, 0, 0, height / gridHeight, 0, 0);
  context.font = "12px monospace";
  context.textBaseline = "top";
  const fixedColor = tone.value === "green" ? "#d5ec8e" : "#f0dccc";
  const contrastFactor = Number(contrast.value) / 100;
  context.fillStyle = fixedColor;
  for (let row = 0; row < rows; row++) {
    const y = Math.min((row + 0.5) * cellHeight, gridHeight - 0.5);
    if (y < top || y >= top + imageHeight) continue;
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
      if (tone.value === "color") context.fillStyle = `rgb(${r}, ${g}, ${b})`;
      context.fillText(ramp[index], col * cellWidth, row * cellHeight);
    }
  }
}

function animate(time) {
  if (!media || media.kind !== "video" || video.paused || video.ended) {
    animation = null;
    return;
  }
  if (time - lastFrame >= frameInterval - 0.5) {
    renderFrame();
    lastFrame += Math.max(1, Math.floor((time - lastFrame + 0.5) / frameInterval)) * frameInterval;
  }
  if (recording) {
    const percent = Math.min(100, Math.round(video.currentTime / video.duration * 100));
    $("progress").value = percent;
    $("progress-label").textContent = `Recording your video… ${percent}%`;
  }
  scheduleAnimation();
}

async function togglePlayback() {
  if (!media || media.kind !== "video") return;
  try {
    if (video.paused) {
      if (video.ended) video.currentTime = 0;
      if (audioContext) await audioContext.resume();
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

function seekToStart() {
  if (video.currentTime === 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    const onSeeked = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error("Could not seek to the beginning of the video.")); };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.currentTime = 0;
  });
}

async function exportVideo() {
  if (!window.MediaRecorder || !canvas.captureStream || !window.AudioContext) {
    showMessage("Video export with audio isn't supported in this browser. Try a recent version of Chrome or Edge.");
    return;
  }
  const format = videoFormat.value;
  const mimeType = supportedVideoType(format);
  if (!mimeType) {
    showMessage(`This browser cannot record ${format.toUpperCase()} video with audio. Try another format or browser.`);
    return;
  }

  let stream;
  let audioDestination;
  let recorder;
  let failed = false;
  cancelRequested = false;
  try {
    if (!audioContext) {
      audioContext = new AudioContext();
      audioSource = audioContext.createMediaElementSource(video);
      audioSource.connect(audioContext.destination);
    }
    const resumeAudio = audioContext.resume();
    audioDestination = audioContext.createMediaStreamDestination();
    audioSource.connect(audioDestination);
    stream = canvas.captureStream(30);
    for (const track of audioDestination.stream.getAudioTracks()) stream.addTrack(track);
    if (!stream.getAudioTracks().length) throw new Error("The browser could not capture audio.");
    const videoBitsPerSecond = Math.max(6000000, Math.min(20000000, canvas.width * canvas.height * 5));
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond, audioBitsPerSecond: 192000 });
    recording = recorder;
    updateControls();
    $("progress").value = 0;
    $("progress-label").textContent = "Preparing your video…";
    $("status-title").textContent = "RECORDING YOUR VIDEO";
    $("status-detail").textContent = "Export runs in real time. Keep this tab open.";
    showMessage("");
    video.pause();
    await resumeAudio;
    await seekToStart();
    if (cancelRequested) {
      $("status-detail").textContent = "Video export canceled.";
      return;
    }
    renderFrame();

    const chunks = [];
    const finished = new Promise((resolve, reject) => {
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.addEventListener("stop", resolve, { once: true });
      recorder.addEventListener("error", (event) => reject(event.error || new Error("Video recording failed.")), { once: true });
    });
    recorder.start();
    try {
      await video.play();
    } catch (error) {
      recorder.stop();
      await finished;
      throw error;
    }
    await finished;
    if (!cancelRequested) {
      if (!chunks.length) throw new Error("The browser produced an empty video.");
      downloadBlob(new Blob(chunks, { type: mimeType }), `${fileName}-ascii.${format}`);
      $("status-detail").textContent = `Your ${format === "mp4" ? "MP4" : "WebM"} download has started.`;
    } else {
      $("status-detail").textContent = "Video export canceled.";
    }
  } catch (error) {
    failed = true;
    showMessage(`Could not export video: ${error.message}`);
    $("status-detail").textContent = "Try another video or a recent version of Chrome or Edge.";
  } finally {
    video.pause();
    if (recorder && recorder.state !== "inactive") recorder.stop();
    if (stream) stream.getTracks().forEach((track) => track.stop());
    if (audioDestination && audioSource) audioSource.disconnect(audioDestination);
    recording = null;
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
playButton.addEventListener("click", togglePlayback);
downloadButton.addEventListener("click", () => {
  showMessage("");
  if (media.kind === "image") downloadImage();
  else exportVideo();
});
$("cancel").addEventListener("click", () => {
  cancelRequested = true;
  video.pause();
  if (recording && recording.state !== "inactive") recording.stop();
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
  lastFrame = performance.now() - frameInterval;
  if (animation === null) scheduleAnimation();
});
video.addEventListener("pause", () => {
  $("play-icon").textContent = "▶";
  $("play-label").textContent = "Play";
  stopAnimation();
});
video.addEventListener("ended", () => {
  renderFrame();
  if (recording && recording.state !== "inactive") recording.stop();
});
video.addEventListener("error", () => {
  if (recording && recording.state !== "inactive") {
    showMessage("The video could not be decoded during export.");
    cancelRequested = true;
    recording.stop();
  }
});
