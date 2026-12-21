export interface MotionFrame { offset: number; x: number; y: number; scale: number; rotate: number; opacity: number }
export interface Motion { duration: number; delay: number; iterations: number; easing: string; frames: MotionFrame[] }

const defaults = (): Motion => ({ duration: 800, delay: 0, iterations: 1, easing: 'ease', frames: [
  { offset: 0, x: 0, y: 24, scale: 1, rotate: 0, opacity: 0 },
  { offset: 100, x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }
] });
const marker = (id: string) => `/* umbra-motion:${id} `;
const blockPattern = (id: string) => new RegExp(`/\\* umbra-motion:${id} [^*]*\\*/[\\s\\S]*?/\\* /umbra-motion:${id} \\*/\\n?`, 'g');
export function motionName(id: string) { return `umbra-motion-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`; }
export function readMotion(css: string, id: string): Motion | null {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return null;
  const start = css.indexOf(marker(id));
  if (start < 0) return null;
  const end = css.indexOf(' */', start);
  if (end < 0) return null;
  try {
    const value = JSON.parse(decodeURIComponent(css.slice(start + marker(id).length, end))) as Motion;
    if (!value || !Array.isArray(value.frames) || value.frames.length < 2 || value.frames.length > 30 ||
      !Number.isInteger(value.duration) || value.duration < 1 || value.duration > 60000 ||
      !Number.isInteger(value.delay) || value.delay < 0 || value.delay > 60000 ||
      !Number.isInteger(value.iterations) || value.iterations < 0 || value.iterations > 100 ||
      !['linear','ease','ease-in','ease-out','ease-in-out'].includes(value.easing) ||
      value.frames.some(frame => !frame || !Object.entries({offset:[0,100],x:[-2000,2000],y:[-2000,2000],scale:[0,10],rotate:[-3600,3600],opacity:[0,1]}).every(([key,limits]) => {
        const number=frame[key as keyof MotionFrame];return typeof number === 'number' && Number.isFinite(number) && number >= limits[0] && number <= limits[1];
      }))) return null;
    return value;
  } catch { return null; }
}
export function initialMotion() { return defaults(); }
export function writeMotion(css: string, id: string, motion: Motion | null): string {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return css;
  const clean = css.replace(blockPattern(id), '').trimEnd();
  if (!motion) return clean;
  const name = motionName(id);
  const frames = [...motion.frames].sort((a,b) => a.offset-b.offset).map(f =>
    `  ${f.offset}% { opacity: ${f.opacity}; transform: translate(${f.x}px, ${f.y}px) scale(${f.scale}) rotate(${f.rotate}deg); }`).join('\n');
  return `${clean}${clean?'\n\n':''}${marker(id)}${encodeURIComponent(JSON.stringify(motion))} */\n@keyframes ${name} {\n${frames}\n}\n/* /umbra-motion:${id} */\n`;
}
export function animationValue(id: string, motion: Motion) {
  return `${motionName(id)} ${motion.duration}ms ${motion.easing} ${motion.delay}ms ${motion.iterations === 0 ? 'infinite' : motion.iterations} normal both`;
}
