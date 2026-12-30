const lines = {
  plus:'M12 5v14M5 12h14',close:'m6 6 12 12M18 6 6 18',down:'m6 9 6 6 6-6',
  left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',arrow:'M4 12h16m-6-6 6 6-6 6',back:'M20 12H4m6 6-6-6 6-6',
  sparkle:'m10 3 2.2 7L19 12l-6.8 2.2L10 21l-2.2-6.8L1 12l6.8-2ZM20 2v6m-3-3h6m-3 12v5m-2.5-2.5h5',
  idea:'M9 18h6m-5 4h4M8.2 14.7C8 13.1 5 12.2 5 8.8A7 7 0 0119 9c0 3.4-3 4.1-3.2 5.7Z',
  script:'M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9ZM13 2v7h7M8 13h8m-8 4h6',
  mic:'M9 5a3 3 0 016 0v7a3 3 0 01-6 0ZM5 10v2a7 7 0 0 0 14 0v-2m-7 9v3',
  code:'m7 7-5 5 5 5m10-10 5 5-5 5m-3-13-4 16',shuffle:'M3 6h2q2 0 3.5 2M3 18h2c6 0 8-12 13-12h3m-3-3 3 3-3 3m-4 6q2 3 4 3h3m-3-3 3 3-3 3',
  crown:'M3 6l5 5 4-8 4 8 5-5-2 11H5Zm3 15h12',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  phone:'M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2ZM11 18.5h2',
  square:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Z',wide:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2Z',
  play:'M6 4Q6 2 8 3L21 11Q22 12 21 13L8 21Q6 22 6 20Z',pause:'M6 5h3v14H6Zm9 0h3v14h-3Z',
  upload:'M3 15v4q0 2 2 2h14q2 0 2-2v-4m-7 0M12 15V3m-5 5 5-5 5 5',check:'m4 12 5 5L20 6',
  search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',folder:'M2 7V5q0-2 2-2h5l3 3h8q2 0 2 2v10q0 2-2 2H4q-2 0-2-2ZM2 10h20',
  save:'M6 3h12v18l-6-4-6 4Z', menu:'M3 6h18M3 12h18M3 18h18',
  copy:'M9 8h11q1 0 1 1v11q0 1-1 1H9q-1 0-1-1V9q0-1 1-1ZM4 16H3V3h13v1',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 18l6-6 4 4 3-3 5 5M17 8a2 2 0 1 0-4 0 2 2 0 0 0 4 0',
  trash:'M3 6h18M9 5V3h6v2M5 6l1 15h12l1-15m-9 4v7m4-7v7',layers:'m12 2 10 5-10 5L2 7ZM2 12l10 5 10-5M2 17l10 5 10-5',
  edit:'m4 15 12-12 5 5L9 20l-6 1Zm10-10 5 5',sound:'M3 10v4m4-8v12m5-16v20m5-16v12m4-8v4',
  palette:'M12 2a10 10 0 1 0 0 20c4 0-2-6 3-6s7-1 7-5a10 10 0 0 0-10-9ZM7 11h.5m2-4h.5m4 0h.5m2.5 4h.5',
  download:'M3 16v4h18v-4M12 3v12m-5-5 5 5 5-5',up:'m6 15 6-6 6 6',grid:'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
  magic:'M3 18 16 5l3 3L6 21Zm10-10 3 3M6 3v5M3.5 5.5h5M18 14v6m-3-3h6',
  caption:'M3 5h18v14H3Zm7 5H7v4h3m7-4h-3v4h3',repeat:'M4 11a8 8 0 1 1 1 6M4 4v7h7',
  clip:'m9 13 7-7a3 3 0 0 1 4 4L10 20a5 5 0 0 1-7-7L14 2',
  user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21q0-7 8-7t8 7'
}
export const icon=(name,size=18,fill=false)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${lines[name]}"/></svg>`

