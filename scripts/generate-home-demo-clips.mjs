import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const outputDir = path.join(root, "public", "reel-scenes");
const categories = ["real-estate", "product", "travel", "fashion", "food", "automotive", "nature", "lifestyle", "music", "motion-art"];
const width = 320;
const height = 480;
const frameCount = 15;
const delays = [...Array(frameCount - 1).fill(333), 338];

for (const category of categories) {
  const scenes = await Promise.all([1, 2, 3].map(async (number) => {
    const file = path.join(outputDir, `${category}-${String(number).padStart(2, "0")}.webp`);
    return sharp(file).resize(width, height, { fit: "cover", position: "centre" }).png().toBuffer();
  }));

  const frames = [];
  for (let frame = 0; frame < frameCount; frame++) {
    const scene = Math.floor(frame / 5);
    const withinScene = frame % 5;
    const current = scenes[scene];
    const next = scenes[(scene + 1) % scenes.length];
    const composites = [{ input: current }];
    // A short dissolve makes each of the three distinct shots easy to read.
    if (withinScene >= 3) {
      composites.push({ input: next, blend: "over", opacity: (withinScene - 2) / 3 });
    }
    frames.push(await sharp({ create: { width, height, channels: 3, background: "#090b0a" } })
      .composite(composites)
      .png()
      .toBuffer());
  }

  await sharp({ create: { width, height: height * frameCount, pageHeight: height, channels: 3, background: "#090b0a" } })
    .composite(frames.map((input, page) => ({ input, top: page * height, left: 0 })))
    .webp({ quality: 78, effort: 5, loop: 0, delay: delays })
    .toFile(path.join(outputDir, `${category}-demo-5s.webp`));
  console.log(`created ${category}: three scenes, five seconds`);
}
