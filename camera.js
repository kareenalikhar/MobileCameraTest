"use strict";
(() => {
  const $ = selector => document.querySelector(selector);
  const video = $("video");
  const start = $("#start");
  const stop = $("#stop");
  const lenses = $("fieldset");
  const permission = $("#permission");
  const message = $("#message");
  const media = navigator.mediaDevices;
  const names = { environment: "Rear", user: "Front" };
  let revision = 0;
  let permissionState;

  function notify(text, error = false) {
    message.textContent = text;
    message.classList.toggle("error", error);
  }

  function release(stream) {
    stream?.getTracks().forEach(track => track.stop());
  }

  function reset(text, error = false) {
    revision++;
    release(video.srcObject);
    video.srcObject = null;
    video.hidden = true;
    $("#live").hidden = true;
    $("#empty").hidden = false;
    $("#placeholder").textContent = "Camera off";
    $("#active").textContent = $("#resolution").textContent = "—";
    start.disabled = lenses.disabled = false;
    stop.disabled = true;
    notify(text, error);
  }

  function updateSize() {
    if (video.srcObject && video.videoWidth && video.videoHeight) {
      $("#resolution").textContent = video.videoWidth + " × " + video.videoHeight;
    }
  }

  async function checkPermission() {
    // Some Safari versions only reveal the result through getUserMedia.
    if (!navigator.permissions?.query) return;
    try {
      permissionState = await navigator.permissions.query({ name: "camera" });
      const sync = () => {
        const state = permissionState.state;
        permission.textContent = { granted: "Granted", denied: "Denied", prompt: "Ask on start" }[state];
        if (state === "denied") {
          reset("Allow camera access for this site in browser settings, then try again.", true);
        }
      };
      permissionState.onchange = sync;
      if (!start.disabled) sync();
    } catch {
      // Leave permission as unconfirmed until the first request.
    }
  }

  async function openCamera() {
    reset("Allow camera access if prompted.");
    const id = revision;
    const requested = $("input:checked").value;
    start.disabled = lenses.disabled = true;
    stop.disabled = false;
    $("#placeholder").textContent = "Starting camera…";
    let stream;
    try {
      stream = await media.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: requested } }
      });
      if (id !== revision || document.hidden) {
        release(stream);
        return;
      }
      permission.textContent = "Granted";
      const track = stream.getVideoTracks()[0];
      if (!track || track.readyState === "ended") throw new Error("Camera stopped");
      track.onended = () => {
        if (revision === id) reset("Camera disconnected. Check your device and start again.", true);
      };
      const facing = track.getSettings?.().facingMode;
      video.classList.toggle("front", facing === "user");
      video.muted = true;
      video.srcObject = stream;
      video.hidden = false;
      $("#empty").hidden = true;
      await video.play();
      if (revision !== id) return;
      updateSize();
      $("#live").hidden = false;
      $("#active").textContent = names[facing] || track.label || "Default camera";
      lenses.disabled = false;
      if (names[facing] && facing !== requested) {
        $("input[value='" + facing + "']").checked = true;
        notify("The selected camera is unavailable. Showing the " + names[facing].toLowerCase() + " camera.");
      } else {
        notify(facing ? "Preview active. Select a different camera to switch." :
          "Preview active. This browser does not report the camera direction.");
      }
    } catch (error) {
      if (revision !== id) return;
      if (stream && stream !== video.srcObject) release(stream);
      if (stream) {
        reset("Preview interrupted. Close other camera apps and tap Start Camera again.", true);
        return;
      }
      const errors = {
        NotAllowedError: "Allow camera access in browser and device settings, then try again.",
        SecurityError: "Camera access is blocked. Open this page directly over trusted HTTPS.",
        NotFoundError: "No camera found. Connect a camera or try a different device.",
        NotReadableError: "Camera busy or unavailable. Close other camera apps and try again.",
        OverconstrainedError: "This camera is unavailable. Select another camera.",
        AbortError: "The camera request was interrupted. Please try again."
      };
      if (error.name === "NotAllowedError" || error.name === "SecurityError") {
        permission.textContent = permissionState?.state === "denied" ? "Denied" : "Not granted";
      }
      reset(errors[error.name] || "Camera could not start. Try Chrome on Android or Safari on iPhone.", true);
    }
  }

  if (!window.isSecureContext || !media?.getUserMedia) {
    start.disabled = lenses.disabled = true;
    permission.textContent = "Unavailable";
    notify(!window.isSecureContext ? "Open this page over trusted HTTPS to use your camera." :
      "Camera access is unsupported here. Open the page directly in Chrome or Safari.", true);
    return;
  }
  video.addEventListener("resize", updateSize);
  video.addEventListener("loadedmetadata", updateSize);
  start.addEventListener("click", openCamera);
  stop.addEventListener("click", () => reset("Camera stopped."));
  lenses.addEventListener("change", () => {
    if (video.srcObject) openCamera();
  });
  window.addEventListener("pagehide", () => reset("Camera stopped."));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) reset("Camera stopped while the page was hidden. Tap Start Camera to resume.");
  });
  checkPermission();
})();
