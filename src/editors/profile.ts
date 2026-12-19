import type { AssetClient } from '../assets';

// An original example chart for the first document. Its labels are pixels,
// so the recording number demonstrates the offline image search.
export async function sampleImage(assets: AssetClient) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 432;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const sky = ctx.createLinearGradient(0, 0, 0, 400);
  sky.addColorStop(0, '#deeee9');
  sky.addColorStop(0.8, '#fff2ce');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffbd68';
  ctx.beginPath();
  ctx.arc(985, 148, 76, 0, Math.PI * 2);
  ctx.fill();
  const ridge = (color: string, heights: number[]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 432);
    heights.forEach((h, i) => ctx.lineTo(i * 1280 / (heights.length - 1), h));
    ctx.lineTo(1280, 432);
    ctx.fill();
  };
  ridge('#a6cabc', [204, 182, 191, 143, 168, 137, 147, 101, 133, 89, 157, 151, 195, 148, 185, 142, 159, 122, 145]);
  ridge('#639d8f', [233, 213, 231, 161, 202, 165, 196, 191, 130, 180, 211, 176, 204, 216, 177, 189, 161]);
  ridge('#3a786b', [210, 272, 268, 239, 249, 205, 213, 231, 190, 173, 218, 254, 225, 219, 167, 189]);
  ridge('#1d514b', [240, 276, 271, 292, 295, 328, 303, 321, 276, 265, 228, 253, 228, 185]);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffe5a6';
  ctx.stroke(new Path2D('M90 321 Q210 295 298 243 T512 194 Q663 209 715 256 T970 276 T1190 222'));
  ctx.font = '600 25px sans-serif';
  ctx.fillStyle = '#224d45';
  ctx.fillText('SURVEY  /  NR-017', 52, 62);
  ctx.fillStyle = '#f5fcf2';
  for (const [x, y, label] of [[90, 321, 'Pine Lake'], [512, 194, 'North Ridge'], [1190, 222, 'Lookout']] as const) {
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillText(label, x === 1190 ? 1090 : x - 34, 390);
  }
  const image = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'));
  if (image) return (await assets.upload(image, { name: 'elevation-profile.png' })).id;
}
