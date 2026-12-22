import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import type { CameraLightingSettings } from '../types/studio';
import { buildCameraFilterCss } from './cameraPresets';
import { drawStudioBackdrop } from './studioAssets';
import type { QuoteStyleConfig } from './studioFonts';

type SegmenterStatus = 'idle' | 'loading' | 'ready' | 'error';

class WebcamSegmenterEngine {
  private segmenter: ImageSegmenter | null = null;
  private status: SegmenterStatus = 'idle';
  private initPromise: Promise<boolean> | null = null;
  private lastVideoTime = new Map<string, number>();
  private maskCanvasMap = new Map<string, HTMLCanvasElement>();
  private personCanvasMap = new Map<string, HTMLCanvasElement>();
  private outCanvasMap = new Map<string, HTMLCanvasElement>();
  private maskImageDataMap = new Map<string, ImageData>();
  private lastTimestampMs = 0;

  getStatus(): SegmenterStatus {
    return this.status;
  }

  ensureReady(): Promise<boolean> {
    if (this.status === 'ready' && this.segmenter) return Promise.resolve(true);
    if (this.initPromise) return this.initPromise;

    this.status = 'loading';
    this.initPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm'
        );
        const modelUrl =
          'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
        try {
          this.segmenter = await ImageSegmenter.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: modelUrl,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
        } catch {
          // Graceful CPU fallback on devices where WebGL/GPU delegate is restricted
          this.segmenter = await ImageSegmenter.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: modelUrl,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
        }
        this.status = 'ready';
        return true;
      } catch {
        this.status = 'error';
        this.initPromise = null;
        return false;
      }
    })();

    return this.initPromise;
  }

  /**
   * Composites a webcam video frame with either Portrait DSLR Blur or a live
   * Virtual Studio Backdrop (e.g. SanjaayTechie Neon Wall) behind the speaker.
   * Returns an HTMLCanvasElement ready to draw directly into the recording canvas.
   */
  renderSegmentedFrame(
    sourceId: string,
    video: HTMLVideoElement,
    cam: CameraLightingSettings,
    nowMs: number,
    channelName?: string,
    mirror = false,
    quoteStyle?: Partial<QuoteStyleConfig>
  ): HTMLCanvasElement | null {
    if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
      return null;
    }

    // Kick off lazy load once user enables blur / studio background mode
    if (this.status === 'idle') {
      void this.ensureReady();
      return null;
    }
    if (this.status !== 'ready' || !this.segmenter) {
      return null;
    }

    const w = Math.min(960, video.videoWidth);
    const h = Math.round((video.videoHeight / video.videoWidth) * w);

    let out = this.outCanvasMap.get(sourceId);
    if (!out) {
      out = document.createElement('canvas');
      this.outCanvasMap.set(sourceId, out);
    }
    if (out.width !== w || out.height !== h) {
      out.width = w;
      out.height = h;
    }

    let person = this.personCanvasMap.get(sourceId);
    if (!person) {
      person = document.createElement('canvas');
      this.personCanvasMap.set(sourceId, person);
    }
    if (person.width !== w || person.height !== h) {
      person.width = w;
      person.height = h;
    }

    let maskCanvas = this.maskCanvasMap.get(sourceId);
    if (!maskCanvas) {
      maskCanvas = document.createElement('canvas');
      this.maskCanvasMap.set(sourceId, maskCanvas);
    }

    // Only rerun segmentation when a fresh video frame arrives
    const prevTime = this.lastVideoTime.get(sourceId);
    if (video.currentTime !== prevTime) {
      this.lastVideoTime.set(sourceId, video.currentTime);
      try {
        const rawTs = Math.floor(performance.now());
        const ts = rawTs > this.lastTimestampMs ? rawTs : this.lastTimestampMs + 1;
        this.lastTimestampMs = ts;
        const result = this.segmenter.segmentForVideo(video, ts);
        const confMask = result.confidenceMasks?.[0];
        if (confMask) {
          const mw = confMask.width;
          const mh = confMask.height;
          if (maskCanvas.width !== mw || maskCanvas.height !== mh) {
            maskCanvas.width = mw;
            maskCanvas.height = mh;
          }
          const mCtx = maskCanvas.getContext('2d');
          if (mCtx) {
            let imgData = this.maskImageDataMap.get(sourceId);
            if (!imgData || imgData.width !== mw || imgData.height !== mh) {
              imgData = mCtx.createImageData(mw, mh);
              this.maskImageDataMap.set(sourceId, imgData);
            }
            const maskArr = confMask.getAsFloat32Array();
            const px = imgData.data;
            // Clean feathered person alpha matte (suppresses stray background wall specks)
            for (let i = 0; i < maskArr.length; i++) {
              const v = maskArr[i];
              const soft = v <= 0.44 ? 0 : v >= 0.74 ? 1 : (v - 0.44) / 0.3;
              const j = i * 4;
              px[j] = 255;
              px[j + 1] = 255;
              px[j + 2] = 255;
              px[j + 3] = Math.round(soft * 255);
            }
            mCtx.putImageData(imgData, 0, 0);
          }
        }
        result.close();
      } catch {
        // Keep previous valid mask if one frame glitches
      }
    }

    const outCtx = out.getContext('2d');
    const pCtx = person.getContext('2d');
    if (!outCtx || !pCtx) return null;

    // 1. Background layer (always UN-MIRRORED for Studio Backdrop text!)
    outCtx.save();
    outCtx.clearRect(0, 0, w, h);
    if (cam.bgMode === 'studio') {
      drawStudioBackdrop(
        outCtx,
        cam.bgBackdropId || 'sanjaaytechie-neon',
        0,
        0,
        w,
        h,
        nowMs,
        channelName,
        quoteStyle
      );
    } else {
      const blurAmt = Math.max(4, Math.min(28, cam.bgBlurPx || 14));
      if (mirror) {
        outCtx.translate(w, 0);
        outCtx.scale(-1, 1);
      }
      outCtx.filter = `blur(${blurAmt}px) brightness(90%)`;
      // Overscan slightly so blur edge never shows dark borders
      const pad = blurAmt * 1.4;
      outCtx.drawImage(video, -pad, -pad, w + pad * 2, h + pad * 2);
      outCtx.filter = 'none';
    }
    outCtx.restore();

    // 2. Cutout person layer — mirror ONLY the person & mask so backdrop words stay readable!
    pCtx.save();
    pCtx.clearRect(0, 0, w, h);
    if (mirror) {
      pCtx.translate(w, 0);
      pCtx.scale(-1, 1);
    }
    pCtx.filter = buildCameraFilterCss(cam);
    pCtx.drawImage(video, 0, 0, w, h);
    pCtx.filter = 'none';
    pCtx.globalCompositeOperation = 'destination-in';
    pCtx.imageSmoothingEnabled = true;
    pCtx.drawImage(maskCanvas, 0, 0, w, h);
    pCtx.globalCompositeOperation = 'source-over';
    pCtx.restore();

    // 3. Composite crisp person over the readable studio wall or blurred room!
    outCtx.drawImage(person, 0, 0, w, h);

    return out;
  }

  dispose() {
    if (this.segmenter) {
      try {
        this.segmenter.close();
      } catch {
        // ignore
      }
      this.segmenter = null;
    }
    this.status = 'idle';
    this.initPromise = null;
    this.maskCanvasMap.clear();
    this.personCanvasMap.clear();
    this.outCanvasMap.clear();
    this.maskImageDataMap.clear();
    this.lastVideoTime.clear();
    this.lastTimestampMs = 0;
  }
}

export const webcamSegmenter = new WebcamSegmenterEngine();
