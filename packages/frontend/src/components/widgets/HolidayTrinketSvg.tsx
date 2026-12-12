/**
 * 12 authentic 16x16 retro pixel-art holiday trinkets (`shapeRendering="crispEdges"`).
 */

import type { HolidayTrinketKind } from '../../types';

interface PixelSprite {
  palette: Record<string, string>;
  rows: readonly string[];
}

const PIXEL_TRINKETS: Record<Exclude<HolidayTrinketKind, 'custom'>, PixelSprite> = {
  star: {
    palette: {
      K: '#3b2400',
      G: '#d98a00',
      Y: '#ffdc32',
      W: '#fff9c4',
    },
    rows: [
      '.......KK.......',
      '......KYYK......',
      '......KWYK......',
      '.....KWWYYK.....',
      '.KKKKKWWYYKKKKK.',
      'KWWWWYYYYYYGGGGK',
      '.KWWYYYYYYGGGGK.',
      '..KYYYYYYYYGGK..',
      '...KYYYYYYGGK...',
      '...KYYYYYYGGK...',
      '..KYYYYGGYYGGK..',
      '..KYYYGK.KGYYK..',
      '.KYYGGK...KGGYK.',
      '.KGGKK.....KKGK.',
      '..KK.........KK.',
      '................',
    ],
  },

  'bauble-red': {
    palette: {
      K: '#240810',
      D: '#99112b',
      R: '#e62244',
      L: '#ff7088',
      W: '#ffffff',
      G: '#f5c518',
      B: '#8c6200',
    },
    rows: [
      '.......KK.......',
      '......KGGK......',
      '.....KGBBGK.....',
      '.....KGGGGK.....',
      '....KKRRRRKK....',
      '...KRLLRRRRDK...',
      '..KRLWWRRRRRDK..',
      '..KRLWRRRRRDDK..',
      '..KRRRRRRRRDDK..',
      '..KGGGGGGGGGGK..',
      '..KRRRRRRRRDDK..',
      '..KRRRRRRRDDDK..',
      '...KRRRRRDDDK...',
      '....KKDDDDKK....',
      '......KKKK......',
      '................',
    ],
  },

  'bauble-gold': {
    palette: {
      K: '#301d00',
      D: '#b56e00',
      Y: '#f7b718',
      L: '#ffe26a',
      W: '#fffdf0',
      R: '#d92638',
    },
    rows: [
      '.......KK.......',
      '......KDDK......',
      '.....KDRRDK.....',
      '.....KYYYYK.....',
      '....KKYYYYKK....',
      '...KYLLYYYYDK...',
      '..KYLWWYYYYYDK..',
      '..KYLWYYYYYDDK..',
      '..KYYWYYWYYDDK..',
      '..KYWYYWYYWDDK..',
      '..KYYYYYYYYDDK..',
      '..KYYYYYYYDDDK..',
      '...KYYYYYDDDK...',
      '....KKDDDDKK....',
      '......KKKK......',
      '................',
    ],
  },

  'bauble-blue': {
    palette: {
      K: '#082038',
      D: '#0f5c99',
      B: '#2da8f0',
      L: '#8ce0ff',
      W: '#ffffff',
      S: '#cbd5e1',
    },
    rows: [
      '.......KK.......',
      '......KSSK......',
      '.....KSSSKK.....',
      '.....KSSSSK.....',
      '....KKBBBBKK....',
      '...KBLLBBBBDK...',
      '..KBLWWBBBBBDK..',
      '..KBBBWBBBWBDK..',
      '..KBBBBWWWBBBK..',
      '..KBBBWBBBWDDK..',
      '..KBBBBBBBBDDK..',
      '..KBBBBBBBDDDK..',
      '...KBBBBBDDDK...',
      '....KKDDDDKK....',
      '......KKKK......',
      '................',
    ],
  },

  'candy-cane': {
    palette: {
      K: '#3b0910',
      R: '#eb233c',
      W: '#ffffff',
      P: '#ffd6dc',
    },
    rows: [
      '.....KKKKK......',
      '....KRRWWWK.....',
      '...KRRWWWRRK....',
      '..KRWWK.KWRRK...',
      '..KWWK...KWWK...',
      '..KRRK...KRRK...',
      '...KK....KWWK...',
      '.........KPPK...',
      '.........KRRK...',
      '.........KWWK...',
      '.........KPPK...',
      '.........KRRK...',
      '.........KWWK...',
      '.........KRRK...',
      '..........KK....',
      '................',
    ],
  },

  bell: {
    palette: {
      K: '#331d00',
      D: '#b56e00',
      Y: '#f7c21b',
      L: '#fff08a',
      R: '#e02438',
    },
    rows: [
      '......KKKK......',
      '.....KRRRRK.....',
      '....KRKRRKRK....',
      '.....KKYYKK.....',
      '....KLYYYDDK....',
      '...KLLYYYYDDK...',
      '...KLYYYYYDDK...',
      '...KLYYYYYDDK...',
      '..KLLYYYYYYDDK..',
      '..KLYYYYYYYDDK..',
      '.KYYYYYYYYYYDDK.',
      '.KDDDDDDDDDDDDK.',
      '..KKKKKDDKKKKK..',
      '......KDDK......',
      '.......KK.......',
      '................',
    ],
  },

  gift: {
    palette: {
      K: '#2e0819',
      M: '#e83e8c',
      L: '#ff7eb6',
      D: '#a81c5a',
      Y: '#ffdd33',
      G: '#d49a00',
    },
    rows: [
      '....KK....KK....',
      '...KYYK..KYYK...',
      '...KYGKYYKGYK...',
      '..KKKKKKKKKKKK..',
      '.KLLLLKYYKLLLLK.',
      '.KMMMMKYYKMMMMK.',
      '..KKKKKKKKKKKK..',
      '..KMMMKYYKMMDK..',
      '..KMMMKYYKMMDK..',
      '..KYYYYYYYYYYK..',
      '..KGGGKYYKGGGK..',
      '..KMMMKYYKMMDK..',
      '..KMMMKYYKMMDK..',
      '..KDDDKGGKDDDK..',
      '..KKKKKKKKKKKK..',
      '................',
    ],
  },

  snowflake: {
    palette: {
      K: '#0c3b66',
      B: '#56c2ff',
      L: '#bcecff',
      W: '#ffffff',
    },
    rows: [
      '.......KK.......',
      '......KWWK......',
      '..KK..KBBK..KK..',
      '.KWWK.KWWK.KWWK.',
      '..KBBKKBBKKBBK..',
      '....KBBWWBBK....',
      '.KK.KBWWWWBK.KK.',
      'KWWKWWWWWWWWKWWK',
      '.KK.KBWWWWBK.KK.',
      '....KBBWWBBK....',
      '..KBBKKBBKKBBK..',
      '.KWWK.KWWK.KWWK.',
      '..KK..KBBK..KK..',
      '......KWWK......',
      '.......KK.......',
      '................',
    ],
  },

  bow: {
    palette: {
      K: '#38060e',
      D: '#a61428',
      R: '#ee223e',
      L: '#ff7b8e',
      W: '#ffd6dc',
    },
    rows: [
      '................',
      '..KKK......KKK..',
      '.KLLRK....KRLLK.',
      'KLWRRRK..KRRRWK.',
      'KLRRRRDKKDRRRLK.',
      'KRRRRRKWWKRRRRK.',
      '.KDRRRKRRKRRRDK.',
      '..KKKKDRRDKKKK..',
      '.....KRRRRK.....',
      '....KRRKKRRK....',
      '...KRRK..KRRK...',
      '...KRDK..KDRK...',
      '..KRRK....KRRK..',
      '..KDK......KDK..',
      '...K........K...',
      '................',
    ],
  },

  cat: {
    palette: {
      K: '#1e2430',
      W: '#ffffff',
      S: '#dbe4f0',
      R: '#e6223c',
      P: '#ff9eb5',
    },
    rows: [
      '.......KK.......',
      '......KWWK......',
      '.....KRRRRK.....',
      '....KRRRRRRK....',
      '...KWWWWWWWWK...',
      '..KWWKWWWWKWWK..',
      '..KWWWWWWWWWWK..',
      '..KWWWWWWWWWWK..',
      '..KWWKWWWWKWWK..',
      '..KWPWWPPWWPWK..',
      '..KWWWWWWWWWWK..',
      '...KWWWWWWWWK...',
      '....KSSSSSSK....',
      '.....KKKKKK.....',
      '................',
      '................',
    ],
  },

  gingerbread: {
    palette: {
      K: '#301604',
      B: '#c46c22',
      L: '#e59445',
      W: '#ffffff',
      R: '#e6223c',
      G: '#28c76f',
    },
    rows: [
      '.....KKKKKK.....',
      '....KLLLLBBK....',
      '...KLWBBBBWLK...',
      '...KBBBBBBBBK...',
      '....KBBWWBBK....',
      '..KKKKBBBBKKKK..',
      '.KWBBBBBBBBBBWK.',
      '.KBBBBBRRBBBBBK.',
      '..KKKKBBBBKKKK..',
      '....KBBGGBBK....',
      '....KBBBBBBK....',
      '...KBBBKKBBBK...',
      '...KBBK..KBBK...',
      '...KWWK..KWWK...',
      '....KK....KK....',
      '................',
    ],
  },

  stocking: {
    palette: {
      K: '#2e080d',
      W: '#ffffff',
      S: '#d2dce8',
      R: '#e6223c',
      D: '#9c1125',
      Y: '#ffe047',
    },
    rows: [
      '....KKKKKKKK....',
      '...KWWWWWWWWK...',
      '...KWWWWWWWWK...',
      '...KSSSSSSSSK...',
      '....KRRRRRRK....',
      '....KRYRYRYK....',
      '....KRRRRRDK....',
      '....KRRRRRDK....',
      '...KRRRRRRDK....',
      '..KRRRRRRRDK....',
      '.KYYRRRRRRDK....',
      '.KYYRRRRRDDK....',
      '..KRRRRRDDK.....',
      '...KKKKKKK......',
      '................',
      '................',
    ],
  },
};

export function HolidayTrinketSvg({
  kind,
  size = 28,
}: {
  kind: HolidayTrinketKind;
  size?: number;
}) {
  const sprite = PIXEL_TRINKETS[kind === 'custom' ? 'star' : kind] || PIXEL_TRINKETS.star;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      style={{ imageRendering: 'pixelated', display: 'block' }}
    >
      {sprite.rows.map((row, y) =>
        Array.from(row).map((ch, x) => {
          const fill = sprite.palette[ch];
          if (!fill) return null;
          return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} />;
        })
      )}
    </svg>
  );
}
