// The art direction. ?look=day | model | neon picks one; the rest of the code only reads from here.
const NIGHT_INK = ['#dbe3f2', '#6f809c', '#b9e48b', '#c99cff', '#ffa977', '#86b4ff', '#62dccb']
const night = {
  accents: ['#2dd4a7', '#a78bfa', '#60a5fa', '#f472b6', '#fbbf24', '#a3e635', '#fb7185', '#38bdf8'],
  paper: '#0c1220', title: '#f2f5fb', dim: '#7f8da8', number: '#4d5b76', ink: NIGHT_INK,
  sky: ['#1a1738', '#05070f', '#331a57'], aurora: 1, stars: 1, sun: 0, fog: '#110f26',
  ground: ['#070b15', '#0d162b', '#14284f'], slab: ['#0a0f1c', 0.965], mirror: 0.06,
  wall: '#141c2e', tint: 0.3, muted: '#3a4560', rough: 0.5, metal: 0.3, windows: 1,
  hemi: ['#000000', '#000000', 0], key: ['#dbe6ff', 1.6, [-4, 9, 7]], env: 0.55, shadows: 0, bloom: 0, exposure: 1,
}
const looks = {
  night,
  // late afternoon: a pale plaster city, dark glass where the code is, long shadows
  day: { ...night,
    accents: ['#e4572e', '#2e86ab', '#3a9d5d', '#c9508f', '#e0a100', '#7a5cc7', '#d1495b', '#00897b'],
    sky: ['#ffd9ad', '#5d93cf', '#ffb37a'], aurora: 0, stars: 0, sun: 1, fog: '#f1cfae',
    ground: ['#d9c3a3', '#c3ab88', '#fff0d8'], slab: ['#efe0c6', 0.72], mirror: 0,
    wall: '#f4ead9', tint: 0.22, muted: '#cbbfae', rough: 0.85, metal: 0, windows: 0,
    hemi: ['#bcd6ff', '#c59a6b', 1.15], key: ['#ffc987', 3.1, [-9, 6, 5]], env: 0.25, shadows: 0.3,
  },
  // an architect's model on a table: white card, one orange, code printed on paper
  model: { ...night,
    accents: ['#8d8a83', '#77808a', '#8a8577', '#7d8784', '#908279', '#80808c', '#888f7f', '#7b8690'],
    paper: '#fbf9f4', title: '#1c1f26', dim: '#8d8a83', number: '#b5b0a5', ink: ['#232833', '#96948c', '#3d7a4a', '#7a3fb0', '#b85416', '#2159b5', '#0d776f'],
    sky: ['#e6e2d9', '#c9c5bb', '#e9e5dc'], aurora: 0, stars: 0, sun: 0, fog: '#d9d5cc',
    ground: ['#d6d2c8', '#cbc7bc', '#d6d2c8'], slab: ['#e9e6de', 0.86], mirror: 0,
    wall: '#f3f0e9', tint: 0.04, muted: '#d9d5cb', rough: 0.95, metal: 0, windows: 0,
    hemi: ['#ffffff', '#b9b2a3', 1.6], key: ['#fff4e2', 1.9, [-6, 10, 6]], env: 0.2, shadows: 0.22,
  },
  // wet street at night: black glass underfoot and light that bleeds
  neon: { ...night,
    accents: ['#00ffc8', '#b14cff', '#2f9bff', '#ff2e97', '#ffc21a', '#9dff00', '#ff4d5e', '#00d5ff'],
    paper: '#07060f', sky: ['#2a0840', '#03010a', '#7a1268'], aurora: 0.7, fog: '#1b0830',
    ground: ['#05030c', '#1c0f38', '#3b1a6e'], slab: ['#06040f', 0.93], mirror: 0.42,
    wall: '#0d0a1c', tint: 0.16, muted: '#3b2d66', rough: 0.25, metal: 0.8, bloom: 0.85, env: 0.35,
  },
}
export const LOOK = looks[new URLSearchParams(globalThis.location?.search).get('look')] ?? night
