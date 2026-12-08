import type { ObservationInput } from "@/lib/store";

export interface Collector {
  code: string;
  collect(now: Date): Promise<ObservationInput[]>;
}

export type CollectorResult = {
  collector: string;
  status: "ok" | "failed";
  rowsAdded: number;
  message: string;
};
