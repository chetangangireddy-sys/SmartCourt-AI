const VERSION = '0.10.21';
const SDK = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export function measureArm(landmarks, side, width, height) {
  const indexes = side === 'left' ? [11, 13, 15] : [12, 14, 16];
  const joints = indexes.map(index => landmarks?.[index]);
  if (joints.some(p => !p || !(p.visibility >= 0.7) || !(p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1))) return null;
  const points = joints.map(p => [p.x * width, p.y * height]);
  const [shoulder, elbow, wrist] = points;
  const u = shoulder.map((value, i) => value - elbow[i]);
  const v = wrist.map((value, i) => value - elbow[i]);
  const lengths = Math.hypot(...u) * Math.hypot(...v);
  if (lengths === 0) return null;
  const cosine = (u[0] * v[0] + u[1] * v[1]) / lengths;
  return {
    points,
    angle: Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI,
    visibility: Math.min(...joints.map(p => p.visibility)),
  };
}

function seek(video, time) {
  if (Math.abs(video.currentTime - time) < 0.0001 && !video.seeking) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => { controller.abort(); reject(new Error('The video did not seek. Try a short H.264 MP4.')); }, 5000);
    const options = { once: true, signal: controller.signal };
    video.addEventListener('seeked', () => { clearTimeout(timeout); controller.abort(); resolve(); }, options);
    video.currentTime = time;
  });
}

if (typeof document !== 'undefined') {
  const file = document.querySelector('#file'), video = document.querySelector('#video');
  const arm = document.querySelector('#arm'), run = document.querySelector('#run');
  const save = document.querySelector('#save'), status = document.querySelector('#status');
  const canvas = document.querySelector('#overlay'), ctx = canvas.getContext('2d');
  let url, sdk, rows = [];

  file.onchange = () => {
    if (url) URL.revokeObjectURL(url);
    run.disabled = save.disabled = true;
    canvas.hidden = true;
    rows = [];
    if (file.files.length) {
      url = URL.createObjectURL(file.files[0]);
      video.src = url;
      status.textContent = 'Loading the clip…';
    } else {
      video.removeAttribute('src');
      video.load();
      status.textContent = 'Choose a clip.';
    }
  };
  video.onloadeddata = () => {
    const usable = Number.isFinite(video.duration) && video.duration >= 0.3 && video.duration <= 20;
    run.disabled = !usable;
    status.textContent = usable ? 'Ready to measure.' : 'Choose a clip between 0.3 and 20 seconds.';
  };
  video.onerror = () => { run.disabled = true; status.textContent = 'The browser could not read this video. Try H.264 MP4.'; };

  run.onclick = async () => {
    run.disabled = save.disabled = file.disabled = arm.disabled = true;
    video.controls = false;
    video.pause();
    canvas.hidden = true;
    rows = [];
    let model;
    try {
      status.textContent = 'Loading the pose model…';
      sdk ??= import(`${SDK}/vision_bundle.mjs`);
      const { FilesetResolver, PoseLandmarker } = await sdk;
      const vision = await FilesetResolver.forVisionTasks(`${SDK}/wasm`);
      model = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numPoses: 1,
      });
      const duration = video.duration, width = video.videoWidth, height = video.videoHeight;
      const side = arm.value, total = Math.ceil(duration * 10);
      canvas.width = width;
      canvas.height = height;
      for (let i = 0; i < total; i++) {
        const time = i / 10;
        await seek(video, time);
        const pose = model.detectForVideo(video, time * 1000).landmarks[0];
        const result = measureArm(pose, side, width, height);
        rows.push({ time, result });
        if (result && canvas.hidden) {
          ctx.drawImage(video, 0, 0, width, height);
          ctx.strokeStyle = '#c8e667';
          ctx.lineWidth = Math.max(3, width / 180);
          ctx.beginPath();
          result.points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
          ctx.stroke();
          canvas.hidden = false;
        }
        status.textContent = `Measuring sample ${i + 1} of ${total}…`;
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      const accepted = rows.flatMap(row => row.result ? [row.result.angle] : []);
      const coverage = accepted.length / total;
      const detail = `Accepted ${accepted.length}/${total} samples (${(coverage * 100).toFixed(1)}%).`;
      status.textContent = coverage >= 0.9
        ? `${detail}\nProjected elbow angle across accepted samples: ${Math.min(...accepted).toFixed(1)}° to ${Math.max(...accepted).toFixed(1)}°.`
        : `${detail}\nClip summary withheld. Keep the shoulder, elbow and wrist visible, then try again.`;
      save.disabled = false;
    } catch (error) {
      sdk = undefined;
      status.textContent = `Could not complete the test. ${error.message || error}`;
    } finally {
      model?.close();
      run.disabled = file.disabled = arm.disabled = false;
      video.controls = true;
    }
  };

  save.onclick = () => {
    const lines = ['time_s,accepted,angle_deg,minimum_visibility,shoulder_x_px,shoulder_y_px,elbow_x_px,elbow_y_px,wrist_x_px,wrist_y_px'];
    for (const { time, result } of rows) {
      lines.push(result ? [time.toFixed(3), 1, result.angle.toFixed(3), result.visibility.toFixed(3), ...result.points.flat().map(p => p.toFixed(2))].join(',') : `${time.toFixed(3)},0,,,,,,,,`);
    }
    const href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = href;
    link.download = 'smartcourt-frame-measurements.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  };
}
