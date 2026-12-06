export const fortuneBagClawAssetMap = {
  closedBags: {
    red: { src: "/cny/lucky-draw/claw/bag-red.webp", placeholder: true },
    wine: { src: "/cny/lucky-draw/claw/bag-wine.webp", placeholder: true },
    gold: { src: "/cny/lucky-draw/claw/bag-gold.webp", placeholder: true },
    pink: { src: "/cny/lucky-draw/claw/bag-pink.webp", placeholder: true },
    orange: { src: "/cny/lucky-draw/claw/bag-orange.webp", placeholder: true },
    jade: { src: "/cny/lucky-draw/claw/bag-jade.webp", placeholder: true },
    teal: { src: "/cny/lucky-draw/claw/bag-teal.webp", placeholder: true },
  },
  claw: {
    head: "/cny/lucky-draw/claw/claw-head.webp",
    armLeft: "/cny/lucky-draw/claw/claw-arm-left.webp",
    armRight: "/cny/lucky-draw/claw/claw-arm-right.webp",
    prong: "/cny/lucky-draw/claw/claw-prong.webp",
    cable: "/cny/lucky-draw/claw/claw-cable.webp",
  },
  openBag: { src: null, placeholder: true },
  decorations: {
    lanternLeft: "/cny/lucky-draw/claw/lantern-left.webp",
    lanternRight: "/cny/lucky-draw/claw/lantern-right.webp",
    petal: "/cny/lucky-draw/claw/petal.webp",
    blossom: "/cny/lucky-draw/claw/blossom-branch.webp",
  },
  ui: {
    goat: "/cny/lucky-draw/claw/ui/goat-card.webp",
    stageBag: "/cny/lucky-draw/claw/ui/stage-bag-red.webp",
    cloud: "/cny/lucky-draw/claw/ui/cloud-gold.webp",
    blossomLarge: "/cny/lucky-draw/claw/ui/blossom-lg.webp",
    blossomSmall: "/cny/lucky-draw/claw/ui/blossom-sm.webp",
    lanternFu: "/cny/lucky-draw/claw/ui/lantern-fu.webp",
    branch: "/cny/lucky-draw/claw/ui/branch-corner.webp",
  },
  sound: {
    drawStart: "/cny/lucky-draw/claw/draw-start.mp3",
    bagReveal: "/cny/lucky-draw/claw/bag-reveal.mp3",
    joystickTick: "/cny/lucky-draw/claw/joystick-tick.mp3",
  },
} as const;
