/**
 * Public leaf: the clock face and its segment geometry, for sheets that keep a clock in their own
 * data (a healing clock) but draw it like the table's clocks. It reaches only the face and the
 * pure geometry, never the table clocks' state, transport or commands.
 */
export { ClockPie, wedgePath } from "./clock-pie";
export { isInevitable, segmentArcs, type SegmentArc } from "../domain/segments";
export type { ClockKind } from "../domain/clock";
