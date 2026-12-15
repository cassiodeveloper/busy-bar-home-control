import { BusyBarAppClient } from "@busy-app/busy-lib";

/** Client for the bar the app runs on: no version handshake, no per-request middleware. */
export const device = new BusyBarAppClient({ addr: __BUSY_ADDR__ });
