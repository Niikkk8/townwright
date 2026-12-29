// Joins shots made by film-shot.ts into one film: npx tsx scripts/film-cut.ts <launch|rise|code|grow|walk|knock> <folder with <shot>[-tall].mp4> <out.mp4> [--tall]
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { CUTS } from './film-shots.ts'
const tall = process.argv.includes('--tall'), [name, dir, out] = process.argv.slice(2).filter((a) => a !== '--tall'), cut = CUTS[name]
const inputs = cut.flatMap(([s]) => ['-i', path.join(dir, `${s}${tall ? '-tall' : ''}.mp4`)]), v = cut.map(([, a, b], i) => `[${i}]trim=${a}:${b},setpts=PTS-STARTPTS[v${i}]`).join(';')
const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', `${v};${cut.map((_, i) => `[v${i}]`).join('')}concat=n=${cut.length}[v]`, '-map', '[v]', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: 'inherit' }); process.exit(r.status)
