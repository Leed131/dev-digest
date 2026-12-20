/** Column order of the fullscreen graph, left to right. */
export const COLUMNS = ["symbol", "caller", "endpoint", "cron"] as const;
export const NODE_W = 240;
/** Callers show two lines (name + file:line); other nodes one. */
export const NODE_H = 34;
export const CALLER_H = 46;
export const ROW_GAP = 10;
export const COL_GAP = 110;
/** Room above the nodes for the column headers. */
export const HEADER_H = 36;
export const PAD = 4;
export const MAX_LABEL = 30;
/** Opacity of nodes and edges outside the highlighted path. */
export const DIM_OPACITY = 0.18;
/** Height within which short columns are centred (see buildFullGraph). */
export const CENTER_SPAN = 560;
