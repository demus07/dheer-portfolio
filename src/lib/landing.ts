// The landing ends with one card turned edge-on, a line on the middle of the screen. The creed
// takes that line up as its horizon, so both read its length from here.
export const lastCard = (vw: number, vh: number) =>
  upright(vw, vh) ? Math.min(vw * 0.36, vh * 0.22) : Math.min(vw * 0.15, vh * 0.27, 250);

// A phone, or any screen held upright: the landing's row runs off the edge and his name takes two
// lines. The same test as the (max-width: 760px), (orientation: portrait) query in globals.css.
export const upright = (vw: number, vh: number) => vw <= 760 || vh >= vw;
