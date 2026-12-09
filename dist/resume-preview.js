import { profile } from './content.js';

const status = document.getElementById('pdf-status');
let loadingTask;
try {
  const { getDocument, GlobalWorkerOptions } = await import('./vendor/pdfjs/pdf.min.mjs');
  GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  loadingTask = getDocument({ url: profile.resume, isEvalSupported: false, useWasm: false });
  const pdf = await loadingTask.promise;
  const page = await pdf.getPage(1);
  const pageWidth = page.getViewport({ scale: 1 }).width;
  const scale = Math.min(4, Math.max(2, 900 * window.devicePixelRatio / pageWidth));
  const viewport = page.getViewport({ scale });
  const canvas = document.querySelector('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport }).promise;
  const text = await page.getTextContent();
  document.getElementById('pdf-text').textContent = text.items.map(item => item.str).join(' ');
  status.hidden = true;
  canvas.hidden = false;
} catch {
  status.textContent = '请使用窗口上方的「打开原文件」查看简历。';
} finally {
  await loadingTask?.destroy();
}
